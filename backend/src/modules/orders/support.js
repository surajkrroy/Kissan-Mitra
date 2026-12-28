const router = require('express').Router()
const { isObjectIdOrHexString: valid } = require('mongoose')
const { allowRoles } = require('../../middleware/auth')
const wrap = require('../../utils/asyncHandler')
const User = require('../users/user.model')
const Order = require('./order.model')
const members = allowRoles('buyer','farmer')
const staff = allowRoles('admin')
const clean = value => typeof value === 'string' && value.trim().length <= 600 && value.trim()

router.use((req,res,next) => { res.set('Cache-Control','private, no-store'); next() })
router.get('/', members, wrap(async(req,res) => {
  const account = await User.findById(req.user.id).select('+tickets').lean()
  res.json({data:(account.tickets || []).reverse()})
}))
router.post('/', members, wrap(async(req,res) => {
  const {kind, message, orderId} = req.body || {}
  if (!['Complaint','Report','Help'].includes(kind) || !clean(message))
    return res.status(422).json({message:'Select a topic and enter up to 600 characters.'})
  if (orderId != null) {
    const owner = req.user.role === 'buyer' ? {buyer:req.user.id} : {'items.farmer':req.user.id}
    if (!valid(orderId) || !await Order.exists({_id:orderId,...owner}))
      return res.status(404).json({message:'Order unavailable.'})
  }
  const result = await User.updateOne({_id:req.user.id,
    tickets:{$not:{$elemMatch:{kind, orderId:orderId || null, closed:false}}}},
    {$push:{tickets:{kind, message:clean(message), orderId, createdAt:new Date(), closed:false}}})
  if (!result.modifiedCount) return res.status(409).json({message:'You already have an open request for this topic.'})
  res.status(201).json({success:true})
}))
router.get('/queue', staff, wrap(async(req,res) => {
  const closed = req.query.closed === '1'
  const group = req.query.group
  if (group !== undefined && !['complaints','help'].includes(group))
    return res.status(400).json({message:'Invalid support group.'})
  const filter = { 'tickets.closed':closed }
  if (group) filter['tickets.kind'] = group === 'help' ? 'Help' : { $in:['Complaint','Report'] }
  const page = Number(req.query.page || 1)
  if (!Number.isInteger(page) || page < 1 || page > 100000) return res.sendStatus(400)
  const data = await User.aggregate([
    {$match:{'tickets.closed':closed}}, {$unwind:'$tickets'}, {$match:filter},
    {$sort:{'tickets.createdAt':closed ? -1 : 1,'tickets._id':1}},
    {$skip:(page-1)*20},{$limit:21},{$project:{name:1,role:1,tickets:1}}
  ])
  res.json({data:data.slice(0,20), more:data.length>20})
}))
router.patch('/:id', staff, wrap(async(req,res) => {
  const reply = clean(req.body?.reply)
  if (!valid(req.params.id) || !reply) return res.status(422).json({message:'Enter a reply of up to 600 characters.'})
  const result = await User.updateOne({tickets:{$elemMatch:{_id:req.params.id,closed:false}}},
    {$set:{'tickets.$.reply':reply,'tickets.$.closed':true,'tickets.$.answeredAt':new Date(),'tickets.$.agent':req.user.id}})
  if (!result.modifiedCount) return res.status(409).json({message:'Request unavailable or already answered.'})
  res.json({success:true})
}))
module.exports = router
