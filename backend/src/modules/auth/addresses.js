const router = require('express').Router()
const User = require('../users/user.model')
const wrap = require('../../utils/asyncHandler')
const { Types } = require('mongoose')

const limits = { label: 32, fullName: 100, address: 300, city: 100, pinCode: 6, mobile: 10 }
const limit = 10
const owner = req => ({ _id: req.user.id, role: 'buyer', isActive: true })
const projection = '+addresses +addressRevision'
const present = row => ({ data: row.addresses || [], revision: row.addressRevision || 0, limit })

function parse(body) {
  if (!body || Object.keys(body).some(key => !Object.hasOwn(limits,key))) return
  const fields = {}
  for (const [key,max] of Object.entries(limits)) {
    const value = body[key]
    if (typeof value !== 'string' || !value.trim() || value.length > max) return
    fields[key] = value.trim()
  }
  if (!/^[6-9]\d{9}$/.test(fields.mobile) || !/^[1-9]\d{5}$/.test(fields.pinCode)) return
  if ([fields.fullName,fields.address,fields.city,'PIN: '+fields.pinCode,'Mobile: '+fields.mobile].join(', ').length > 500) return
  return fields
}

router.use((req,res,next)=>{
  res.set('Cache-Control','private, no-store')
  if (!['GET','HEAD'].includes(req.method) && req.app.locals.profileEdits !== true && process.env.KM_PROFILE_EDITS !== '1')
    return res.status(403).json({message:'Profile editing is disabled on this server.'})
  next()
})
router.get('/',wrap(async(req,res)=>{
  const row=await User.findOne(owner(req)).select('_id '+projection).lean()
  if (!row) return res.sendStatus(404)
  res.json(present(row))
}))

// Compare the book revision so a stale tab cannot overwrite or resurrect a removed address.
const write=wrap(async(req,res)=>{
  const {revision,entry}=req.body || {}
  const id=req.params.id
  if (!Number.isSafeInteger(revision) || revision<0 || (id && !/^[a-f0-9]{24}$/.test(id)))
    return res.status(422).json({message:'Invalid address reference.'})
  const fields=req.method==='DELETE'?null:parse(entry)
  if (req.method!=='DELETE' && !fields) return res.status(422).json({message:'Check all fields, mobile, PIN and address length.'})
  const filter={...owner(req),addressRevision:revision===0?{$in:[0,null]}:revision}
  const row=await User.findOne(filter).select('_id '+projection).lean()
  const conflict=()=>res.status(409).json({message:'Your address list changed. Refresh and retry.'})
  if (!row) return conflict()
  const rows=row.addresses || []
  const index=rows.findIndex(item=>String(item._id)===id)
  if (id && index<0) return res.status(404).json({message:'Address not found.'})
  if (!id && rows.length>=limit) return res.status(422).json({message:'Remove an address before saving another.'})
  if (fields && rows.some((item,i)=>i!==index && item.label.toLowerCase()===fields.label.toLowerCase()))
    return res.status(422).json({message:'Use a different label for this address.'})
  if (!fields) rows.splice(index,1)
  else rows[id?index:rows.length]={_id:id||new Types.ObjectId(),...fields}
  const updated=await User.findOneAndUpdate(filter,{$set:{addresses:rows},$inc:{addressRevision:1}},
    {runValidators:true,returnDocument:'after'}).select('_id '+projection).lean()
  if (!updated) return conflict()
  res.status(id?200:201).json(present(updated))
})
router.post('/',write)
router.put('/:id',write)
router.delete('/:id',write)
module.exports=router
