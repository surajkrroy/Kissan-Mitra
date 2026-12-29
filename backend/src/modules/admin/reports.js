const User = require('../users/user.model')
const Order = require('../orders/order.model')
const wrap = require('../../utils/asyncHandler')

const { settlement } = require('../orders/delivery')

const workload = wrap(async (req,res) => {
  const [counts] = await User.aggregate([{$facet:{
    open:[{$unwind:'$tickets'},{$match:{'tickets.closed':false}},
      {$group:{_id:'$tickets.kind',count:{$sum:1}}}],
    pending:[{$match:{isActive:true,$or:[{role:'farmer','verification.status':'pending'},{role:'partner','partner.status':'pending'}]}},{$count:'count'}]
  }}])
  const count = kind => counts.open.find(row=>row._id===kind)?.count || 0
  res.json({data:{complaints:count('Complaint')+count('Report'),help:count('Help'),
    verification:counts.pending[0]?.count || 0}})
})

// Amounts are order values, not receipts or proof of any transfer.
const payments = wrap(async (req,res) => {
  const now = Date.now()
  const complaints = await User.aggregate([
    {$match:{tickets:{$elemMatch:{closed:false,kind:'Complaint'}}}},
    {$unwind:'$tickets'},
    {$match:{'tickets.closed':false,'tickets.kind':'Complaint','tickets.orderId':{$ne:null}}},
    {$group:{_id:'$tickets.orderId'}}
  ])
  const disputed = new Set(complaints.map(row=>String(row._id)))
  const methods = new Map()
  // Stream only the fields needed to reuse the order page's 48-hour rule.
  const orders = Order.aggregate([
    {$project:{status:1,returnStatus:1,labRefund:1,'statusHistory.status':1,'statusHistory.at':1,
      testPaymentId:{$toBool:'$testPaymentId'},
      paise:{$round:[{$multiply:['$totalAmount',100]},0]},
      method:{$switch:{branches:[
        {case:{$toBool:'$razorpayTestPayment'},then:'Razorpay test'},
        {case:{$toBool:'$labTransaction'},then:'UPI Lab'},
        {case:{$toBool:'$testPaymentId'},then:'Simulator'}
      ],default:'COD'}}}}
  ]).cursor({batchSize:250})
  for await (const order of orders) {
    const method = order.method
    if (!methods.has(method)) {
      const row = {_id:method,orders:0,value:0,cancelled:0,delivered:0,openReturns:0,returned:0,pending:0,confirmed:0}
      if (method !== 'COD') row.settlements = Object.fromEntries(
        ['pending','held','disputed','eligible','excluded'].map(key=>[key,{orders:0,value:0}]))
      methods.set(method,row)
    }
    const row = methods.get(method)
    row.orders++
    row.value += order.paise
    if (order.status === 'cancelled') row.cancelled++
    if (order.status === 'delivered') row.delivered++
    if (['return_requested','return_approved'].includes(order.returnStatus)) row.openReturns++
    if (order.returnStatus === 'returned') row.returned++
    if (['pending','confirmed'].includes(order.labRefund)) row[order.labRefund] += order.paise
    if (row.settlements) {
      const result = settlement(order,disputed.has(String(order._id)),now)
      const bucket = row.settlements[result?.state || 'excluded']
      bucket.orders++
      bucket.value += order.paise
    }
  }
  const data = [...methods.values()].sort((a,b)=>a._id.localeCompare(b._id))
  res.json({data})
})

// No message text, contact details or full order IDs leave this endpoint.
const activity = wrap(async (req,res) => {
  const page = Number(req.query.page || 1)
  if (!Number.isInteger(page) || page<1 || page>100000) return res.status(400).json({message:'Invalid page'})
  const data = await User.aggregate([
    {$project:{events:{$concatArrays:[
      {$map:{input:{$filter:{input:{$ifNull:['$tickets',[]]},as:'t',cond:{$eq:['$$t.closed',true]}}},
        as:'t',in:{ref:'$$t._id',at:'$$t.answeredAt',actor:'$$t.agent',action:{$concat:['$$t.kind',' closed']}}}},
      {$map:{input:{$ifNull:['$reviewHistory',[]]},as:'r',in:{
        ref:'$$r.request',at:'$$r.at',actor:'$$r.actor',action:{$concat:[{$cond:[{$eq:['$role','partner']},'Partner ','Farmer ']},'$$r.decision']}}}},
      {$cond:[{$and:[{$eq:[{$size:{$ifNull:['$reviewHistory',[]]}},0]},{$eq:[{$type:'$verification.reviewedAt'},'date']}]},
        [{ref:'$verification._id',at:'$verification.reviewedAt',actor:'$verification.reviewedBy',action:{$concat:['Farmer ','$verification.status']}}],[]]}
    ]}}},
    {$unwind:'$events'},{$replaceRoot:{newRoot:'$events'}},
    {$sort:{at:-1,ref:-1}},{$skip:(page-1)*20},{$limit:21},
    {$project:{at:1,action:1,ref:{$substrBytes:[{$toString:'$ref'},18,6]},actor:{$substrBytes:[{$toString:'$actor'},18,6]}}}
  ])
  res.json({data:data.slice(0,20),more:data.length>20})
})
module.exports={workload,payments,activity}
