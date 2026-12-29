const router=require('express').Router()
const {randomBytes}=require('node:crypto')
const {allowRoles}=require('../../middleware/auth')
const wrap=require('../../utils/asyncHandler')
const User=require('../users/user.model')
const Order=require('../orders/order.model')
const mobile=require('./mobile')
const driver=allowRoles('partner'), admin=allowRoles('admin'), farmer=allowRoles('farmer')
const validId=id=>typeof id==='string'&&/^[a-f0-9]{24}$/i.test(id)
const fail=(res,message,status=409)=>res.status(status).json({message})
const active={role:'partner',isActive:true}
const approved={...active,'partner.status':'approved'}
const conflict=res=>fail(res,'This request changed or is unavailable. Refresh and try again.')
const details=id=>User.findOne({...active,_id:id}).select('name phone address updatedAt +partner').lean()
router.use((_req,res,next)=>{res.set('Cache-Control','private, no-store');next()})
router.use('/mobile',driver,mobile.router)

router.get('/me',driver,wrap(async(req,res)=>{
  const user=await details(req.user.id)
  if(!user)return conflict(res)
  const p=user.partner
  res.json({sms:mobile.configured(),status:p?.status||'new',vehicle:p?.vehicle,plate:p?.plate,
    payloadKg:p?.payloadKg,reason:p?.reason,code:p?.code})
}))

router.post('/apply',driver,wrap(async(req,res)=>{
  const {vehicle,plate,payloadKg,contact}=req.body||{}
  if(!['Two-wheeler','Three-wheeler','Van','Truck','Tractor'].includes(vehicle)||
    typeof plate!=='string'||!/^[A-Z0-9]{6,12}$/.test(plate)||!Number.isInteger(payloadKg)||payloadKg<1||payloadKg>100000)
    return fail(res,'Check vehicle type, registration number and payload.',422)
  const user=await details(req.user.id)
  if(!user||['approved','pending'].includes(user.partner?.status))return conflict(res)
  const phoneVerifiedAt=mobile.consumePartnerContact(contact,req.user.id,user.phone)
  if(!phoneVerifiedAt)return fail(res,'Verify your registered mobile before submitting.',403)
  const result=await User.updateOne({...active,_id:user._id,phone:user.phone,updatedAt:user.updatedAt,
    'partner.status':{$nin:['pending','approved']}},{$set:{partner:{
      vehicle,plate,payloadKg,status:'pending',submittedAt:new Date(),phoneVerifiedAt
    }}},{runValidators:true})
  if(!result.modifiedCount)return conflict(res)
  res.status(201).json({status:'pending'})
}))

router.get('/queue',admin,wrap(async(_req,res)=>{
  const rows=await User.find({...active,'partner.status':'pending'}).select('name phone address updatedAt +partner')
    .sort({'partner.submittedAt':1}).limit(30).lean()
  res.json({data:rows.map(({name,phone,address,partner:p})=>({name,phone,address,id:p._id,
    vehicle:p.vehicle,plate:p.plate,payloadKg:p.payloadKg,submittedAt:p.submittedAt}))})
}))

router.patch('/queue/:id',admin,wrap(async(req,res)=>{
  const {decision,checked,reason}=req.body||{}
  if(!validId(req.params.id)||!['approved','rejected'].includes(decision)||
    (decision==='approved'?checked!==true:!['Identity mismatch','Vehicle mismatch','Incomplete checks'].includes(reason)))
    return fail(res,'Confirm both checks or select a rejection reason.',422)
  const at=new Date()
  const result=await User.updateOne({...active,'partner._id':req.params.id,'partner.status':'pending',
    'partner.phoneVerifiedAt':{$type:'date'}},{
    $set:{'partner.status':decision,'partner.reviewedAt':at,'partner.reviewedBy':req.user.id,
      ...(decision==='approved'?{'partner.code':randomBytes(10).toString('hex')}:{'partner.reason':reason})},
    $push:{reviewHistory:{request:req.params.id,actor:req.user.id,at,decision}}
  })
  if(!result.modifiedCount)return conflict(res)
  res.json({status:decision})
}))

// An opaque code lets the farmer invite one approved driver without exposing a phone directory.
router.post('/offer/:id',farmer,wrap(async(req,res)=>{
  const code=req.body?.code
  if(!validId(req.params.id)||typeof code!=='string'||!/^[0-9a-f]{20}$/.test(code))
    return fail(res,'Enter the 20-character partner code.',422)
  const user=await User.findOne({...approved,'partner.code':code}).select('name +partner').lean()
  const scope={_id:req.params.id,status:'packed',pickup:{$ne:true},assignment:null,'items.farmer':req.user.id}
  const order=await Order.findOne(scope).lean()
  if(!order||!user||!order.items.every(i=>String(i.farmer)===req.user.id))return conflict(res)
  // No combined-load assumptions. Reserve separate trips per listing as in checkout.
  if(order.items.some(i=>Math.min(i.quantityKg,i.capacityKg??i.quantityKg)>user.partner.payloadKg))
    return fail(res,'The vehicle payload is too small for the planned load.')
  const result=await Order.updateOne(scope,{$set:{assignment:{driver:user._id,application:user.partner._id,
    name:user.name,state:'offered',offeredAt:new Date()}}},{runValidators:true})
  if(!result.modifiedCount)return conflict(res)
  res.status(201).json({status:'offered'})
}))

router.get('/jobs',driver,wrap(async(req,res)=>{
  const user=await User.findOne({...approved,_id:req.user.id}).select('+partner').lean()
  if(!user)return fail(res,'Partner approval required.',403)
  const orders=await Order.find({'assignment.driver':user._id,'assignment.application':user.partner._id,
    status:{$in:['packed','shipped']}}).select('items assignment status deliveryAddress').sort({'assignment.offeredAt':-1}).lean()
  res.json({data:orders.map(o=>({id:o.assignment._id,reference:String(o._id).slice(-6),state:o.assignment.state,
    status:o.status,items:o.items.map(({name,quantityKg,trips,distanceKm,origin})=>({name,quantityKg,trips,distanceKm,origin})),
    ...(o.assignment.state==='accepted'&&{destination:o.deliveryAddress})}))})
}))

router.patch('/jobs/:id',allowRoles('partner','farmer'),wrap(async(req,res)=>{
  const action=req.body?.action
  const isFarmer=req.user.role==='farmer'
  if(!validId(req.params.id)||!(isFarmer?['withdraw']:['accept','decline']).includes(action))
    return fail(res,'Invalid job action.',422)
  const scope={'assignment._id':req.params.id,status:'packed'}
  if(isFarmer)scope['items.farmer']=req.user.id
  else {
    const user=await User.findOne({...approved,_id:req.user.id}).select('+partner').lean()
    if(!user)return fail(res,'Partner approval required.',403)
    Object.assign(scope,{'assignment.driver':user._id,'assignment.application':user.partner._id,'assignment.state':'offered'})
  }
  const change=action==='accept'?{$set:{'assignment.state':'accepted','assignment.acceptedAt':new Date()}}:{$unset:{assignment:1}}
  const result=await Order.updateOne(scope,change)
  if(!result.modifiedCount)return conflict(res)
  res.json({success:true})
}))
module.exports=router
