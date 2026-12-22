const { test } = require('node:test')
const assert = require('node:assert/strict')
const { assess, audit } = require('../src/config/databasePermissions')

const database = 'kisanmitra'
const auth = grants => ({
  authenticatedUsers: [{ user: 'private-name', db: 'admin' }],
  authenticatedUserPrivileges: grants,
})
const grant = (collection, actions, db = database) => ({ resource: { db, collection }, actions })
const baseline = ['products', 'orders', 'users', 'testreceipts'].map(name =>
  grant(name, ['find', 'insert', 'listIndexes', ...(name === 'users' ? [] : ['update']),
    ...(name === 'products' ? ['remove'] : [])]))

test('permission audit requests only current connection metadata and redacts identifiers', async () => {
  const calls = []
  const client = { db: name => ({ databaseName: database, command: async command => {
    calls.push([name, command])
    return { authInfo: auth(baseline) }
  } }) }
  const result = await audit(client)
  assert.deepEqual(calls, [['admin', { connectionStatus: 1, showPrivileges: true }]])
  assert.deepEqual(result, { known: true, missing: [], review: [] })
  assert.doesNotMatch(JSON.stringify(result), /private-name/)
})

test('read-only, wrong database and cluster grants cannot satisfy application writes', () => {
  const result = assess(auth([grant('', ['find', 'listIndexes']), grant('', ['insert'], 'private-db'),
    { resource: { cluster: true }, actions: ['update', 'createUser'] }]), database)
  assert.ok(result.missing.includes('orders.insert'))
  assert.ok(result.missing.includes('orders.update'))
  assert.ok(!result.missing.includes('users.find'))
  assert.match(result.review.join(' '), /Cluster-level.*administration|administration.*Cluster-level/)
  assert.doesNotMatch(JSON.stringify(result), /private-db/)
})

test('database and collection wildcards can cover required actions but require review', () => {
  const result = assess(auth([grant('', ['find', 'listIndexes', 'insert', 'update', 'remove', 'dropCollection'], '')]), database)
  assert.deepEqual(result.missing, [])
  for (const issue of ['outside', 'Delete allowed on orders', 'Destructive', 'Database-wide']) {
    assert.ok(result.review.some(item => item.includes(issue)))
  }
  const broad = assess(auth([{ resource: { anyResource: true }, actions: ['anyAction'] }]), database)
  assert.deepEqual(broad.missing, [])
  assert.ok(broad.review.length)
  const one = assess(auth([grant('products', ['find'], '')]), database)
  assert.ok(one.missing.includes('users.find'))
  assert.ok(!one.missing.includes('products.find'))
})

test('unavailable privilege metadata is inconclusive', () => {
  for (const value of [null, {}, auth(null), auth([{}]), { ...auth([]), authenticatedUsers: [] }]) {
    assert.equal(assess(value, database).known, false)
  }
})

test('time-series grants do not mask regular privileges or satisfy missing ones', () => {
  const buckets = { resource: { system_buckets: '' }, actions: ['find', 'insert', 'update'] }
  const result = assess(auth([buckets, ...baseline]), database)
  assert.equal(result.known, true)
  assert.deepEqual(result.missing, [])
  assert.match(result.review.join(' '), /bucket/)
  assert.ok(assess(auth([buckets]), database).missing.includes('orders.update'))
})

test('profile edits and farmer reviews each require updates on users', t => {
  const flag = process.env.KM_FARMER_VERIFICATION
  process.env.KM_FARMER_VERIFICATION = '0'
  const original = process.env.KM_PROFILE_EDITS
  t.after(() => {
    if (flag === undefined) delete process.env.KM_FARMER_VERIFICATION
    else process.env.KM_FARMER_VERIFICATION = flag
    if (original === undefined) delete process.env.KM_PROFILE_EDITS
    else process.env.KM_PROFILE_EDITS = original
  })
  process.env.KM_PROFILE_EDITS = '1'
  assert.deepEqual(assess(auth(baseline), database).missing, ['users.update'])
  const updates = [...baseline, grant('users', ['update'])]
  assert.deepEqual(assess(auth(updates), database).review, [])
  process.env.KM_PROFILE_EDITS = '0'
  assert.ok(assess(auth(updates), database).review.length)
  process.env.KM_FARMER_VERIFICATION = '1'
  assert.deepEqual(assess(auth(baseline), database).missing, ['users.update'])
  assert.deepEqual(assess(auth(updates), database).review, [])
})

test('review-only grant is scoped to staging', t => {
  const saved = { KM_ENV: process.env.KM_ENV, KM_PROFILE_EDITS: process.env.KM_PROFILE_EDITS,
    KM_FARMER_VERIFICATION: process.env.KM_FARMER_VERIFICATION }
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  process.env.KM_PROFILE_EDITS = '0'
  process.env.KM_FARMER_VERIFICATION = 'review'
  process.env.KM_ENV = 'staging'
  assert.deepEqual(assess(auth(baseline), database).missing, ['users.update'])
  process.env.KM_ENV = 'development'
  assert.deepEqual(assess(auth(baseline), database).missing, [])
})
