const User = require('../users/user.model')
const Order = require('../orders/order.model')
const wrap = require('../../utils/asyncHandler')

const workload = wrap(async (req,res) => {
  const [counts] = await User.aggregate([{$facet:{
    open:[{$unwind:'$tickets'},{$match:{'tickets.closed':false}},
      {$group:{_id:'$tickets.kind',count:{$sum:1}}}],
    pending:[{$match:{role:'farmer',isActive:true,'verification.status':'pending'}},{$count:'count'}]
  }}])
  const count = kind => counts.open.find(row=>row._id===kind)?.count || 0
  res.json({data:{complaints:count('Complaint')+count('Report'),help:count('Help'),
    verification:counts.pending[0]?.count || 0}})
})

// Amounts are order values, not receipts or proof of any transfer.
const payments = wrap(async (req,res) => {
  const totalIf = condition => ({$sum:{$cond:[condition,'$paise',0]}})
  const countIf = condition => ({$sum:{$cond:[condition,1,0]}})
  const data = await Order.aggregate([
    {$project:{status:1,returnStatus:1,labRefund:1,
      paise:{$round:[{$multiply:['$totalAmount',100]},0]},
      method:{$switch:{branches:[
        {case:{$toBool:'$razorpayTestPayment'},then:'Razorpay test'},
        {case:{$toBool:'$labTransaction'},then:'UPI Lab'},
        {case:{$toBool:'$testPaymentId'},then:'Simulator'}
      ],default:'COD'}}}},
    {$group:{_id:'$method',orders:{$sum:1},value:{$sum:'$paise'},
      cancelled:countIf({$eq:['$status','cancelled']}),
      delivered:countIf({$eq:['$status','delivered']}),
      openReturns:countIf({$in:['$returnStatus',['return_requested','return_approved']]}),
      returned:countIf({$eq:['$returnStatus','returned']}),
      pending:totalIf({$eq:['$labRefund','pending']}),
      confirmed:totalIf({$eq:['$labRefund','confirmed']})}},
    {$sort:{_id:1}}
  ])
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
        ref:'$$r.request',at:'$$r.at',actor:'$$r.actor',action:{$concat:['Farmer ','$$r.decision']}}}},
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
