const router = require('express').Router()
const User = require('../users/user.model')
const wrap = require('../../utils/asyncHandler')

const categories = User.schema.path('business').schema.path('category').enumValues
const invalid = 'Choose a business type and enter a business name of up to 100 characters.'

// null means personal buying. The type never grants a role or a pricing tier.
function parse(value) {
  if (value === null) return null
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['category','name'].includes(key)) ||
      !categories.includes(value.category) || typeof value.name !== 'string') return
  const name = value.name.trim()
  if (!name || name.length > 100 || /[\x00-\x1f\x7f]/.test(name)) return
  return { category: value.category, name }
}

const owner = req => ({ _id: req.user.id, role: 'buyer', isActive: true })
const projection = '_id +business +businessRevision'
function respond(res, row) {
  if (!row) return res.status(409).json({ message: 'Profile changed. Refresh and retry.' })
  res.json({ business: row.business || null, revision: row.businessRevision || 0 })
}
router.use((_req,res,next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})
router.get('/', wrap(async (req,res) => {
  respond(res, await User.findOne(owner(req)).select(projection).lean())
}))
router.put('/', wrap(async (req,res) => {
  if (req.app.locals.profileEdits !== true && process.env.KM_PROFILE_EDITS !== '1')
    return res.status(403).json({ message: 'Profile editing is disabled on this server.' })
  const { revision, business } = req.body || {}
  const data = parse(business)
  if (data === undefined || !Number.isSafeInteger(revision) || revision < 0 ||
      Object.keys(req.body).some(key => !['business','revision'].includes(key)))
    return res.status(422).json({ message: invalid })
  const filter = { ...owner(req), businessRevision: revision === 0 ? { $in: [0,null] } : revision }
  const update = data ? { $set: { business: data } } : { $unset: { business: 1 } }
  const row = await User.findOneAndUpdate(filter, { ...update, $inc: { businessRevision: 1 } },
    { runValidators: true, returnDocument: 'after' }).select(projection).lean()
  respond(res, row)
}))
module.exports = { router, parse, invalid }
