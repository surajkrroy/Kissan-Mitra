const assert = require('node:assert/strict')

async function checkSite(origin) {
  async function read(path, status, mime) {
    const response = await fetch(new URL(path, origin), {
      redirect: 'error', signal: AbortSignal.timeout(90000),
    })
    assert.equal(response.status, status, path + ' unexpected HTTP status')
    assert.match(response.headers.get('content-type') || '', mime, path + ' unexpected content type')
    assert.match(response.headers.get('x-robots-tag') || '', /noindex/, path + ' missing staging header')
    return response
  }
  const result = await (await read('/api/health', 200, /application\/json/)).json()
  if (result.environment !== 'staging' || !result.success || result.database !== 'connected') {
    throw Error('Expected a connected staging API')
  }
  for (const path of ['/', '/login', '/marketplace', '/orders', '/order-tracking', '/checkout', '/farmer/dashboard', '/admin/dashboard', '/support', '/about', '/profile', '/mandi-prices']) {
    const html = await (await read(path, 200, /text\/html/)).text()
    if (!html.includes('id="root"')) throw Error('Missing React root')
    if (path === '/') {
      const src = html.match(/src="(\/assets\/[\w.-]+\.js)"/)?.[1]
      if (!src) throw Error('Missing bundled JavaScript')
      const bundle = await (await read(src, 200, /javascript/)).text()
      for (const label of ['Support desk', 'Delivery requirements', 'Marketplace terms', 'Order history', 'Payment & Refund Reports', 'Farmer settlement', 'Eligible after 48 hours']) {
        assert.ok(bundle.includes(label), 'Missing release feature: ' + label)
      }
      assert.ok(!bundle.includes('Buyer dashboard'), 'Old buyer navigation is still deployed')
      if (!bundle.includes('Staging · Test orders only.')) throw Error('Missing staging frontend')
    }
  }
  const catalogue = await (await read('/api/v1/products?limit=1', 200, /application\/json/)).json()
  assert.ok(Array.isArray(catalogue.data), 'Missing catalogue')
  const listing = catalogue.data[0]?._id
  if (listing) {
    assert.match(listing, /^[a-f0-9]{24}$/i)
    const reviews = await (await read('/api/v1/products/' + listing + '/reviews', 200, /application\/json/)).json()
    assert.ok(Array.isArray(reviews.data) && Number.isInteger(reviews.total), 'Missing customer reviews')
  }
  await read('/api/v1/orders/payment-options', 401, /application\/json/)
  for (const route of ['orders/mine', 'orders/support', 'orders/support/queue', 'admin/accounts', 'admin/payments', 'admin/workload', 'admin/activity', 'products/mine']) {
    await read('/api/v1/' + route, 401, /application\/json/)
  }
  await read('/api/v1/not-a-route', 404, /application\/json/)
}

if (require.main === module) {
  const [url, ...extra] = process.argv.slice(2)
  if (extra.length || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(url || '')) {
    console.error('Provide one HTTPS staging origin without credentials or query parameters.')
    process.exitCode = 1
  } else {
    checkSite(url).then(() => console.log('PASS | Staging database health, frontend, deep links, protected API and JSON 404'))
      .catch(error => {
        console.error('Staging check failed:', error.message)
        process.exitCode = 1
      })
  }
}

module.exports = { checkSite }
