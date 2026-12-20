const router = require('express').Router()
const endpoint = 'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070'
const cache = new Map()
const pending = new Map()
const fields = ['state', 'district', 'market', 'commodity']
const limit = 20
const minute = 60000

function normalize(record) {
  if (!record || typeof record !== 'object') return null
  const row = Object.fromEntries(Object.entries(record).map(([key, value]) =>
    [key.toLowerCase(), String(value ?? '').trim()]))
  if (fields.some(field => !row[field])) return null
  const date = row.arrival_date?.replace(/^(\d{2})[/-](\d{2})[/-](\d{4})$/, '$3-$2-$1')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date) return null
  const [min, modal, max] = ['min_price', 'modal_price', 'max_price'].map(key => Number(row[key]))
  if (![min, modal, max].every(n => Number.isFinite(n) && n > 0) || min > modal || modal > max) return null
  const { state, district, market, commodity, variety, grade } = row
  return { state, district, market, commodity, variety, grade, date, min, modal, max }
}

async function download(params, key) {
  const url = new URL(endpoint)
  url.search = params
  url.searchParams.set('api-key', key)
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' })
  if (!response.ok) throw Error('Feed unavailable')
  const body = await response.json()
  if (body.error || (body.status && body.status !== 'ok') || !Array.isArray(body.records)) {
    throw Error('Unexpected response')
  }
  const rows = body.records.map(normalize).filter(Boolean)
  if (!rows.length && body.records.length) throw Error('Invalid rates')
  // Do not display unrelated prices if upstream ignores a filter.
  for (const field of fields) {
    const value = url.searchParams.get('filters[' + field + ']')
    if (value && rows.some(row => row[field].toLowerCase() !== value.toLowerCase())) {
      throw Error('Unexpected filter results')
    }
  }
  const next = Number(body.total) > Number(url.searchParams.get('offset')) + limit
  return { rows, next, skipped: body.records.length - rows.length, fetchedAt: Date.now() }
}

router.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  const query = req.query
  const page = query.page ?? '1'
  if (typeof page !== 'string' || !/^[1-9]\d{0,3}$/.test(page) ||
      Object.keys(query).some(k => k !== 'page' && !fields.includes(k))) {
    return res.status(400).json({ message: 'Invalid page or filter.' })
  }
  const params = new URLSearchParams({ format: 'json', limit, offset: (page - 1) * limit })
  for (const field of fields) {
    const value = query[field]
    if (value === undefined) continue
    if (typeof value !== 'string' || !/^[\p{L}\p{M}\d .,'()&/-]{1,80}$/u.test(value) || !value.trim()) {
      return res.status(400).json({ message: 'Invalid ' + field + ' filter.' })
    }
    params.set('filters[' + field + ']', value.trim())
  }
  const key = process.env.MANDI_API_KEY?.trim()
  if (!key) return res.status(503).json({ message: 'Mandi feed is not configured. Set MANDI_API_KEY in backend/.env and restart.' })
  const id = params.toString()
  const saved = cache.get(id)
  if (saved && Date.now() - saved.fetchedAt < 15 * minute) return res.json({ ...saved, stale: false })
  try {
    if (!pending.has(id)) {
      pending.set(id, download(id, key).then(data => {
        cache.delete(id)
        if (cache.size >= 100) cache.delete(cache.keys().next().value)
        cache.set(id, data)
        return data
      }).finally(() => pending.delete(id)))
    }
    res.json({ ...await pending.get(id), stale: false })
  } catch {
    if (saved && Date.now() - saved.fetchedAt < 1440 * minute) return res.json({ ...saved, stale: true })
    res.status(503).json({ message: 'Mandi rates unavailable. Check the feed key and connection or retry later.' })
  }
})

module.exports = router
