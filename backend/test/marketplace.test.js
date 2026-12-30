const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { spawn } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const mongoose = require('mongoose')
let app = require('../src/app')

async function listen(t) {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  return 'http://127.0.0.1:' + server.address().port
}

test('orders require login and unknown API routes return JSON', async t => {
  const root = await listen(t)
  const health = await fetch(root + '/api/health')
  assert.equal(health.status, 503)
  const orders = await fetch(root + '/api/v1/orders/mine')
  assert.equal(orders.status, 401)
  const missing = await fetch(root + '/api/v1/missing')
  assert.equal(missing.status, 404)
  assert.equal((await missing.json()).success, false)
})

// Always run against a new local replica set. Never use the developer's MONGO_URI.
test('order and inventory lifecycle', {
  skip: !process.env.MONGOD_BIN && 'Set MONGOD_BIN to run the replica set integration suite',
  // Includes replica startup, backup/restore, authentication and all order scenarios.
  timeout: 240000,
}, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'km-test-'))
  const replica = 'km' + randomUUID().replaceAll('-', '')
  const db = spawn(process.env.MONGOD_BIN, [
    '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', '0',
    '--replSet', replica, '--nounixsocket', '--oplogSize', '64',
  ], { stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(async () => {
    await mongoose.disconnect()
    if (db.exitCode === null && db.kill()) await once(db, 'exit')
    await rm(directory, { recursive: true, force: true, maxRetries: 3 })
  })
  const port = await new Promise((resolve, reject) => {
    db.once('error', reject)
    db.once('exit', code => reject(new Error('mongod stopped, exit ' + code)))
    let buffer = ''
    db.stdout.on('data', chunk => {
      buffer = (buffer + chunk).slice(-65536)
      const match = buffer.match(/"msg":"Waiting for connections".*?"port":(\d+)/)
      if (match) resolve(Number(match[1]))
    })
  })
  const host = '127.0.0.1:' + port
  const url = 'mongodb://' + host + '/km_test'
  const bootstrap = await mongoose.createConnection(url + '?directConnection=true',
    { serverSelectionTimeoutMS: 4000 }).asPromise()
  try {
    await bootstrap.db.admin().command({ replSetInitiate: { _id: replica, members: [{ _id: 0, host }] } })
  } finally {
    await bootstrap.close()
  }
  process.env.JWT_SECRET = randomUUID()
  await mongoose.connect(url + '?replicaSet=' + replica, { serverSelectionTimeoutMS: 8000 })
  await Promise.all(Object.values(mongoose.models).map(model => model.init()))
  await t.test('read-only audit and repeatable index setup on a disposable replica', async () => {
    const { checkConnection, missingIndexes, prepareIndexes } = require('../src/config/databaseChecks')
    const { execFile } = require('node:child_process')
    const run = require('node:util').promisify(execFile)
    const uri = 'mongodb://' + host + '/km_readiness?replicaSet=' + replica
    const client = await new mongoose.mongo.MongoClient(uri).connect()
    const db = client.db()
    const cli = (...args) => run(process.execPath, [join(__dirname, '../scripts/database.js'), ...args], {
      env: { ...process.env, MONGO_URI: uri, NODE_ENV: 'development', KM_ENV: 'development' },
    })
    try {
      await checkConnection(client)
      assert.ok((await missingIndexes(db)).length)
      await assert.rejects(cli(), error => error.code === 2 && error.stdout.includes('MISSING'))
      await assert.rejects(cli('--prepare', 'km_readiness'), error => error.code === 1)
      assert.deepEqual(await db.listCollections().toArray(), [])
      await prepareIndexes(db)
      await prepareIndexes(db)
      assert.deepEqual(await missingIndexes(db), [])
      assert.match((await cli()).stdout, /PASS .*Required collections/)
      const users = db.collection('users')
      await users.insertOne({ email: 'test@example.invalid' })
      await assert.rejects(users.insertOne({ email: 'test@example.invalid' }), { code: 11000 })
      for (const [name, filter, sort] of [
        ['orders', { buyer: 'buyer' }, { createdAt: -1 }],
        ['orders', { 'items.farmer': 'farmer' }, { createdAt: -1 }],
        ['products', { status: 'active', quantityKg: { $gt: 0 } }, { createdAt: -1, _id: -1 }],
        ['products', { farmer: 'farmer' }, { createdAt: -1, _id: -1 }],
      ]) {
        const plan = await db.collection(name).find(filter).sort(sort).explain('queryPlanner')
        const winning = JSON.stringify(plan.queryPlanner.winningPlan)
        assert.match(winning, /IXSCAN/)
        assert.doesNotMatch(winning, /"stage":"SORT"/)
      }
    } finally { await client.close() }
  })
  await t.test('development index command only adds the four missing indexes and preserves data', async () => {
    const { prepareIndexes, missingIndexes } = require('../src/config/databaseChecks')
    const run = require('node:util').promisify(require('node:child_process').execFile)
    // This host is the fresh replica started above, never the configured Atlas host.
    const uri = 'mongodb://' + host + '/kisanmitra?replicaSet=' + replica
    const client = await new mongoose.mongo.MongoClient(uri).connect()
    const db = client.db()
    const cli = (...args) => run(process.execPath, [join(__dirname, '../scripts/database.js'), ...args], {
      env: { ...process.env, MONGO_URI: uri, NODE_ENV: 'development', KM_ENV: 'development' },
    })
    try {
      await assert.rejects(cli('--prepare', 'kisanmitra_production'), err => err.code === 1)
      await assert.rejects(cli('--prepare', 'kisanmitra'), err => err.code === 2 && err.stdout.includes('SKIP'))
      assert.deepEqual(await db.listCollections().toArray(), [])
      await prepareIndexes(db)
      for (const name of ['products', 'orders']) {
        const collection = db.collection(name)
        await collection.createIndex({ createdAt: 1 })
        for (const index of await collection.indexes()) {
          if (index.key.createdAt === -1) await collection.dropIndex(index.name)
        }
        await collection.insertOne({ _id: 'fixture', quantityKg: 42 })
      }
      assert.equal((await missingIndexes(db)).length, 4)
      const first = await cli('--prepare', 'kisanmitra')
      assert.equal(first.stdout.split('READY |').length - 1, 4)
      assert.match((await cli('--prepare', 'kisanmitra')).stdout, /No indexes to add/)
      assert.match((await cli()).stdout, /PASS .*Required collections/)
      for (const name of ['products', 'orders']) {
        assert.ok(await db.collection(name).indexExists('createdAt_1'))
        assert.deepEqual(await db.collection(name).find().toArray(), [{ _id: 'fixture', quantityKg: 42 }])
      }
    } finally { await client.close() }
  })
  await t.test('encrypted development backup restores all four collections into an isolated server', async () => {
    const { capture, seal, open } = require('../scripts/backup')
    const { restoreDrill } = require('../scripts/restoreDrill')
    const client = await new mongoose.mongo.MongoClient('mongodb://' + host + '/kisanmitra?replicaSet=' + replica).connect()
    try {
      const db = client.db()
      const secret = randomUUID()
      await db.collection('users').insertOne({ email: 'backup@example.invalid', at: new Date() })
      await db.collection('testreceipts').insertOne({ _id: 'example', orders: [new mongoose.Types.ObjectId()] })
      await db.collection('orders').insertOne({ amount: 12.25, items: [{ quantity: 2 }] })
      const data = await capture(client)
      const bytes = seal(data, secret)
      assert.ok(!bytes.includes('backup@example.invalid'))
      assert.throws(() => open(bytes, randomUUID()), /Cannot open/)
      const damaged = Buffer.from(bytes)
      damaged[damaged.length - 1] ^= 1
      assert.throws(() => open(damaged, secret), /Cannot open/)
      assert.deepEqual(await restoreDrill(open(bytes, secret)), { users: 1, products: 1, orders: 2, testreceipts: 1 })
      assert.deepEqual(await capture(client).then(s => s.rows), data.rows)
    } finally { await client.close() }
  })
  let root = await listen(t)
  async function request(method, path, token, body, status = 200) {
    const response = await fetch(root + '/api/v1/' + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
    })
    const payload = await response.json()
    assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status)
    return payload
  }
  async function register(name, role) {
    const data = { name, role, email: name + '@example.test', password: randomUUID() }
    return (await request('POST', 'auth/register', null, data, 201)).token
  }
  const farmer = await register('farmer', 'farmer')
  const buyer = await register('buyer', 'buyer')
  await t.test('profile edits are opt-in, self-only and limited to contact fields', async t => {
    const original = app.locals.profileEdits
    t.after(() => { app.locals.profileEdits = original })
    await request('PATCH', 'auth/me', null, { name: 'Test' }, 401)
    if (process.env.KM_PROFILE_EDITS !== '1') await request('PATCH', 'auth/me', buyer, { name: 'Test' }, 403)
    app.locals.profileEdits = true
    for (const invalid of [{ role: 'admin' }, { email: 'change@example.test' }, { password: 'anything' },
      { name: ' ' }, { phone: '123' }, { address: 'x'.repeat(301) }, { name: { nested: true } },
      { id: (await request('GET', 'auth/me', farmer)).user.id, name: 'Other' }]) {
      await request('PATCH', 'auth/me', buyer, invalid, 422)
    }
    const saved = (await request('PATCH', 'auth/me', buyer, { name: ' New Buyer ', address: 'Ranchi' })).user
    assert.equal(saved.name, 'New Buyer')
    assert.equal(saved.role, 'buyer')
    assert.equal(saved.password, undefined)
    assert.deepEqual((await request('GET', 'auth/me', buyer)).user, saved)
    assert.equal((await request('GET', 'auth/me', farmer)).user.name, 'farmer')
    await request('PATCH', 'auth/me', buyer, { name: 'buyer', address: '' })
  })
  const product = { name: 'Rice', pricePerKg: 20, quantityKg: 5, category: 'Grains', location: 'Ranchi' }
  const id = (await request('POST', 'products', farmer, product, 201)).data._id
  const path = 'products/' + id
  await t.test('optional nearby filter respects stock, visibility, location privacy and pagination', async () => {
    const center = { lat: 0, lng: 0 }
    const url = 'products/nearby?q=RadiusCrop&category=Grains&location=Ranchi'
    const nearby = (radiusKm, params = '') => request('POST', url + params, null, { center, radiusKm })
    const create = async (i, lng) => (await request('POST', 'products', farmer, {
      ...product, name: 'RadiusCrop ' + i, pricePerKg: 30 - i, farmArea: { lat: 0, lng },
    }, 201)).data
    const first = await create(1, 0.012345)
    const second = await create(2, 0.04)
    const third = await create(3, 0.1)
    const productPath = 'products/' + first._id
    try {
      assert.deepEqual(first.farmArea, { lat: 0, lng: 0.01 })
      assert.equal((await request('GET', productPath)).data.farmArea, undefined)
      assert.equal((await request('GET', 'products?q=RadiusCrop')).data[0].farmArea, undefined)
      assert.equal((await request('GET', 'products/mine', farmer)).data.some(p => p.farmArea), true)
      const page = await nearby(5, '&limit=1')
      assert.equal(page.pagination.total, 2)
      assert.equal(page.pagination.pages, 2)
      assert.equal(page.data[0]._id, first._id)
      assert.equal(page.data[0].distanceKm, 1)
      assert.equal(page.data[0].farmArea, undefined)
      assert.equal(page.data[0].farmer.name, 'farmer')
      assert.equal((await nearby(5, '&limit=1&page=2')).data[0]._id, second._id)
      assert.equal((await nearby(15, '&sort=price-low')).data[0]._id, third._id)
      assert.equal((await nearby(5, '&maxPrice=28')).pagination.total, 1)
      assert.equal((await nearby(5, '&minStock=8')).pagination.total, 0)
      assert.equal((await nearby(1)).pagination.total, 0)
      for (const body of [{ center, radiusKm: 201 }, { center, radiusKm: 0 },
        { center: { lat: 91, lng: 0 }, radiusKm: 10 }, { radiusKm: 5 }]) {
        await request('POST', url, null, body, 422)
      }
      await request('PATCH', productPath, farmer, { farmArea: { lat: 0, lng: '0' } }, 422)
      await request('PATCH', productPath, buyer, { farmArea: center }, 403)
      await request('PATCH', productPath, farmer, { status: 'hidden' })
      assert.equal((await nearby(5)).pagination.total, 1)
      await request('PATCH', productPath, farmer, { status: 'active', farmArea: null })
      assert.equal((await nearby(5)).pagination.total, 1)
      assert.equal((await request('GET', 'products?q=RadiusCrop')).pagination.total, 3)
    } finally {
      await mongoose.model('Product').deleteMany({ _id: { $in: [first._id, second._id, third._id] } })
    }
  })
  await t.test('catalogue sorts all matching listings before pagination', async t => {
    const collection = mongoose.model('Product').collection
    const rows = [[20, 8], [10, 2], [30, 4], [1, 100]].map(([pricePerKg, quantityKg], i) => ({
      ...product, name: 'Sort fixture ' + i, pricePerKg, quantityKg,
      status: i === 3 ? 'hidden' : 'active', createdAt: new Date(),
    }))
    const { insertedIds } = await collection.insertMany(rows)
    try {
      await t.test('price and stock bounds combine with search and visibility', async () => {
        const prefix = 'products?q=Sort%20fixture&category=Grains&location=Ranchi&'
        const matches = await request('GET', prefix + 'minPrice=20&maxPrice=30&minStock=8')
        assert.equal(matches.pagination.total, 1)
        assert.equal(matches.data[0].pricePerKg, 20)
        assert.equal((await request('GET', prefix + 'maxPrice=1')).pagination.total, 0)
        assert.equal((await request('GET', prefix + 'minStock=8.01')).pagination.total, 0)
        for (const bad of ['minPrice=2&maxPrice=1', 'minStock=-1', 'maxPrice=NaN', 'minPrice=1&minPrice=2']) {
          await request('GET', prefix + bad, null, undefined, 422)
        }
      })
      for (const [sort, page, expected] of [['stock', 1, 20], ['stock', 2, 30], ['price-low', 1, 10], ['price-high', 1, 30]]) {
        const result = await request('GET', 'products?q=Sort%20fixture&limit=1&page=' + page + '&sort=' + sort)
        assert.equal(result.pagination.total, 3)
        assert.equal(result.data[0].pricePerKg, expected)
      }
    } finally {
      await collection.deleteMany({ _id: { $in: Object.values(insertedIds) } })
    }
  })
  await t.test('admin routes reject guests and non-admin users', async () => {
    for (const route of ['overview', 'listings', 'accounts']) {
      await request('GET', 'admin/' + route, null, undefined, 401)
      for (const token of [buyer, farmer]) {
        await request('GET', 'admin/' + route, token, undefined, 403)
      }
    }
    await request('POST', 'auth/register', null, {
      name: 'staff', email: 'staff@example.test', password: randomUUID(), role: 'admin',
    }, 422)
  })
  const staff = await register('staff', 'buyer')
  await mongoose.model('User').updateOne({ email: 'staff@example.test' }, { role: 'admin' })
  await t.test('admin counts and account fields are limited to the directory contract', async () => {
    const result = await request('GET', 'admin/overview', staff)
    assert.deepEqual(result.data, { farmers: 1, buyers: 1, listings: 1, openOrders: 0 })
    const directory = await request('GET', 'admin/accounts?filter=farmer&q=Farm', staff)
    assert.equal(directory.pagination.total, 1)
    assert.deepEqual(Object.keys(directory.data[0]).sort(), ['_id', 'createdAt', 'isActive', 'name', 'role'])
    await request('GET', 'admin/accounts?filter=unknown', staff, undefined, 400)
    await request('GET', 'admin/listings?page=0', staff, undefined, 400)
  })
  await t.test('staging allows early review without hiding existing crops and previews enforcement', async t => {
    const saved = { KM_ENV: process.env.KM_ENV, KM_FARMER_VERIFICATION: process.env.KM_FARMER_VERIFICATION }
    t.after(async () => {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
      await mongoose.model('User').updateOne({ email: 'farmer@example.test' }, { $unset: { verification: 1 } })
    })
    process.env.KM_ENV = 'staging'
    process.env.KM_FARMER_VERIFICATION = 'review'
    const queue = 'admin/farmer-verifications'
    assert.equal((await request('GET', 'auth/me', farmer)).user.verification.enforced, false)
    const before = await request('GET', queue, staff)
    assert.deepEqual(before.impact, { total: 1, eligible: 0 })
    assert.equal(before.enforced, false)
    await request('POST', 'auth/farmer-verification', farmer, { confirm: true }, 201)
    const current = await request('GET', queue, staff)
    const row = current.data[0]
    assert.equal((await request('GET', 'products')).pagination.total, 1)
    await request('GET', path)
    await request('PATCH', queue + '/' + row._id + '/' + row.verification._id, staff, { decision: 'approved', checked: true })
    assert.deepEqual((await request('GET', queue, staff)).impact, { total: 1, eligible: 1 })
    process.env.KM_FARMER_VERIFICATION = '1'
    assert.equal((await request('GET', queue, staff)).enforced, true)
    await request('GET', path)
  })
  await t.test('manual verification gates public listings and checkout, including stale carts', async t => {
    const User = mongoose.model('User')
    const route = 'auth/farmer-verification'
    const queue = 'admin/farmer-verifications'
    const confirm = { confirm: true }
    const approve = { decision: 'approved', checked: true }
    app.locals.farmerVerification = true
    app.locals.profileEdits = true
    t.after(async () => {
      delete app.locals.farmerVerification
      delete app.locals.profileEdits
      await User.updateOne({ email: 'farmer@example.test' }, { $unset: { verification: 1 }, $set: { address: '' } })
    })
    await request('POST', route, null, confirm, 401)
    await request('POST', route, buyer, confirm, 403)
    await request('POST', route, farmer, { ...confirm, status: 'approved' }, 422)
    await request('POST', 'products', farmer, product, 403)
    await request('GET', path, null, undefined, 404)
    assert.equal((await request('GET', 'products')).pagination.total, 0)
    assert.equal((await request('GET', 'admin/overview', staff)).data.listings, 0)
    await request('PATCH', path, staff, { status: 'active' }, 403)
    assert.equal((await request('POST', route, farmer, confirm, 201)).verification.status, 'pending')
    await request('POST', route, farmer, confirm, 409)
    await request('GET', queue, farmer, undefined, 403)
    await request('POST', 'orders', buyer, { attemptId: randomUUID(), deliveryAddress: 'Isolated test',
      items: [{ productId: id, quantityKg: 1, expectedPricePerKg: 20 }] }, 409)
    const pending = async () => {
      const row = (await request('GET', queue, staff)).data[0]
      assert.deepEqual(Object.keys(row).sort(), ['_id', 'address', 'name', 'verification'])
      return queue + '/' + row._id + '/' + row.verification._id
    }
    const first = await pending()
    await request('PATCH', first, farmer, approve, 403)
    await request('PATCH', first, staff, { decision: 'approved' }, 422)
    await request('PATCH', first, staff, { decision: 'rejected' }, 422)
    await request('PATCH', first, staff, { decision: 'rejected', reason: 'name_mismatch' })
    assert.equal((await request('GET', 'auth/me', farmer)).user.verification.reason, 'name_mismatch')
    await request('POST', route, farmer, confirm, 201)
    await request('PATCH', first, staff, approve, 409)
    const second = await pending()
    await request('PATCH', second, staff, approve)
    await request('PATCH', second, staff, approve, 409)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
    const added = (await request('POST', 'products', farmer, product, 201)).data
    await request('DELETE', 'products/' + added._id, farmer)
    await request('PATCH', 'auth/me', farmer, { address: 'Changed' })
    await request('GET', path, null, undefined, 404)
    assert.equal((await request('GET', 'auth/me', farmer)).user.verification.status, 'unsubmitted')
  })
  await t.test('support cannot manage crops or read all orders', async () => {
    const listed = await request('GET', 'admin/listings?q=Ranchi', staff)
    const row = listed.data[0]
    assert.equal(row._id, id)
    assert.deepEqual(Object.keys(row.farmer).sort(), ['_id', 'name'])
    await request('PATCH', path, staff, { status: 'hidden', expectedUpdatedAt: row.updatedAt }, 403)
    await request('GET', path)
    await request('GET','orders/mine',staff,undefined,403)
    await request('GET','orders/notifications',staff,undefined,403)
    await request('POST','orders/support',buyer,{kind:'Help',message:'Need help'},201)
    const [entry]=(await request('GET','orders/support/queue',staff)).data
    assert.equal(entry.tickets.message,'Need help')
    await request('GET','orders/support/queue',farmer,undefined,403)
    await request('PATCH','orders/support/'+entry.tickets._id,staff,{reply:'Resolved'})
    assert.equal((await request('GET','orders/support',buyer)).data[0].reply,'Resolved')
    assert.deepEqual((await request('GET','admin/accounts/'+entry._id+'/orders',staff)).data,[])
    await mongoose.model('User').updateOne({ email: 'staff@example.test' }, { role: 'buyer' })
    await request('GET', 'admin/overview', staff, undefined, 403)
  })
  const buy = (price, status) => request('POST', 'orders', buyer, {
    attemptId: randomUUID(),
    items: [{ productId: id, quantityKg: 5, expectedPricePerKg: price }],
    deliveryAddress: 'Test address Ranchi',
  }, status)

  await t.test('changed price leaves all stock available', async () => {
    await buy(18, 409)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
  })
  await t.test('hidden stock stays hidden when replenished', async () => {
    await request('PATCH', path, farmer, { status: 'hidden' })
    await request('PATCH', path, farmer, { quantityKg: 5 })
    await request('GET', path, null, undefined, 404)
    await request('PATCH', path, farmer, { status: 'active' })
  })
  await t.test('payment simulator is disabled by default and rejects unsupported methods', async () => {
    assert.equal((await request('GET', 'orders/payment-options', buyer)).simulator, false)
    await request('POST', 'orders', buyer, { paymentMethod: 'simulator' }, 403)
    await request('POST', 'orders', buyer, { paymentMethod: 'paid' }, 422)
    await request('GET', 'orders/payment-options', farmer, undefined, 403)
  })
  await t.test('local simulation handles declines, cancellation, split orders, retries and stock', async () => {
    app.locals.paymentSimulator = true
    try {
      assert.equal((await request('GET', 'orders/payment-options', buyer)).simulator, true)
      const other = await register('other', 'farmer')
      const second = (await request('POST', 'products', other, product, 201)).data._id
      const payload = {
        paymentMethod: 'simulator', attemptId: randomUUID(), scenario: 'approve',
        deliveryAddress: 'Test address Ranchi', totalAmount: 1,
        items: [id, second].map(productId => ({ productId, quantityKg: 2, expectedPricePerKg: 20 })),
      }
      for (const scenario of ['decline', 'cancel', 'paid']) {
        await request('POST', 'orders', buyer, { ...payload, scenario }, 422)
      }
      assert.equal((await request('GET', 'orders/mine', buyer)).data.length, 0)
      assert.equal((await request('GET', path)).data.quantityKg, 5)
      const result = (await request('POST', 'orders', buyer, payload, 201)).data
      assert.equal(result.length, 2)
      assert.ok(result.every(o => o.totalAmount === 40 && o.testPaymentId === payload.attemptId))
      const replay = (await request('POST', 'orders', buyer, payload, 201)).data
      assert.deepEqual(replay.map(o => o._id).sort(), result.map(o => o._id).sort())
      await request('POST', 'orders', buyer, { ...payload, deliveryAddress: 'Changed address' }, 409)
      assert.equal((await request('GET', path)).data.quantityKg, 3)
      for (const o of result) {
        await request('PATCH', 'orders/' + o._id + '/status',
          o.items[0].product === id ? farmer : other, { status: 'cancelled' })
      }
      assert.equal((await request('GET', path)).data.quantityKg, 5)
      assert.equal((await request('GET', 'products/' + second)).data.quantityKg, 5)
    } finally {
      delete app.locals.paymentSimulator
    }
  })
  await t.test('UPI Lab requires opt-in, verifies status, rolls back failures and deduplicates', async t => {
    const body = {
      paymentMethod: 'upi-lab', attemptId: randomUUID(), deliveryAddress: 'Demo address',
      items: [{ productId: id, quantityKg: 2, expectedPricePerKg: 20 }],
    }
    const submit = status => request('POST', 'orders', buyer, body, status)
    await submit(403)
    app.locals.paymentSimulator = true
    t.after(() => { delete app.locals.paymentSimulator; delete app.locals.upiLab })
    await submit(403)
    app.locals.upiLab = true
    app.locals.requirePrepayment = true
    t.after(() => { delete app.locals.requirePrepayment })
    const real = global.fetch
    let mode = 'offline'
    let record
    let posts = 0
    t.mock.method(global, 'fetch', async (url, init) => {
      if (!url.startsWith('http://127.0.0.1:8077/')) return real(url, init)
      if (mode === 'offline') throw Error('offline')
      if (init.method === 'POST') {
        posts++
        const data = JSON.parse(init.body)
        assert.equal(data.amount, 4000)
        assert.deepEqual(Object.keys(data).sort(), ['amount', 'payee_vpa', 'payer_vpa', 'pin'])
        record = { ...data, txn_id: 'txn_0123456789abcdef', idempotency_key: init.headers['Idempotency-Key'],
          status: mode === 'decline' ? 'FAILED' : 'SUCCESS' }
        return Response.json(record)
      }
      return Response.json(mode === 'mismatch' ? { ...record, amount: 1 } : record)
    })
    await submit(503)
    mode = 'decline'
    await submit(422)
    mode = 'mismatch'
    body.attemptId = randomUUID()
    await submit(503)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
    mode = 'approve'
    const order = (await submit(201)).data
    assert.equal(order.labTransaction, record.txn_id)
    assert.equal((await submit(201)).data._id, order._id)
    assert.equal(posts, 3)
    assert.equal((await request('GET', path)).data.quantityKg, 3)
    await request('PATCH', 'orders/' + order._id + '/status', farmer, { status: 'cancelled' })
    assert.equal((await request('GET', path)).data.quantityKg, 5)
  })
  await t.test('COD is buyer-scoped, survives lost responses and serializes concurrent retries', async () => {
    const attemptId = randomUUID()
    const payload = { items: [{ productId: id, quantityKg: 2 }], deliveryAddress: 'Test address Ranchi' }
    const lookup = 'orders/attempts/' + attemptId
    await request('POST', 'orders', buyer, payload, 400)
    await request('POST', 'orders', buyer, { ...payload, attemptId: 'bad' }, 400)
    const send = async () => {
      const response = await fetch(root + '/api/v1/orders', {
        method: 'POST', body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + buyer, 'Idempotency-Key': attemptId },
      })
      assert.equal(response.status, 201)
      return (await response.json()).data._id
    }
    const results = await Promise.all(Array.from({ length: 6 }, send))
    assert.equal(new Set(results).size, 1)
    assert.equal(await send(), results[0])
    assert.equal((await request('GET', path)).data.quantityKg, 3)
    assert.deepEqual((await request('GET', lookup, buyer)).orderIds, [results[0]])
    assert.equal((await request('GET', lookup, staff)).state, 'unknown')
    await request('GET', lookup, farmer, undefined, 403)
    await request('POST', lookup + '/close', buyer, {}, 409)
    await request('POST', 'orders', buyer, { ...payload, attemptId, deliveryAddress: 'Another address' }, 409)
    await request('PATCH', 'orders/' + results[0] + '/status', farmer, { status: 'cancelled' })
    assert.equal(await send(), results[0])
    assert.equal((await request('GET', path)).data.quantityKg, 5)
    const closed = randomUUID()
    await request('POST', 'orders/attempts/' + closed + '/close', buyer, {})
    await request('POST', 'orders', buyer, { ...payload, attemptId: closed }, 409)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
  })
  await t.test('split lab refunds reconcile a lost response and never refund the active farm', async t => {
    const lab = require('../src/modules/orders/upiLab')
    const { check } = require('../src/modules/orders/labRefund')
    const Receipt = mongoose.model('CheckoutReceipt')
    const Order = mongoose.model('Order')
    const buyerId = (await request('GET', 'auth/me', buyer)).user.id
    const farmerId = (await request('GET', 'auth/me', farmer)).user.id
    const secondFarmer = await register('refundfarmer', 'farmer')
    const secondId = (await request('GET', 'auth/me', secondFarmer)).user.id
    const secondProduct = (await request('POST', 'products', secondFarmer, product, 201)).data._id
    const attempt = randomUUID()
    const key = buyerId + ':' + attempt
    const txn = 'txn_aaaabbbbccccdddd'
    const docs = await Order.create([1, 2].map((quantityKg, i) => ({
      buyer: buyerId, testPaymentId: attempt, labTransaction: txn,
      items: [{ product: i ? secondProduct : id, farmer: i ? secondId : farmerId, name: 'Rice',
        pricePerKg: 20, quantityKg, lineTotal: quantityKg * 20 }],
      deliveryAddress: 'Demo address', totalAmount: quantityKg * 20,
    })))
    await mongoose.model('Product').updateOne({ _id: id }, { $inc: { quantityKg: -1 } })
    await mongoose.model('Product').updateOne({ _id: secondProduct }, { $inc: { quantityKg: -2 } })
    await Receipt.create({ _id: key, orders: docs.map(o => o._id) })
    app.locals.upiLab = true
    t.after(() => { delete app.locals.upiLab })
    let returned = 0
    const posts = []
    t.mock.method(lab, 'debit', async () => ({ txn_id: txn, amount: 6000 }))
    t.mock.method(lab, 'returned', async () => returned)
    t.mock.method(lab, 'refund', async (_, amount) => {
      posts.push(amount)
      if (posts.length === 1) throw Error('Lost reply')
      returned += amount
    })
    const cancel = (i, token, status = 200) => request('PATCH', 'orders/' + docs[i]._id + '/status',
      token, { status: 'cancelled' }, status)
    await cancel(0, secondFarmer, 403)
    assert.equal((await cancel(0, farmer)).data.labRefund, 'pending')
    await cancel(0, farmer, 409)
    await check(key)
    assert.deepEqual(posts, [2000])
    returned = 2000
    await Promise.all([check(key), check(key)])
    assert.equal((await Order.findById(docs[0]._id)).labRefund, 'confirmed')
    assert.equal((await Order.findById(docs[1]._id)).labRefund, undefined)
    assert.equal((await cancel(1, secondFarmer)).data.labRefund, 'confirmed')
    assert.deepEqual(posts, [2000, 4000])
    assert.equal((await Receipt.findById(key)).refundedPaise, 6000)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
    assert.equal((await request('GET', 'products/' + secondProduct)).data.quantityKg, 5)
  })
  await t.test('startup repairs older cancellations once without restoring stock twice', async t => {
    const lab = require('../src/modules/orders/upiLab')
    const { check, recoverCancelled } = require('../src/modules/orders/labRefund')
    const Receipt = mongoose.model('CheckoutReceipt')
    const Order = mongoose.model('Order')
    const buyerId = (await request('GET', 'auth/me', buyer)).user.id
    const farmerId = (await request('GET', 'auth/me', farmer)).user.id
    const refunds = []
    let returned = 0
    t.mock.method(lab, 'debit', async (_, txn_id) => ({ txn_id, amount: 14000 }))
    t.mock.method(lab, 'returned', async () => returned)
    t.mock.method(lab, 'refund', async (_, amount) => { refunds.push(amount); returned += amount })
    for (const alreadyRefunded of [false, true]) {
      returned = alreadyRefunded ? 14000 : 0
      const attempt = randomUUID()
      const key = buyerId + ':' + attempt
      const order = await Order.create({
        buyer: buyerId, status: 'cancelled', testPaymentId: attempt,
        labTransaction: 'txn_' + randomUUID().replaceAll('-', '').slice(0, 16),
        items: [{ product: id, farmer: farmerId, name: 'Wheat', pricePerKg: 28, quantityKg: 5, lineTotal: 140 }],
        deliveryAddress: 'Demo address', totalAmount: 140,
      })
      await Receipt.collection.insertOne({ _id: key, orders: [order._id] })
      await recoverCancelled()
      assert.equal((await Order.findById(order._id)).labRefund, 'pending')
      await Promise.all([check(key), check(key)])
      await recoverCancelled()
      await check(key)
      assert.equal((await Order.findById(order._id)).labRefund, 'confirmed')
      assert.equal((await request('GET', path)).data.quantityKg, 5)
      assert.deepEqual(refunds, [14000])
    }
  })
  await t.test('orphan demo debit is refunded only once and cannot become an order', async t => {
    const lab = require('../src/modules/orders/upiLab')
    const { check } = require('../src/modules/orders/labRefund')
    const Receipt = mongoose.model('CheckoutReceipt')
    const attempt = randomUUID()
    const key = (await request('GET', 'auth/me', buyer)).user.id + ':' + attempt
    await Receipt.create({ _id: key, labDue: new Date(0) })
    t.mock.method(lab, 'debit', async () => ({ txn_id: 'txn_aa00aa00aa00aa00', amount: 8400 }))
    t.mock.method(lab, 'returned', async () => 0)
    const refund = t.mock.method(lab, 'refund', async () => {})
    await Promise.all([check(key), check(key)])
    await check(key)
    assert.equal(refund.mock.callCount(), 1)
    const receipt = await Receipt.findById(key)
    assert.equal(receipt.refundedPaise, 8400)
    assert.equal(receipt.closed, true)
    assert.equal(receipt.orders.length, 0)
  })
  const beforeSale = (await request('GET', path)).data
  const order = (await buy(20, 201)).data
  await t.test('stale farmer form cannot overwrite a sale', async () => {
    await request('PATCH', path, farmer, { quantityKg: 5, expectedUpdatedAt: beforeSale.updatedAt }, 409)
    await request('GET', path, null, undefined, 404)
  })
  await t.test('open order prevents product deletion', async () => {
    await request('DELETE', path, farmer, undefined, 409)
  })
  await t.test('cancellation restores inventory only once', async () => {
    const cancel = code => request('PATCH', 'orders/' + order._id + '/status', farmer, { status: 'cancelled' }, code)
    await cancel(200)
    await cancel(409)
    assert.equal((await request('GET', path)).data.quantityKg, 5)
  })
  await t.test('an unreferenced listing can be deleted by its owner', async () => {
    const extra = (await request('POST', 'products', farmer, product, 201)).data._id
    await request('DELETE', 'products/' + extra, buyer, undefined, 403)
    await request('DELETE', 'products/' + extra, farmer)
    await request('GET', 'products/' + extra, null, undefined, 404)
  })
  await t.test('restocking a sold-out product republishes it', async () => {
    await buy(20, 201)
    await request('PATCH', path, farmer, { quantityKg: 3 })
    assert.equal((await request('GET', path)).data.quantityKg, 3)
  })

  await t.test('buyer actions enforce ownership, delivery, review and one-time stock changes', async () => {
    const otherBuyer = await register('otherreturnbuyer', 'buyer')
    const listing = (await request('POST', 'products', farmer, { ...product, quantityKg: 10, pricePerKg: 35 }, 201)).data._id
    const place = async () => (await request('POST', 'orders', buyer, {
      attemptId: randomUUID(), deliveryAddress: 'Test address Ranchi',
      items: [{ productId: listing, quantityKg: 5, expectedPricePerKg: 35 }],
    }, 201)).data._id
    let key = await place()
    const act = (token, status, code = 200, reason = 'Damaged') =>
      request('PATCH', 'orders/' + key + '/status', token, { status, reason }, code)
    const stock = async () => (await request('GET', 'products/' + listing)).data.quantityKg
    await act(otherBuyer, 'cancelled', 403)
    await act(buyer, 'accepted', 403)
    await act(buyer, 'return_requested', 409)
    await act(buyer, 'cancelled')
    await act(buyer, 'cancelled', 409)
    assert.equal(await stock(), 10)
    key = await place()
    for (const status of ['accepted', 'packed', 'shipped', 'delivered']) await act(farmer, status)
    await act(buyer, 'cancelled', 409)
    await act(otherBuyer, 'return_requested', 403)
    await act(buyer, 'return_requested', 422, ' ')
    await act(buyer, 'return_requested')
    await act(buyer, 'return_requested', 409)
    await act(buyer, 'return_approved', 403)
    await act(farmer, 'returned', 409)
    await act(farmer, 'return_approved')
    await act(farmer, 'return_rejected', 409)
    const result = (await act(farmer, 'returned')).data
    assert.equal(result.returnStatus, 'returned')
    assert.equal(result.returnReason, 'Damaged')
    await request('GET', 'orders/notifications', null, undefined, 401)
    assert.deepEqual((await request('GET', 'orders/notifications', otherBuyer)).data, [])
    for (const token of [buyer, farmer]) {
      const events = (await request('GET', 'orders/notifications', token)).data
      assert.ok(events.length <= 50)
      assert.equal(events[0].orderId, key)
      assert.equal(events[0].status, 'returned')
      assert.deepEqual(events[0].crops, ['Rice'])
      assert.equal(events[1].status, 'return_approved')
      assert.equal(events[0].position, 7)
      assert.doesNotMatch(JSON.stringify(events), /deliveryAddress|returnReason|email|buyer|Damaged|testPaymentId/)
    }
    await act(farmer, 'returned', 409)
    assert.equal(await stock(), 5)
  })

  await t.test('shipping preserves order ownership, validates updates and rejects stale edits', async () => {
    const other = await register('shippingother', 'farmer')
    const listing = (await request('POST', 'products', farmer, { ...product, quantityKg: 5 }, 201)).data
    const id = (await request('POST', 'orders', buyer, {
      attemptId: randomUUID(), deliveryAddress: 'Test address Ranchi',
      items: [{ productId: listing._id, quantityKg: 1, expectedPricePerKg: listing.pricePerKg }],
    }, 201)).data._id
    const act = (token, status, shipment, expected = 200) =>
      request('PATCH', 'orders/' + id + '/status', token, { status, shipment }, expected)
    const shipment = { partner: 'Blue Dart', trackingId: 'TEST-451', revision: 0 }
    await act(farmer, 'shipped', shipment, 409)
    await act(farmer, 'accepted')
    await act(farmer, 'packed')
    await act(buyer, 'shipped', shipment, 403)
    await act(other, 'shipped', shipment, 403)
    await act(farmer, 'shipped', { ...shipment, trackingId: 'https://example.org' }, 422)
    await act(farmer, 'shipped', shipment)
    const fix = { ...shipment, revision: 1, trackingId: 'TEST-452' }
    await act(farmer, 'shipped', fix)
    await act(farmer, 'shipped', fix, 409)
    const [row] = (await request('GET', 'orders/mine?orderId=' + id, buyer)).data
    assert.equal(row.shipment.trackingId, fix.trackingId)
    assert.equal(row.shipment.revision, 2)
    assert.equal(row.statusHistory.at(-1).status, 'tracking_updated')
    assert.deepEqual((await request('GET', 'orders/mine?orderId=' + id, other)).data, [])
    await act(farmer, 'delivered')
    await act(farmer, 'shipped', { ...fix, revision: 2 }, 409)
  })

  await t.test('Razorpay test checkout binds the amount, verifies capture and tolerates retries', async t => {
    const gateway = require('../src/modules/orders/razorpayTest')
    const config = { RAZORPAY_TEST_KEY_ID: 'rzp_test_fixture', RAZORPAY_TEST_KEY_SECRET: randomUUID() }
    assert.equal(gateway.enabled(config, 'kisanmitra'), true)
    assert.equal(gateway.enabled({ ...config, RAZORPAY_TEST_KEY_ID: 'rzp_live_fixture' }, 'kisanmitra'), false)
    assert.equal(gateway.enabled(config, 'kisanmitra_local'), false)
    assert.equal(gateway.enabled({ ...config, NODE_ENV: 'production' }, 'kisanmitra'), false)
    const original = { ...process.env }
    t.after(() => {
      for (const key of Object.keys(config)) {
        if (original[key] === undefined) delete process.env[key]
        else process.env[key] = original[key]
      }
    })
    const listing = (await request('POST', 'products', farmer, { ...product, quantityKg: 15, pricePerKg: 35 }, 201)).data._id
    const data = { attemptId: randomUUID(), paymentMethod: 'razorpay-test', deliveryAddress: 'Dummy address Ranchi',
      items: [{ productId: listing, quantityKg: 5, expectedPricePerKg: 35 }] }
    const post = (status, proof) => request('POST', 'orders', buyer, { ...data, proof }, status)
    const stock = async () => (await request('GET', 'products/' + listing)).data.quantityKg
    await post(403)
    Object.assign(process.env, config)
    t.mock.method(gateway, 'enabled', () => true)
    let creates = 0
    const payment = { id: 'pay_1', order_id: 'order_1', amount: 17500, amount_refunded: 0, currency: 'INR',
      captured: false, status: 'authorized' }
    t.mock.method(gateway, 'api', async (path, body) => {
      if (path === 'orders') return { ...body, id: 'order_' + (++creates) }
      if (path === 'payments/pay_1') return payment
      if (path === 'orders/order_1/payments') return { items: [] }
      if (path === 'orders/order_2/payments') return { items: [{ ...payment, id: 'pay_2', order_id: 'order_2' }] }
      throw Error('Unexpected gateway request')
    })
    app.locals.requirePrepayment = true
    t.after(() => { delete app.locals.requirePrepayment })
    const start = await post(202)
    assert.equal(start.checkout.amount, 17500)
    assert.ok(!JSON.stringify(start).includes(config.RAZORPAY_TEST_KEY_SECRET))
    assert.deepEqual(await post(202), start)
    assert.equal(creates, 1)
    const proof = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1',
      razorpay_signature: require('node:crypto').createHmac('sha256', config.RAZORPAY_TEST_KEY_SECRET)
        .update('order_1|pay_1').digest('hex') }
    await post(403, { ...proof, razorpay_signature: '0'.repeat(64) })
    await post(409, proof)
    payment.status = 'captured'
    payment.captured = true
    payment.amount = 1
    await post(409, proof)
    assert.equal(await stock(), 15)
    payment.amount = 17500
    const placed = await Promise.all([post(201, proof), post(201, proof)])
    assert.equal(placed[0].data._id, placed[1].data._id)
    assert.equal(placed[0].data.razorpayTestPayment, 'pay_1')
    assert.equal(await stock(), 10)
    data.attemptId = randomUUID()
    await post(202)
    assert.equal((await post(201)).data.razorpayTestPayment, 'pay_2')
    assert.equal(await stock(), 5)
  })

  await t.test('bootstrap creates only one admin and verifies login and dashboard access', async () => {
    const { createAdmin, adminStatus } = require('../scripts/admin')
    const password = randomUUID()
    assert.deepEqual(await adminStatus(), { total: 0, active: 0 })
    assert.match(await createAdmin('Existing', 'BUYER@example.test', password), /already registered/)
    assert.equal((await request('GET', 'auth/me', buyer)).user.role, 'buyer')
    const email = 'owner@example.test'
    assert.match(await createAdmin('Owner', email, password), /Admin created/)
    assert.match(await createAdmin('Another', 'second@example.test', password), /admin already exists/)
    assert.deepEqual(await adminStatus(), { total: 1, active: 1 })
    const login = await request('POST', 'auth/login', null, { email, password })
    assert.equal(login.user.role, 'admin')
    await request('GET', 'admin/overview', login.token)
    await request('GET', 'admin/accounts', login.token)
    await request('GET', 'admin/listings', login.token)
    await request('GET', 'orders/mine', login.token, undefined, 403)
  })
  await t.test('only delivered purchases can be reviewed once per crop, with private order fields excluded', async t => {
    const moderator = await register('reviewmod', 'buyer')
    await mongoose.model('User').updateOne({ email: 'reviewmod@example.test' }, { role: 'admin' })
    t.after(async () => {
      await mongoose.model('User').updateOne({ email: 'reviewmod@example.test' }, { role: 'buyer' })
    })
    const listing = (await request('POST', 'products', farmer, { ...product, quantityKg: 30 }, 201)).data._id
    const item = { productId: listing, quantityKg: 1, expectedPricePerKg: 20 }
    const payload = { attemptId: randomUUID(), deliveryAddress: 'Private Street', items: [item] }
    const order = (await request('POST', 'orders', buyer, payload, 201)).data
    const endpoint = 'orders/' + order._id + '/reviews/' + listing
    const publicPath = 'products/' + listing + '/reviews'
    const read = () => request('GET', publicPath)
    const body = { rating: 4, comment: '  Good grain  ' }
    await request('POST', endpoint, null, body, 401)
    await request('POST', endpoint, buyer, body, 409)
    assert.equal((await read()).average, null)
    for (const status of ['accepted', 'packed', 'shipped', 'delivered']) {
      await request('PATCH', 'orders/' + order._id + '/status', farmer, { status })
    }
    await request('POST', endpoint, farmer, body, 403)
    await request('POST', endpoint, staff, body, 409)
    await request('POST', 'orders/' + order._id + '/reviews/' + id, buyer, body, 409)
    for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: 2.5 }, { rating: '4' },
      { rating: 2, comment: 'x'.repeat(501) }, { ...body, hidden: true }]) {
      await request('POST', endpoint, buyer, bad, 422)
    }
    const race = await Promise.all([1, 2].map(() => fetch(root + '/api/v1/' + endpoint, {
      method: 'POST', headers: { Authorization: 'Bearer ' + buyer, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })))
    assert.deepEqual(race.map(r => r.status).sort(), [201, 409])
    const result = await read()
    assert.equal(result.total, 1)
    assert.equal(result.average, 4)
    assert.deepEqual(Object.keys(result.data[0]).sort(), ['comment', 'createdAt', 'rating'])
    assert.equal(result.data[0].comment, 'Good grain')
    assert.deepEqual((await request('GET', publicPath + '?page=2')).data, [])
    await request('GET', publicPath + '?page=-1', null, undefined, 400)
    await request('PATCH', 'products/' + listing, farmer, { status: 'hidden' })
    await request('GET', publicPath, null, undefined, 404)
    await request('PATCH', 'products/' + listing, farmer, { status: 'active' })
    const stored = (await request('GET', 'orders/mine?orderId=' + order._id, buyer)).data[0].items[0].review
    const first = endpoint + '/' + stored.version
    await request('DELETE', first, farmer, undefined, 403)
    await request('DELETE', first, staff, undefined, 404)
    await request('DELETE', first, buyer)
    assert.equal((await read()).total, 0)
    const next = (await request('POST', endpoint, buyer, { rating: 5 }, 201)).review
    await request('DELETE', first, moderator, undefined, 403)
    await request('DELETE', endpoint + '/' + next.version, moderator, undefined, 403)
    await request('DELETE', endpoint + '/' + next.version, buyer)
    assert.equal((await read()).total, 0)
    const Order = mongoose.model('Order')
    for (const extra of [{ sample: true }, { testPaymentId: randomUUID() }, { status: 'cancelled' }]) {
      const fixture = await Order.create({ buyer: order.buyer, items: order.items, deliveryAddress: 'Private Street',
        totalAmount: 20, status: 'delivered', ...extra })
      await request('POST', 'orders/' + fixture.id + '/reviews/' + listing, buyer, body, 409)
    }
  })

  await t.test('radius and minimum block checkout without consuming stock', async () => {
    const listing = (await request('POST','products',farmer,{...product,quantityKg:20,farmArea:{lat:0,lng:0},delivery:{rangeKm:15,minimumKg:2,stepKg:2},paymentMode:'cod'},201)).data
    const center={lat:0.1,lng:0}
    const row=(await request('POST','orders/quote',buyer,{ids:[listing._id],center})).data[0]
    assert.equal(row.minimumKg,4)
    const buy=(point,kg,status)=>request('POST','orders',buyer,{attemptId:randomUUID(),center:point,deliveryAddress:'Test address Ranchi',items:[{productId:listing._id,quantityKg:kg}]},status)
    await buy(null,4,409)
    await buy(center,3,409)
    await buy({lat:1,lng:1},10,409)
    const order=(await buy(center,4,201)).data
    assert.equal(order.items[0].minimumKg,4)
    assert.equal((await request('GET','products/'+listing._id)).data.quantityKg,16)
  })
  await t.test('prepayment gate rejects new COD, samples and client approval while allowing completed retries', async t => {
    const listing = (await request('POST', 'products', farmer, product, 201)).data._id
    const payload = { attemptId: randomUUID(), deliveryAddress: 'Delivery address',
      items: [{ productId: listing, quantityKg: 1, expectedPricePerKg: 20 }] }
    const original = (await request('POST', 'orders', buyer, payload, 201)).data
    app.locals.requirePrepayment = true
    app.locals.paymentSimulator = true
    t.after(() => { delete app.locals.requirePrepayment; delete app.locals.paymentSimulator })
    const options = await request('GET', 'orders/payment-options', buyer)
    assert.equal(options.prepaymentRequired, true)
    assert.equal(options.simulator, false)
    assert.equal((await request('POST', 'orders', buyer, payload, 201)).data._id, original._id)
    for (const extra of [{}, { paymentMethod: 'cod' }, { sample: true }, { paymentMethod: 'simulator', scenario: 'approve' }]) {
      await request('POST', 'orders', buyer, { ...payload, attemptId: randomUUID(), ...extra }, 409)
    }
    assert.equal((await request('GET', 'products/' + listing)).data.quantityKg, 4)
  })

  await t.test('COD samples enforce limits, bind retries and restore stock once', async () => {
    const crop = (await request('POST', 'products', farmer, { ...product, quantityKg: 12 }, 201)).data
    const item = { productId: crop._id, quantityKg: 3, expectedPricePerKg: 20 }
    const body = { sample: true, attemptId: randomUUID(), items: [item], sampleNote: 'Check grain',
      deliveryAddress: 'Test address in Ranchi' }
    const stock = async () => (await request('GET', 'products/' + crop._id)).data.quantityKg
    for (const bad of [{ items: [item, item] }, { sampleNote: 'x'.repeat(301) }, { paymentMethod: 'simulator' },
      ...[0, 1.5, 11].map(quantityKg => ({ items: [{ ...item, quantityKg }] }))]) {
      await request('POST', 'orders', buyer, { ...body, ...bad }, 422)
    }
    await request('POST', 'orders', farmer, body, 403)
    await request('POST', 'orders', buyer, { ...body, attemptId: randomUUID(), items: [{ ...item, expectedPricePerKg: 19 }] }, 409)
    assert.equal(await stock(), 12)
    const [one, two] = await Promise.all([1, 2].map(() => request('POST', 'orders', buyer, body, 201)))
    assert.equal(one.data._id, two.data._id)
    assert.equal(one.data.sample, true)
    assert.equal(one.data.totalAmount, 60)
    assert.equal(one.data.sampleNote, body.sampleNote)
    await request('POST', 'orders', buyer, { ...body, sampleNote: 'Different' }, 409)
    await request('POST', 'orders', buyer, { ...body, sample: false, sampleNote: '' }, 409)
    assert.equal(await stock(), 9)
    const route = 'orders/' + one.data._id + '/status'
    await request('PATCH', route, farmer, { status: 'cancelled' })
    await request('PATCH', route, buyer, { status: 'cancelled' }, 409)
    assert.equal(await stock(), 12)
  })

  await t.test('10.34 farm delivery, support privacy and settlement hold across roles', async t => {
    const original = app.locals.paymentSimulator
    t.after(() => { app.locals.paymentSimulator = original })
    app.locals.paymentSimulator = true
    const agent = await register('supportagent', 'buyer')
    await mongoose.model('User').updateOne({ email: 'supportagent@example.test' }, { role: 'admin' })
    const other = await register('othercustomer', 'buyer')
    const center = { lat: 0.11, lng: 0 }
    const crop = (await request('POST', 'products', farmer, {
      ...product, name: 'Delivery check', quantityKg: 16, paymentMode: 'online',
      farmArea: { lat: 0, lng: 0 }, delivery: { rangeKm: 20, minimumKg: 2, stepKg: 3 },
    }, 201)).data
    async function visible(point, radiusKm) {
      const result = await request('POST', 'products/nearby', buyer, { center: point, radiusKm })
      return result.data.some(row => row._id === crop._id)
    }
    assert.equal(await visible(center, 10), false)
    assert.equal(await visible(center, 15), true)
    assert.equal(await visible({ lat: 0.21, lng: 0 }, 50), false)
    const [quote] = (await request('POST', 'orders/quote', buyer, { ids: [crop._id], center })).data
    assert.equal(quote.minimumKg, 5)
    assert.equal(quote.payment, 'online')
    const payload = { center, deliveryAddress: 'Isolated test destination',
      items: [{ productId: crop._id, quantityKg: 5, expectedPricePerKg: 20 }] }
    await request('POST', 'orders', buyer, { ...payload, attemptId: randomUUID() }, 409)
    const order = (await request('POST', 'orders', buyer, { ...payload,
      attemptId: randomUUID(), paymentMethod: 'simulator', scenario: 'approve' }, 201)).data
    const route = 'orders/' + order._id + '/status'
    await request('PATCH', route, agent, { status: 'accepted' }, 403)
    for (const status of ['accepted', 'packed', 'shipped', 'delivered']) {
      await request('PATCH', route, farmer, { status, ...(status === 'shipped' &&
        { shipment: { partner: 'Local carrier', trackingId: 'KM-123', revision: 0 } }) })
    }
    const read = async token => (await request('GET', 'orders/mine?orderId=' + order._id, token)).data[0]
    assert.equal(await read(other), undefined)
    const delivered = await read(buyer)
    assert.equal(delivered.shipment.trackingId, 'KM-123')
    assert.equal(delivered.settlement.state, 'held')
    assert.equal(Date.parse(delivered.settlement.due) - Date.parse(delivered.statusHistory.find(e => e.status === 'delivered').at), 48*3600000)
    const ticket = { orderId: order._id, kind: 'Complaint', message: 'Check delivery' }
    await request('POST', 'orders/support', other, ticket, 404)
    await request('POST', 'orders/support', buyer, ticket, 201)
    await request('POST', 'orders/support', buyer, ticket, 409)
    assert.equal((await read(farmer)).settlement.state, 'disputed')
    assert.deepEqual((await request('GET', 'orders/support', farmer)).data, [])
    const entry = (await request('GET', 'orders/support/queue', agent)).data.find(row => row.tickets.orderId === order._id)
    const history = 'admin/accounts/' + entry._id + '/orders'
    await request('GET', history, farmer, undefined, 403)
    const summary = (await request('GET', history, agent)).data.find(row => row._id === order._id)
    assert.equal(summary.totalAmount, 100)
    for (const field of ['deliveryAddress', 'testPaymentId', 'buyer', 'shipment']) assert.equal(field in summary, false)
    const answer = 'orders/support/' + entry.tickets._id
    for (const name of ['payments','activity','workload']) {
      await request('GET','admin/'+name,buyer,undefined,403)
      await request('GET','admin/'+name,farmer,undefined,403)
      await request('GET','admin/'+name,null,undefined,401)
    }
    const workload = (await request('GET','admin/workload',agent)).data
    assert.ok(workload.complaints >= 1)
    const rows = (await request('GET','admin/payments',agent)).data
    assert.ok(rows.some(row=>row._id==='Simulator' && row.value>=10000))
    assert.ok(rows.some(row=>row._id==='COD'))
    assert.equal(rows.find(row=>row._id==='COD').settlements,undefined)
    const buckets = data => data.find(row=>row._id==='Simulator').settlements
    const before = buckets(rows)
    assert.ok(before.disputed.value>=10000)
    for (const row of rows.filter(r=>r.settlements)) {
      for (const key of ['orders','value']) assert.equal(Object.values(row.settlements).reduce((n,b)=>n+b[key],0),row[key])
    }
    assert.ok(!JSON.stringify(rows).includes(order._id))
    const queueFor = async group => (await request('GET','orders/support/queue?group='+group,agent)).data
    assert.ok((await queueFor('complaints')).some(row=>row.tickets.orderId===order._id))
    assert.ok(!(await queueFor('help')).some(row=>row.tickets.orderId===order._id))
    await request('PATCH', answer, agent, { reply: 'Checked' })
    const historyRows = (await request('GET','admin/activity?page=1',agent)).data
    assert.ok(historyRows.some(row=>row.action==='Complaint closed' && row.ref===entry.tickets._id.slice(-6)))
    assert.ok(historyRows.some(row=>row.action==='Farmer approved'))
    assert.ok(historyRows.some(row=>row.action==='Farmer rejected'))
    assert.deepEqual(Object.keys(historyRows[0]).sort(),['action','actor','at','ref'])
    await request('GET','admin/activity?page=-1',agent,undefined,400)
    await request('PATCH', answer, agent, { reply: 'Duplicate' }, 409)
    const report = async () => buckets((await request('GET','admin/payments',agent)).data)
    const after = await report()
    assert.equal(after.held.value,before.held.value+10000)
    assert.equal(after.disputed.orders,before.disputed.orders-1)
    assert.equal((await read(farmer)).settlement.state, 'held')
    // Age only the isolated order, never the host clock or a staging record.
    const aged = await mongoose.model('Order').updateOne(
      { _id: order._id, 'statusHistory.status': 'delivered' },
      { $set: { 'statusHistory.$.at': new Date(Date.now()-49*3600000) } })
    assert.equal(aged.modifiedCount,1)
    assert.equal((await read(farmer)).settlement.state,'eligible')
    const eligible = await report()
    assert.equal(eligible.eligible.value,after.eligible.value+10000)
    assert.equal(eligible.held.orders,after.held.orders-1)
    await request('PATCH', route, buyer, { status: 'return_requested', reason: 'Quality issue' })
    assert.deepEqual(await report(),before)
    assert.equal((await read(buyer)).settlement.state, 'disputed')
    await request('PATCH',route,agent,{status:'return_approved'},403)
    await request('PATCH',route,farmer,{status:'return_approved'})
    assert.equal((await read(farmer)).settlement.state,'disputed')
    assert.deepEqual(await report(),before)
    await request('PATCH',route,farmer,{status:'returned'})
    await request('PATCH',route,farmer,{status:'returned'},409)
    for (const token of [buyer,farmer]) assert.equal((await read(token)).settlement.state,'excluded')
    const finalReport = await report()
    assert.equal(finalReport.excluded.value,before.excluded.value+10000)
    assert.equal(finalReport.disputed.orders,before.disputed.orders-1)
    assert.deepEqual(finalReport.eligible,before.eligible)
  })
  await t.test('13A grouped tiers, server price, stale requests and stock rollback', async t => {
    const old=app.locals.paymentSimulator
    t.after(()=>{app.locals.paymentSimulator=old})
    app.locals.paymentSimulator=true
    const trade={unitKg:5,retail:150,wholesale:120,threshold:100,minimum:5,maximum:5000,variety:'Local',grade:'A'}
    const listing={...product,name:'Trade rice',quantityKg:200,pricePerKg:30,trade}
    await request('POST','products',farmer,{...listing,trade:{...trade,threshold:95}},422)
    const ids=[]
    for (let i=0;i<2;i++) ids.push((await request('POST','products',farmer,listing,201)).data._id)
    const quote=async quantities=>(await request('POST','orders/quote',buyer,{ids,quantities})).data
    assert.ok((await quote([50,49])).every(r=>r.trade.tier==='retail'))
    assert.ok((await quote([50,50])).every(r=>r.trade.price===24 && r.payment==='online'))
    const buy=(quantities,price,status,method='simulator')=>request('POST','orders',buyer,{
      attemptId:randomUUID(),deliveryAddress:'Isolated destination',paymentMethod:method,
      ...(method==='simulator'&&{scenario:'approve'}),
      items:quantities.map((quantityKg,i)=>({productId:ids[i],quantityKg,expectedPricePerKg:price}))
    },status)
    await buy([4],30,409)
    await buy([5.5],30,409)
    await buy([50,51],24,409)
    await buy([50,50],30,409)
    await buy([100],24,409,'cod')
    assert.ok((await quote([50,50])).every(r=>r.stock===200))
    const order=(await buy([50,50],24,201)).data
    assert.equal(order.totalAmount,2400)
    assert.ok(order.items.every(i=>i.tier==='wholesale' && i.groupKg===100 && i.pricePerKg===24))
    assert.equal((await buy([6],30,201)).data.totalAmount,180)
  })


  await t.test('13A quote corrects the grouped quantity and checks farmer limits across grades',async()=>{
    const trade={unitKg:1,retail:20,wholesale:18,minimum:5,maximum:167,threshold:100,variety:'Local',grade:'A'}
    const data={...product,name:'Quantity rice',quantityKg:250,pickupKg:102,trade}
    const create=async changes=>(await request('POST','products',farmer,{...data,...changes},201)).data._id
    await request('POST','products',farmer,{...data,paymentMode:'cod'},422)
    const first=await create({})
    await request('PATCH','products/'+first,farmer,{pickupKg:168},422)
    const second=await create({pickupKg:5})
    const grade=await create({trade:{...trade,grade:'B',maximum:150},pickupKg:5})
    const quote=async(ids,quantities,pickup=false)=>(await request('POST','orders/quote',buyer,{ids,quantities,pickup})).data
    const [solo]=await quote([first],[10],true)
    assert.equal(solo.minimumKg,105)
    assert.equal(solo.maximumKg,165)
    assert.equal(solo.suggestedKg,105)
    const pair=await quote([first,second],[102,6],true)
    const row=pair.find(q=>q.id===first)
    assert.equal(row.suggestedKg,104)
    assert.equal(row.maximumKg,159)
    const group=await quote([first,second],[104,6],true)
    assert.ok(group.every(q=>!q.issue && !q.trade.issue && q.trade.price===18 && q.payment==='online'))
    const ids=[first,grade]
    const tooMuch=await quote(ids,[80,80])
    assert.ok(tooMuch.every(q=>q.suggestedKg===70 && q.trade.tier==='retail'))
    await request('POST','orders',buyer,{attemptId:randomUUID(),deliveryAddress:'Test destination',
      items:ids.map(productId=>({productId,quantityKg:80,expectedPricePerKg:20}))},409)
    assert.ok((await quote(ids,[70,80])).every(q=>q.stock===250 && !q.trade.issue))
  })

  await t.test('13B farmer can store and clear only market identifiers, never a reported rate', async()=>{
    const mandi={market:'Ranchi APMC',district:'Ranchi',state:'Jharkhand'}
    const trade={unitKg:1,retail:20,wholesale:18,minimum:5,maximum:500,threshold:100,variety:'Local',grade:'A',mandi}
    const create=(mandi,code)=>request('POST','products',farmer,{...product,trade:{...trade,mandi}},code)
    for(const bad of [true,[],{}, {...mandi,market:' '},{...mandi,modal:1000},{...mandi,state:'*'}])
      await create(bad,422)
    const row=(await create(mandi,201)).data
    const url='products/'+row._id
    assert.deepEqual((await request('GET',url,null)).data.trade.mandi,mandi)
    await request('PATCH',url,buyer,{trade:{...trade,mandi:null}},403)
    await request('PATCH',url,farmer,{quantityKg:200})
    assert.deepEqual((await request('GET',url,null)).data.trade.mandi,mandi)
    await request('PATCH',url,farmer,{trade:{...trade,mandi:null}})
    const updated=(await request('GET',url,null)).data
    assert.equal(updated.trade.mandi,null)
    assert.equal(updated.pricePerKg,20)
  })

  await t.test('13B sample policy, stock, price and service area',async()=>{
    const center={lat:23,lng:85}
    const listing={...product,quantityKg:20,delivery:{minimumKg:15,rangeKm:30,stepKg:5},farmArea:center}
    const create=async(mode,maxKg,status=201)=>(await request('POST','products',farmer,{...listing,samples:{mode,maxKg}},status)).data?._id
    await create('free',11,422)
    const free=await create('free',2), paid=await create('paid',3), off=await create('off',1)
    const buy=async(productId,quantityKg,expectedPricePerKg,status,extra={})=>(await request('POST','orders',buyer,{
      sample:true,deliveryAddress:'Sample destination',attemptId:randomUUID(),center,items:[{productId,quantityKg,expectedPricePerKg}],...extra
    },status)).data
    const quote=async()=>(await request('POST','orders/quote',buyer,{ids:[free],center,sample:true})).data[0]
    assert.equal((await quote()).samplePrice,0)
    await buy(free,3,0,409)
    await buy(free,1,0,409,{center:{lat:25,lng:85}})
    await buy(free,1,20,409)
    await buy(off,1,20,409)
    await buy(paid,1,0,409)
    await buy(free,1,20,409,{sample:false})
    assert.equal((await quote()).stock,20)
    assert.equal((await buy(free,2,0,201)).totalAmount,0)
    assert.equal((await quote()).stock,18)
    assert.equal((await buy(paid,3,20,201)).totalAmount,60)
  })

  await t.test('13C road routes, trips, pickup and buyer collection',async t=>{
    const saved=process.env.KM_OSRM_URL
    let distance=20001,duration=2400,calls=0
    const service=require('node:http').createServer((req,res)=>{
      calls++
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify({code:'Ok',routes:[{distance,duration}]}))
    })
    await new Promise(resolve=>service.listen(0,'127.0.0.1',resolve))
    t.after(()=>{
      service.close()
      if(saved===undefined) delete process.env.KM_OSRM_URL
      else process.env.KM_OSRM_URL=saved
    })
    delete process.env.KM_OSRM_URL
    const vehicle={kind:'loose',payloadKg:100,lengthCm:100,widthCm:100,heightCm:100,density:80,maxTrips:2}
    const delivery={vehicle,bands:[5,10,15,20,30,30],rangeKm:50,maxMinutes:40}
    const data={...product,quantityKg:500,pickupKg:7,delivery,farmArea:{lat:23,lng:85}}
    await request('POST','products',farmer,{...data,pickupKg:4},422)
    const crop=(await request('POST','products',farmer,data,201)).data
    const center={lat:23.01,lng:85.01}
    const nearby=async radiusKm=>(await request("POST","products/nearby",buyer,{center:{lat:23.6,lng:85},radiusKm})).data.some(p=>p._id===crop._id)
    assert.equal(await nearby(100),true)
    assert.equal(await nearby(50),false)
    const quote=async(pickup=false)=>(await request('POST','orders/quote',buyer,{
      ids:[crop._id],quantities:[100],center,pickup})).data[0]
    const order=async(quantityKg,status,pickup=false,attemptId=randomUUID())=>(await request('POST','orders',buyer,{
      attemptId,deliveryAddress:'Test destination',pickup,center,distanceKm:1,
      items:[{productId:crop._id,quantityKg,expectedPricePerKg:20}]
    },status)).data
    assert.match((await quote()).issue,/unavailable/)
    await order(100,409)
    process.env.KM_OSRM_URL='http://127.0.0.1:'+service.address().port
    const q=await quote()
    assert.equal(q.minimumKg,15)
    assert.equal(q.trips,2)
    assert.equal(q.capacityKg,80)
    assert.equal(q.maximumKg,160)
    const excessive=(await request('POST','orders/quote',buyer,{ids:[crop._id],quantities:[161],center})).data[0]
    assert.equal(excessive.suggestedKg,160)
    assert.match(excessive.issue,/Vehicle limit/)
    assert.equal((await quote(true)).maximumKg,500)
    await order(14,409)
    await order(161,409)
    duration=2401
    await order(15,409)
    duration=2400
    distance=50001
    await order(30,409)
    distance=20001
    assert.equal((await quote()).stock,500)
    assert.equal((await order(100,201)).items[0].trips,2)
    const before=calls
    assert.equal((await quote(true)).minimumKg,7)
    await order(6,409,true)
    const key=randomUUID()
    const placed=await order(7,201,true,key)
    assert.equal(placed.pickup,true)
    assert.equal(placed.items[0].pickupLocation,product.location)
    assert.equal(calls,before)
    await order(7,409,false,key)
    const change=(token,status,expected=200)=>request('PATCH','orders/'+placed._id+'/status',token,{status},expected)
    await change(buyer,'delivered',409)
    await change(farmer,'accepted')
    await change(farmer,'packed')
    await change(farmer,'shipped',409)
    await change(farmer,'delivered',409)
    await change(buyer,'delivered')
    await change(buyer,'delivered',409)
  })

  await t.test('13C partner identity, review, scoped offers and dispatch',async t=>{
    const agent=await register('review64','buyer')
    const Users=mongoose.model('User')
    await Users.updateOne({email:'review64@example.test'},{role:'admin'})
    const phone='9000000000'
    const registerDriver=async name=>(await request('POST','auth/register',null,{
      name,email:name+'@example.test',password:randomUUID(),role:'partner',address:'Ranchi',phone,
      partner:{status:'approved'}
    },201)).token
    const token=await registerDriver('driver64')
    const other=await registerDriver('second64')
    const path='auth/partner/'
    const get=(url,role=token,status=200)=>request('GET',path+url,role,undefined,status)
    const post=(url,role,body,status)=>request('POST',path+url,role,body,status)
    const patch=(url,role,body,status)=>request('PATCH',path+url,role,body,status)
    assert.equal((await get('me')).status,'new')
    await get('queue',token,403)
    await get('jobs',token,403)
    await request('GET','orders/mine',token,undefined,403)
    await request('POST','products',token,product,403)
    const vehicle={plate:'JH01AA1000',vehicle:'Truck',payloadKg:200}
    await post('apply',token,{...vehicle,contact:randomUUID()},403)
    const env={KM_SMS_PROVIDER:'twilio',TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_VERIFY_SERVICE_SID:'VA'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'fixture'}
    for(const [key,value] of Object.entries(env)){
      const prev=process.env[key]
      t.after(()=>{if(prev===undefined)delete process.env[key];else process.env[key]=prev})
      process.env[key]=value
    }
    const original=global.fetch
    t.after(()=>{global.fetch=original})
    global.fetch=async (url,opts)=>String(url).startsWith('https://verify.twilio.com/')?
      Response.json({to:'+91'+phone,sid:'VE'+'b'.repeat(32),status:opts.body.has('Code')?'approved':'pending'}):original(url,opts)
    const {challenge}=await post('mobile/send',token,{phone,consent:true},201)
    const check={challenge,code:'123456'}
    await post('mobile/check',other,check,422)
    const {contact}=await post('mobile/check',token,check,200)
    await post('apply',other,{...vehicle,contact},403)
    await post('apply',token,{...vehicle,contact},201)
    const pending=(await get('queue',agent)).data[0]
    assert.equal(pending.plate,vehicle.plate)
    const review='queue/'+pending.id
    const approve={decision:'approved',checked:true}
    await patch(review,farmer,approve,403)
    await patch(review,agent,{decision:'approved'},422)
    await patch(review,agent,approve,200)
    await patch(review,agent,approve,409)
    const {code}=await get('me')
    assert.match(code,/^[a-f0-9]{20}$/)
    const crop=(await request('POST','products',farmer,{...product,quantityKg:50},201)).data
    const address='Private test destination'
    const checkout={deliveryAddress:address,attemptId:randomUUID(),
      items:[{productId:crop._id,quantityKg:20,expectedPricePerKg:20}]}
    const order=(await request('POST','orders',buyer,checkout,201)).data
    const change=(status,expected=200)=>request('PATCH','orders/'+order._id+'/status',farmer,{status},expected)
    const offer='offer/'+order._id
    await post(offer,farmer,{code},409)
    await change('accepted')
    await change('packed')
    await post(offer,buyer,{code},403)
    await post(offer,farmer,{code},201)
    await post(offer,farmer,{code},409)
    await change('shipped',409)
    const first=(await get('jobs')).data[0]
    await patch('jobs/'+first.id,token,{action:'decline'},200)
    await post(offer,farmer,{code},201)
    await patch('jobs/'+first.id,token,{action:'accept'},409)
    assert.equal((await request('POST','orders',buyer,checkout,201)).data.assignment,undefined)
    const job=(await get('jobs')).data[0]
    assert.equal(job.destination,undefined)
    assert.equal(job.items[0].origin,product.location)
    await patch('jobs/'+job.id,other,{action:'accept'},403)
    await patch('jobs/'+job.id,token,{action:'accept'},200)
    await patch('jobs/'+job.id,token,{action:'accept'},409)
    assert.equal((await get('jobs')).data[0].destination,address)
    const shipped=(await change('shipped')).data
    assert.equal(shipped.shipment.partner,'driver64')
    assert.equal(shipped.assignment,undefined)
    await patch('jobs/'+job.id,farmer,{action:'withdraw'},409)
    await request('PATCH','orders/'+order._id+'/status',token,{status:'delivered'},403)
    await change('delivered')
    assert.deepEqual((await get('jobs')).data,[])
  })

  // Give the profile scenarios their own Express instance and limiter window.
  // The suite makes more than 100 auth requests from a single loopback client.
  delete require.cache[require.resolve('../src/app')]
  app = require('../src/app')
  root = await listen(t)

  await t.test('12 saved addresses are private, opt-in, bounded and revision checked',async t=>{
    const initial=app.locals.profileEdits
    t.after(()=>{app.locals.profileEdits=initial})
    const url='auth/addresses'
    const entry={label:'Home',fullName:'Test Buyer',mobile:'9000000000',address:'House 10',city:'Ranchi',pinCode:'834001'}
    const send=(method,id,token,revision,entry,status)=>request(method,url+(id?'/'+id:''),token,{revision,entry},status)
    const add=(entry,status)=>send('POST',null,buyer,0,entry,status)
    app.locals.profileEdits=false
    if(process.env.KM_PROFILE_EDITS!=='1') await add(entry,403)
    app.locals.profileEdits=true
    await request('GET',url,farmer,undefined,403)
    await request('GET',url,null,undefined,401)
    for(const bad of [{mobile:'bad'},{pinCode:'001'},{city:' '},{_id:buyer},{role:'admin'}])
      await add({...entry,...bad},422)
    const saved=await add(entry,201)
    assert.equal(saved.revision,1)
    const id=saved.data[0]._id
    assert.equal((await request('GET',url,buyer)).data[0].city,'Ranchi')
    assert.equal((await request('GET','auth/me',buyer)).user.addresses,undefined)
    const other=await register('otherAddress','buyer')
    assert.deepEqual((await request('GET',url,other)).data,[])
    await send('DELETE',id,other,0,null,404)
    await send('PUT',id,other,0,entry,404)
    await send('POST',null,buyer,1,{...entry,label:'home'},422)
    const changed=await send('PUT',id,buyer,1,{...entry,city:'Giridih'},200)
    assert.equal(changed.data[0].city,'Giridih')
    await send('DELETE',id,buyer,1,null,409)
    assert.deepEqual((await send('DELETE',id,buyer,2,null,200)).data,[])
    await send('PUT',id,buyer,2,entry,409)
  })

  await t.test('12 business profile is private, optional and independent of buyer permissions', async t => {
    const initial = app.locals.profileEdits
    t.after(() => { app.locals.profileEdits = initial })
    const path = 'auth/business'
    const get = token => request('GET', path, token)
    const account = { name:'Shop Owner', email:'shop66@example.test', password:randomUUID(), role:'buyer' }
    const business = { category:'shop', name:'  किसान स्टोर  ' }
    const registerWith = (role, business, status) =>
      request('POST','auth/register',null,{ ...account, role, business },status)
    await registerWith('farmer',business,422)
    await registerWith('partner',business,422)
    await registerWith('buyer',{...business, category:'admin'},422)
    const { user,token } = await registerWith('buyer',business,201)
    assert.equal(user.role,'buyer')
    assert.equal(user.business,undefined)
    assert.equal((await get(token)).business.name,business.name.trim())
    assert.deepEqual(await get(buyer),{business:null,revision:0})
    await request('GET',path,null,undefined,401)
    await request('GET',path,farmer,undefined,403)
    const put = (business,revision,status=200) => request('PUT',path,token,{business,revision},status)
    app.locals.profileEdits = false
    if (process.env.KM_PROFILE_EDITS !== '1') await put(null,0,403)
    app.locals.profileEdits = true
    await request('PUT',path,farmer,{business,revision:0},403)
    await request('PATCH','auth/me',token,{business},422)
    for (const bad of [{name:' '},{name:[]},{name:'x'.repeat(101)},{category:'other'},{role:'admin'}])
      await put({...business,...bad},0,422)
    await request('PUT',path,token,{business,revision:0,userId:user.id},422)
    let revision = 0
    for (const category of ['wholesaler','shop','restaurant','supermarket','processor','institution']) {
      const result = await put({...business,category},revision)
      assert.equal(result.business.category,category)
      assert.equal(result.revision,++revision)
    }
    await put(null,0,409)
    assert.equal((await get(token)).business.category,'institution')
    assert.equal((await request('GET','auth/me',token)).user.business,undefined)
    assert.equal((await get(buyer)).business,null)
    assert.equal((await put(null,revision)).business,null)
    await put(business,revision,409)
    assert.equal((await get(token)).business,null)
  })

  await t.test('13B private wholesale agreement, expiry, stock contention and agreed checkout',async t=>{
    const original=app.locals.paymentSimulator
    app.locals.paymentSimulator=true
    t.after(()=>{app.locals.paymentSimulator=original})
    const trade={unitKg:1,retail:20,wholesale:18,minimum:5,maximum:450,threshold:100,variety:'Local',grade:'A'}
    const id=(await request('POST','products',farmer,{...product,quantityKg:120,trade},201)).data._id
    const other=await register('negotiator','buyer')
    const stranger=await register('unrelated','farmer')
    const stock=async()=> (await request('GET','products/'+id)).data.quantityKg
    const path='orders/offers'
    const bid={product:id,kg:100,price:16}
    const open=async token=>(await request('POST',path,token,bid,201)).data
    const post=async(o,token,action,body={},status=200)=>(await request('POST',path+'/'+o.id,token,
      {revision:o.revision,action,...body},status)).data
    const start=async(o,token,status=200)=>(await request('POST',path+'/'+o.id+'/start',token,{},status)).data
    const Offer=mongoose.model('WholesaleOffer')
    const past=new Date(0)
    await request('POST',path,buyer,{...bid,kg:95},409)
    const a=await open(buyer)
    await request('GET',path+'/'+a.id,other,undefined,404)
    await post(a,stranger,'accept',{hours:4},404)
    await post(a,buyer,'accept',{},409)
    await post(a,farmer,'accept',{hours:25},422)
    await post(a,farmer,'message',{text:'call 123 456 7890'},422)
    const chat=await post(a,farmer,'message',{text:'Fresh harvest tomorrow.'})
    assert.equal(chat.events.at(-1).text,'Fresh harvest tomorrow.')
    await post(a,farmer,'accept',{hours:2},409)
    const counter=await post(chat,farmer,'counter',{kg:110,price:17.25,hours:4})
    const agreed=await post(counter,buyer,'accept')
    assert.equal(agreed.expires,counter.expires)
    assert.equal(agreed.kg,110)
    const second=await post(await open(other),farmer,'accept',{hours:24})
    const stale=await post(await open(other),farmer,'accept',{hours:1})
    await Offer.updateOne({_id:stale.id},{$set:{expires:past}})
    await start(stale,other,409)
    assert.equal(await stock(),120)
    const competitors=[[agreed,buyer],[second,other]]
    const results=await Promise.all(competitors.map(([o,token])=>fetch(root+'/api/v1/'+path+'/'+o.id+'/start',
      {method:'POST',headers:{Authorization:'Bearer '+token}})))
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
    const [winner,owner]=competitors[results.findIndex(r=>r.ok)]
    const hold=await start(winner,owner)
    assert.equal(hold.holdUntil,(await start(winner,owner)).holdUntil)
    assert.equal(await stock(),120-winner.kg)
    await request('PATCH','products/'+id,farmer,{quantityKg:200},409)
    await request('DELETE','products/'+id,farmer,undefined,409)
    const normal={attemptId:randomUUID(),paymentMethod:'simulator',scenario:'approve',
      deliveryAddress:'Test destination Ranchi',items:[{productId:id,quantityKg:100,expectedPricePerKg:18}]}
    await request('POST','orders',other,normal,409)
    await Offer.updateOne({_id:winner.id},{$set:{holdUntil:past}})
    assert.equal(await stock(),120)
    assert.equal(await stock(),120)
    await start(winner,owner,409)
    const final=await post(await open(buyer),farmer,'accept',{hours:1})
    await start(final,buyer)
    await Offer.updateOne({_id:final.id},{$set:{expires:past}})
    const quote={ids:[id],quantities:[100],offerId:final.id}
    await request('POST','orders/quote',other,quote,409)
    await request('POST','orders/quote',buyer,{...quote,quantities:[105]},409)
    const line=(await request('POST','orders/quote',buyer,quote)).data[0]
    assert.equal(line.trade.price,16)
    assert.equal(line.stock,120)
    const item={productId:id,offerId:final.id,quantityKg:100,expectedPricePerKg:16}
    const checkout={...normal,attemptId:randomUUID(),items:[item]}
    await request('POST','orders',buyer,{...checkout,attemptId:randomUUID(),items:[{...item,expectedPricePerKg:1}]},409)
    const gateway=require('../src/modules/orders/razorpayTest')
    t.mock.method(gateway,'enabled',()=>true)
    t.mock.method(gateway,'api',async(path,body)=>{
      if(path==='orders') return {...body,id:'order_offer'}
      if(path==='orders/order_offer/payments') return {items:[{id:'pay_offer',order_id:'order_offer',
        currency:'INR',amount:160000,amount_refunded:0,captured:true,status:'captured'}]}
      throw Error('Unexpected provider call')
    })
    const paid={...checkout,paymentMethod:'razorpay-test',scenario:undefined}
    assert.equal((await request('POST','orders',buyer,paid,202)).checkout.amount,160000)
    await request('POST','orders',buyer,{...paid,attemptId:randomUUID()},409)
    const order=(await request('POST','orders',buyer,paid,201)).data
    assert.equal(order.totalAmount,1600)
    assert.equal(order.items[0].pricePerKg,16)
    assert.equal((await request('POST','orders',buyer,paid,201)).data._id,order._id)
    assert.equal(await stock(),20)
    await start(final,buyer,409)
  })
})
