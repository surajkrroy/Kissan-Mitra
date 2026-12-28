const { Types } = require('mongoose')
const User = require('./user.model')
const asyncHandler = require('../../utils/asyncHandler')

const enforced = req => req.app.locals.farmerVerification === true || process.env.KM_FARMER_VERIFICATION === '1'
const enabled = req => enforced(req) || (process.env.KM_ENV === 'staging' && process.env.KM_FARMER_VERIFICATION === 'review')
const approved = { role: 'farmer', isActive: true, 'verification.status': 'approved' }
const reasons = ['name_mismatch', 'farm_unconfirmed', 'check_incomplete']

async function publicScope(req) {
  if (!enforced(req)) return {}
  const farmers = await User.find(approved).select('_id').lean()
  return { farmer: { $in: farmers.map(row => row._id) } }
}

async function canList(req, farmerId, session = null) {
  return !enforced(req) || !!(await User.exists({ ...approved, _id: farmerId }).session(session))
}

function summary(req, user) {
  if (!enabled(req) || user.role !== 'farmer') return undefined
  const record = user.verification
  return {
    enforced: enforced(req),
    status: record?.status || 'unsubmitted',
    reference: record?._id.toString().slice(-8).toUpperCase(),
    submittedAt: record?.submittedAt,
    reviewedAt: record?.reviewedAt,
    reason: record?.reason,
  }
}

function available(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  if (!enabled(req)) return res.status(404).json({ message: 'Farmer review is disabled.' })
  next()
}

const submit = asyncHandler(async (req, res) => {
  if (req.body?.confirm !== true || Object.keys(req.body).length !== 1) {
    return res.status(422).json({ message: 'Confirm your profile before submitting.' })
  }
  const user = await User.findOneAndUpdate({
    _id: req.user.id, role: 'farmer', isActive: true,
    'verification.status': { $in: [null, 'rejected'] },
  }, { $set: { verification: { _id: new Types.ObjectId(), status: 'pending', submittedAt: new Date() } } },
  { returnDocument: 'after', runValidators: true })
  if (!user) return res.status(409).json({ message: 'This profile has already been submitted. Refresh its status.' })
  res.status(201).json({ verification: summary(req, user) })
})

async function listingImpact(db) {
  const ids = await db.collection('users').find(approved, { projection: { _id: 1 } }).toArray()
  const filter = { status: 'active', quantityKg: { $gt: 0 } }
  const [counts] = await db.collection('products').aggregate([
    { $match: filter },
    { $group: { _id: null, total: { $sum: 1 },
      eligible: { $sum: { $cond: [{ $in: ['$farmer', ids.map(row => row._id)] }, 1, 0] } } } },
  ]).toArray()
  return { total: counts?.total || 0, eligible: counts?.eligible || 0 }
}

const queue = asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1)
  if (!Number.isInteger(page) || page < 1 || page > 1000000) return res.status(400).json({ message: 'Invalid page.' })
  const filter = { role: 'farmer', isActive: true, 'verification.status': 'pending' }
  const [data, total] = await Promise.all([
    User.find(filter).select('name address verification._id verification.submittedAt')
      .sort({ 'verification.submittedAt': 1, _id: 1 }).skip((page - 1) * 12).limit(12).lean(),
    User.countDocuments(filter),
  ])
  const impact = await listingImpact(User.db.db)
  res.json({ data, total, pages: Math.ceil(total / 12), enforced: enforced(req), impact })
})

const decide = asyncHandler(async (req, res) => {
  const { decision, checked, reason } = req.body || {}
  if (![req.params.id, req.params.requestId].every(v => /^[0-9a-f]{24}$/i.test(v)) ||
      !['approved', 'rejected'].includes(decision) ||
      (decision === 'approved' ? checked !== true : !reasons.includes(reason))) {
    return res.status(422).json({ message: 'Confirm the manual check or choose a rejection reason.' })
  }
  const at = new Date()
  const result = await User.updateOne({
    _id: req.params.id, role: 'farmer', isActive: true,
    'verification._id': req.params.requestId, 'verification.status': 'pending',
  }, { $push: { reviewHistory: { request:req.params.requestId, actor:req.user.id, at, decision } }, $set: {
    'verification.status': decision,
    'verification.reviewedAt': at,
    'verification.reviewedBy': req.user.id,
    ...(decision === 'rejected' && { 'verification.reason': reason }),
  } }, { runValidators: true })
  if (!result.matchedCount) return res.status(409).json({ message: 'This request changed or was already reviewed. Refresh the queue.' })
  res.json({ status: decision })
})

module.exports = { enabled, enforced, listingImpact, publicScope, canList, summary, available, submit, queue, decide }
