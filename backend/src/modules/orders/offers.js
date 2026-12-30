const mongoose = require('mongoose')
const router = require('express').Router()
const rateLimit = require('express-rate-limit')
const { allowRoles } = require('../../middleware/auth')
const wrap = require('../../utils/asyncHandler')
const Product = require('../catalogue/product.model')
const { tradeQuotes, enforceTrade } = require('../catalogue/trade.mjs')
const { canList } = require('../users/verification')

// Private checkout records share the existing backed-up collection. Their keys
// cannot collide with buyerId:attemptId receipts or be opened as payment attempts.
const kind = 'wholesale'
const Offer = mongoose.model('WholesaleOffer', new mongoose.Schema({
  _id:String, kind:String, buyer:String, farmer:String, product:String,
  name:String, category:String, variety:String, grade:String,
  kg:Number, paise:Number, by:String, state:String, expires:Date, holdUntil:Date,
  attempt:String, revision:{type:Number,default:0},
  events:[{_id:false, action:String, by:String, at:Date, text:String, kg:Number, paise:Number, expires:Date}],
}, {versionKey:false, timestamps:true, collection:'testreceipts'}))
const hour = 3600000
const idPattern = /^wholesale:[a-f0-9]{24}:[a-f0-9]{24}$/
const fail = (message,statusCode=409) => { throw Object.assign(Error(message),{statusCode}) }
const expired = 'This offer has expired. Request new terms or review the listed price.'
function stateOf(o) {
  if (o.state==='held') return o.holdUntil.getTime()>Date.now() ? 'held' : 'expired'
  return ['pending','accepted'].includes(o.state) && o.expires.getTime()<=Date.now() ? 'expired' : o.state
}
function view(o) {
  const { _id:id, name, product, variety, grade, by, kg, paise, expires, holdUntil, revision, events } = o
  return {id,name,product,variety,grade,by,kg,paise,expires,holdUntil,revision,events,state:stateOf(o)}
}
function scope(req) {
  return {kind,[req.user.role]:req.user.id}
}
function deadline(hours) {
  if (!Number.isInteger(hours) || hours<1 || hours>24) fail('Choose 1–24 hours.',422)
  return new Date(Date.now()+hours*hour)
}
function message(value) {
  if (typeof value!=='string' || !value.trim() || value.length>300) fail('Write a message up to 300 characters.',422)
  const s=value.trim().normalize('NFKC')
  if (/[@\p{Cf}]|https?:|www\.|\w+\.[a-z]{2,}|wa\.me/iu.test(s) || s.replace(/[^\p{N}]/gu,'').length>=7)
    fail('Keep contact details and links out of the chat.',422)
  return s
}
function validCrop(p,o) {
  if (!p?.trade || p.status!=='active' || p.paymentMode==='cod' ||
      (o && (String(p.farmer)!==o.farmer || p.name!==o.name || p.category!==o.category ||
        p.trade.variety!==o.variety || p.trade.grade!==o.grade))) fail('Listing changed or unavailable. Review the crop.')
}
function terms(p,kg,price) {
  if (!Number.isInteger(kg) || !Number.isFinite(price) || price<=0 ||
      Math.round(price*100)/100!==price || !Number.isSafeInteger(Math.round(price*100)*500000))
    fail('Choose whole kg and a positive rate with at most two decimals.',422)
  const id=String(p._id)
  const line=tradeQuotes([p],new Map([[id,kg]])).get(id)
  enforceTrade(line,'online')
  if (line.tier!=='wholesale') fail('Choose at least '+p.trade.threshold+' kg for wholesale.')
  if (kg>p.quantityKg) fail('Insufficient stock for this quantity.')
  return {kg,paise:Math.round(price*100)}
}

// Expiry releases capacity by definition. There is no credit-back job that could
// restore the same stock twice. Only a committed order debits physical inventory.
async function availability(products,except,session=null) {
  if (!products.length) return
  const ids=products.map(p=>String(p._id))
  const holds=await Offer.find({kind,state:'held',holdUntil:{$gt:new Date()},
    _id:{$in:ids.map(id=>new RegExp('^wholesale:'+id+':'))}
  }).select('product kg').session(session).lean()
  const totals=new Map()
  for (const h of holds) if (h._id!==except) totals.set(h.product,(totals.get(h.product)||0)+h.kg)
  for (const p of products) p.quantityKg=Math.max(0,p.quantityKg-(totals.get(String(p._id))||0))
}
async function guardEdit(product,session=null) {
  if (await Offer.exists({kind,product:String(product._id),state:'held',holdUntil:{$gt:new Date()}}).session(session))
    fail('A buyer has a checkout hold. Try again when the hold ends.')
}
async function crop(req,id,o,session=null) {
  const p=await Product.findById(id).session(session).lean()
  validCrop(p,o)
  if (!await canList(req,p.farmer,session)) fail('Farmer approval required.')
  return p
}

