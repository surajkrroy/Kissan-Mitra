const { Types } = require('mongoose')
const Order = require('./order.model')
const Product = require('../catalogue/product.model')
const { publicScope } = require('../users/verification')
const asyncHandler = require('../../utils/asyncHandler')

const valid = value => /^[a-f\d]{24}$/i.test(value)
// A return must not silence feedback about a delivered crop.
const eligible = { status: 'delivered', sample: { $ne: true }, testPaymentId: { $exists: false } }

const submit = asyncHandler(async (req, res) => {
  const { id, product } = req.params
  const { rating, comment = '' } = req.body || {}
  if (!valid(id) || !valid(product) || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      typeof comment !== 'string' || comment.length > 500 ||
      Object.keys(req.body).some(key => !['rating', 'comment'].includes(key))) {
    return res.status(422).json({ message: 'Choose 1–5 stars and use at most 500 characters.' })
  }
  const review = { version: new Types.ObjectId(), rating, comment: comment.trim(), createdAt: new Date() }
  // Match eligibility and absence on the same item, even for concurrent submissions.
  const result = await Order.updateOne({
    _id: id, buyer: req.user.id, ...eligible,
    items: { $elemMatch: { product, review: { $exists: false } } },
  }, { $set: { 'items.$.review': review } }, { runValidators: true })
  if (!result.matchedCount) return res.status(409).json({ message: 'Review unavailable or already submitted. Refresh this order.' })
  res.status(201).json({ review })
})

const withdraw = asyncHandler(async (req, res) => {
  const { id, product } = req.params
  if (!valid(id) || !valid(product) || !valid(req.params.version)) return res.status(400).json({ message: 'Invalid review.' })
  const admin = req.user.role === 'admin'
  const result = await Order.updateOne({
    _id: id, ...(admin ? {} : { buyer: req.user.id }),
    items: { $elemMatch: { product, 'review.version': req.params.version, 'review.hidden': { $ne: true } } },
  }, admin ? { $set: { 'items.$.review.hidden': true } } : { $unset: { 'items.$.review': 1 } })
  if (!result.matchedCount) return res.status(404).json({ message: 'Review unavailable. Refresh this order.' })
  res.json({ success: true })
})

const list = asyncHandler(async (req, res) => {
  const page = Number(req.query.page ?? 1)
  if (!Number.isInteger(page) || page < 1 || page > 1000000) return res.status(400).json({ message: 'Invalid page.' })
  const listing = valid(req.params.id) && await Product.findOne({
    _id: req.params.id, status: 'active', ...await publicScope(req),
  }).select('farmer').lean()
  if (!listing) return res.status(404).json({ message: 'Listing unavailable.' })
  const product = new Types.ObjectId(req.params.id)
  const match = { 'items.product': product, 'items.review.rating': { $exists: true }, 'items.review.hidden': { $ne: true } }
  const [result] = await Order.aggregate([
    { $match: { ...eligible, 'items.farmer': listing.farmer, 'items.product': product } },
    { $unwind: '$items' }, { $match: match },
    { $project: { rating: '$items.review.rating', comment: '$items.review.comment', createdAt: '$items.review.createdAt' } },
    { $facet: {
      summary: [{ $group: { _id: null, total: { $sum: 1 }, average: { $avg: '$rating' } } }],
      data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: (page - 1) * 6 }, { $limit: 6 }, { $project: { _id: 0 } }],
    } },
  ])
  const { total = 0, average = null } = result.summary[0] || {}
  res.set('Cache-Control', 'no-store').json({ data: result.data, total, average, pages: Math.ceil(total / 6) })
})

module.exports = { submit, withdraw, list }
