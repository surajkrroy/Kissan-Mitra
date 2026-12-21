const { Types } = require('mongoose')
const User = require('./user.model')
const asyncHandler = require('../../utils/asyncHandler')

const enabled = req => req.app.locals.farmerVerification === true || process.env.KM_FARMER_VERIFICATION === '1'
const approved = { role: 'farmer', isActive: true, 'verification.status': 'approved' }
const reasons = ['name_mismatch', 'farm_unconfirmed', 'check_incomplete']

async function publicScope(req) {
  if (!enabled(req)) return {}
  const farmers = await User.find(approved).select('_id').lean()
  return { farmer: { $in: farmers.map(row => row._id) } }
}

async function canList(req, farmerId, session = null) {
  return !enabled(req) || !!(await User.exists({ ...approved, _id: farmerId }).session(session))
}

function summary(req, user) {
  if (!enabled(req) || user.role !== 'farmer') return undefined
  const record = user.verification
  return {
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

const queue = asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1)
  if (!Number.isInteger(page) || page < 1 || page > 1000000) return res.status(400).json({ message: 'Invalid page.' })
  const filter = { role: 'farmer', isActive: true, 'verification.status': 'pending' }
  const [data, total] = await Promise.all([
    User.find(filter).select('name address verification._id verification.submittedAt')
      .sort({ 'verification.submittedAt': 1, _id: 1 }).skip((page - 1) * 12).limit(12).lean(),
    User.countDocuments(filter),
  ])
  res.json({ data, total, pages: Math.ceil(total / 12) })
})

const decide = asyncHandler(async (req, res) => {
  const { decision, checked, reason } = req.body || {}
  if (![req.params.id, req.params.requestId].every(v => /^[0-9a-f]{24}$/i.test(v)) ||
      !['approved', 'rejected'].includes(decision) ||
      (decision === 'approved' ? checked !== true : !reasons.includes(reason))) {
    return res.status(422).json({ message: 'Confirm the manual check or choose a rejection reason.' })
  }
  const result = await User.updateOne({
    _id: req.params.id, role: 'farmer', isActive: true,
    'verification._id': req.params.requestId, 'verification.status': 'pending',
  }, { $set: {
    'verification.status': decision,
    'verification.reviewedAt': new Date(),
    'verification.reviewedBy': req.user.id,
    ...(decision === 'rejected' && { 'verification.reason': reason }),
  } }, { runValidators: true })
  if (!result.matchedCount) return res.status(409).json({ message: 'This request changed or was already reviewed. Refresh the queue.' })
  res.json({ status: decision })
})

module.exports = { enabled, publicScope, canList, summary, available, submit, queue, decide }
