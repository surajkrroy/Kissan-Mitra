const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const app = require('../src/app')
const request = global.fetch
const report = {
  state: 'Maharashtra', district: 'Pune', market: 'Pune', commodity: 'Tomato',
  arrival_date: '05/02/2026', min_price: '1200', modal_price: 1400, max_price: '1600',
}

async function setup(t) {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const old = process.env.MANDI_API_KEY
  process.env.MANDI_API_KEY = 'test-only'
  t.after(() => {
    if (old === undefined) delete process.env.MANDI_API_KEY
    else process.env.MANDI_API_KEY = old
    server.close()
  })
  return query => request('http://127.0.0.1:' + server.address().port + '/api/v1/mandi-prices?' + query)
}

test('mandi rejects invalid inputs and handles missing configuration', async t => {
  const get = await setup(t)
  delete process.env.MANDI_API_KEY
  for (const q of ['page=0', 'state=A&state=B', 'commodity=*', 'url=x']) {
    assert.equal((await get(q)).status, 400)
  }
  assert.equal((await get('')).status, 503)
})

test('mandi normalizes, paginates, caches and expires stale fallback', async t => {
  const get = await setup(t)
  const started = Date.now()
  let now = started
  t.mock.method(Date, 'now', () => now)
  const feed = t.mock.method(global, 'fetch', async url => {
    if (now > started) throw Error('offline')
    assert.equal(url.searchParams.get('filters[commodity]'), 'Tomato')
    assert.equal(url.searchParams.get('offset'), '20')
    return Response.json({ total: 42, records: [report, { ...report, arrival_date: '31/02/2026' }, { ...report, min_price: null }] })
  })
  const load = () => get('commodity=Tomato&page=2')
  const data = await (await load()).json()
  assert.equal(data.rows.length, 1)
  assert.equal(data.rows[0].date, '2026-02-05')
  assert.equal(data.rows[0].min, 1200)
  assert.equal(data.next, true)
  assert.equal(data.skipped, 2)
  assert.deepEqual(await (await load()).json(), data)
  assert.equal(feed.mock.callCount(), 1)
  now += 16 * 60000
  assert.equal((await (await load()).json()).stale, true)
  now += 86400000
  assert.equal((await load()).status, 503)
})

test('mandi distinguishes no reports from upstream errors and mismatched filters', async t => {
  const get = await setup(t)
  let body = { error: 'test-only', records: [] }
  t.mock.method(global, 'fetch', async () => Response.json(body))
  const failed = await get('state=Bihar')
  assert.equal(failed.status, 503)
  assert.doesNotMatch(await failed.text(), /test-only/)
  body = { records: [report] }
  assert.equal((await get('state=Bihar')).status, 503)
  body = { records: [], total: 0 }
  assert.deepEqual((await (await get('state=Bihar')).json()).rows, [])
})