router.use(allowRoles('buyer','farmer'),(req,res,next)=>{
  res.set('Cache-Control','private, no-store')
  next()
})
router.use(rateLimit({
  windowMs:60000, limit:20, keyGenerator:req=>req.user.id,
  skip:req=>req.method!=='POST', message:{message:'Take a moment and try again in a minute.'}
}))
router.get('/',wrap(async(req,res)=>{
  const page=Number(req.query.page||1)
  if (!Number.isSafeInteger(page)||page<1||page>10000) fail('Invalid page.',422)
  const rows=await Offer.find(scope(req)).sort({updatedAt:-1,_id:-1}).skip((page-1)*20).limit(21).select('-events').lean()
  res.json({data:rows.slice(0,20).map(view),more:rows.length>20})
}))
router.post('/',allowRoles('buyer'),wrap(async(req,res)=>{
  const {product,kg,price,text}=req.body||{}
  if (typeof product!=='string' || !/^[a-f0-9]{24}$/.test(product)) fail('Choose a crop.',422)
  const p=await crop(req,product)
  await availability([p])
  const proposal=terms(p,kg,price)
  const expires=deadline(24)
  const event={...proposal,action:'offer',by:'buyer',expires,at:new Date(),text:text?message(text):undefined}
  const row=await Offer.create({kind,_id:kind+':'+product+':'+new mongoose.Types.ObjectId(),
    buyer:req.user.id,farmer:String(p.farmer),product,name:p.name,category:p.category,
    variety:p.trade.variety,grade:p.trade.grade,...proposal,by:'buyer',state:'pending',expires,events:[event]})
  res.status(201).json({data:view(row)})
}))
async function thread(req,session=null) {
  const o=await Offer.findOne({...scope(req),_id:req.params.id}).session(session).lean()
  if (!o) fail('Offer not found.',404)
  return o
}
router.get('/:id',wrap(async(req,res)=>res.json({data:view(await thread(req))})))
router.post('/:id',wrap(async(req,res)=>{
  const o=await thread(req)
  const by=req.user.role
  const {action,revision,text,kg,price,hours}=req.body||{}
  if (revision!==o.revision) fail('New activity. Review the latest offer first.')
  if (stateOf(o)==='expired') fail(expired)
  if (o.state!=='pending') fail('This negotiation is closed.')
  const change={}
  const event={action,by,at:new Date()}
  if (action==='decline') change.state='declined'
  else if (action==='message') {
    if (o.events.length>=80) fail('Chat limit reached. Accept or decline the offer.')
    event.text=message(text)
  } else if (action==='counter'||action==='accept') {
    if (by===o.by) fail('Wait for the other party to reply.')
    const p=await crop(req,o.product,o)
    if (action==='counter') {
      if (o.events.length>=80) fail('Counteroffer limit reached.')
      Object.assign(change,terms(p,kg,price),{by,expires:deadline(by==='farmer'?hours:24)})
    } else {
      terms(p,o.kg,o.paise/100)
      if (by==='farmer') change.expires=deadline(hours)
      change.state='accepted'
    }
    Object.assign(event,{kg:change.kg??o.kg,paise:change.paise??o.paise,expires:change.expires??o.expires})
  } else fail('Unknown action.',422)
  const result=await Offer.findOneAndUpdate({_id:o._id,revision,state:'pending',expires:{$gt:new Date()}},
    {$set:change,$inc:{revision:1},$push:{events:event}},{returnDocument:'after'}).lean()
  if (!result) fail('Offer changed. Refresh and review.')
  res.json({data:view(result)})
}))

router.post('/:id/start',allowRoles('buyer'),wrap(async(req,res)=>{
  const data=await mongoose.connection.transaction(async session=>{
    let o=await thread(req,session)
    const state=stateOf(o)
    if (state!=='accepted' && state!=='held') fail(state==='expired'?expired:'Accept the offer first.')
    const p=await crop(req,o.product,o,session)
    if (state==='accepted') {
      // Serialize with all competing holds, edits and stock deductions on this listing.
      const updatedAt=new Date(Math.max(Date.now(),Number(p.updatedAt||0)+1))
      await Product.updateOne({_id:p._id},{$set:{updatedAt}},{session,timestamps:false})
      await availability([p],null,session)
      terms(p,o.kg,o.paise/100)
      const now=new Date()
      o=await Offer.findOneAndUpdate({_id:o._id,state:'accepted',expires:{$gt:now}},
        {$set:{state:'held',holdUntil:new Date(+now+15*60000)},$inc:{revision:1}},
        {session,returnDocument:'after'}).lean()
      if (!o) fail(expired)
    }
    return {id:o.product,offerId:o._id,name:p.name,category:p.category,farmerId:o.farmer,
      price:o.paise/100,quantity:o.kg,holdUntil:o.holdUntil,imageUrl:p.imageUrl}
  })
  res.json({data})
}))

// Only a single agreed batch may use a hold. Never trust a client-supplied rate.
async function held(id,buyer,rows,quantities,sample,session=null) {
  if (id===undefined) return
  if (typeof id!=='string'||!idPattern.test(id)||rows.length!==1||sample) fail('Invalid offer checkout.',422)
  const o=await Offer.findOne({_id:id,kind,buyer,state:'held',holdUntil:{$gt:new Date()}}).session(session).lean()
  if (!o) fail('Checkout hold unavailable or expired. Review your offers.')
  const p=rows[0]
  if (String(p._id)!==o.product || quantities.get(o.product)!==o.kg) fail('Crop and quantity must match your agreement.')
  validCrop(p,o)
  terms(p,o.kg,o.paise/100)
  return o
}
function applyRate(lines,o) {
  if (o) Object.assign(lines.get(o.product),{price:o.paise/100,linePaise:o.paise*o.kg})
}
async function claim(o,attempt,session=null) {
  const result=await Offer.updateOne({_id:o._id,state:'held',holdUntil:{$gt:new Date()},
    $or:[{attempt:{$exists:false}},{attempt}]},
    {$set:{attempt,...(session && {state:'ordered'})}},{session})
  if (!result.matchedCount) fail('Checkout expired or already started. Check your orders.')
}
module.exports={router,availability,guardEdit,held,applyRate,claim}
