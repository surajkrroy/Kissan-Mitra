// Native driver only. Never initialize Mongoose models during a readiness check.
// Explicit allowlist for the existing development database. These definitions
// are shared with the deployment audit to avoid diverging key orders.
const listingIndexes = [
  { key: { status: 1, createdAt: -1, _id: -1 } },
  { key: { farmer: 1, createdAt: -1, _id: -1 } },
]
const historyIndexes = [
  { key: { buyer: 1, createdAt: -1 } },
  { key: { 'items.farmer': 1, createdAt: -1 } },
]

const indexes = {
  users: [
    { key: { email: 1 }, unique: true },
    { key: { role: 1, isActive: 1 } },
  ],
  products: [
    ...listingIndexes,
    { key: { name: 'text', category: 'text', location: 'text' } },
  ],
  orders: [
    ...historyIndexes,
    { key: { status: 1 } },
  ],
  testreceipts: [], // Existing checkout receipt collection, including COD.
}

function matches(actual, expected) {
  if (actual.hidden || actual.partialFilterExpression || actual.sparse || actual.expireAfterSeconds !== undefined) return false
  if (!!actual.unique !== !!expected.unique) return false
  if (expected.key.name === 'text') {
    return actual.key._fts === 'text' && Object.keys(actual.key).length === 2 &&
      Object.keys(expected.key).every(field => actual.weights?.[field] > 0)
  }
  return JSON.stringify(actual.key) === JSON.stringify(expected.key)
}

async function missingIndexes(db) {
  const missing = []
  for (const [name, specs] of Object.entries(indexes)) {
    let actual
    try {
      actual = await db.collection(name).listIndexes().toArray()
    } catch (error) {
      if (error.code !== 26) throw error
      missing.push({ name })
      actual = []
    }
    for (const spec of specs) {
      if (!actual.some(row => matches(row, spec))) missing.push({ name, spec })
    }
  }
  return missing
}

async function prepareDevelopmentIndexes(db) {
  if (db.databaseName !== 'kisanmitra') throw Error('Unexpected development database')
  const missing = await missingIndexes(db)
  const allowed = { products: listingIndexes, orders: historyIndexes }
  if (missing.some(({ name, spec }) => !allowed[name]?.includes(spec))) {
    console.log('SKIP | Unexpected schema differences. Review the audit before making changes.')
    return
  }
  for (const { name, spec } of missing) {
    const index = await db.collection(name).createIndex(spec.key)
    console.log('READY |', name, index)
  }
  if (!missing.length) console.log('No indexes to add.')
}

async function prepareIndexes(db) {
  for (const { name, spec } of await missingIndexes(db)) {
    if (spec) await db.collection(name).createIndex(spec.key, spec.unique ? { unique: true } : {})
    else await db.createCollection(name)
  }
}

async function checkConnection(client) {
  const db = client.db()
  await db.command({ ping: 1 })
  const hello = await db.admin().command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid') throw Object.assign(Error(), { code: 20 })
  // Read only, even if the database is empty. No record contents leave the check.
  await client.withSession(session => session.withTransaction(async () => {
    for (const name of Object.keys(indexes)) {
      await db.collection(name).findOne({}, { projection: { _id: 1 }, session, maxTimeMS: 5000 })
    }
  }, { readConcern: { level: 'snapshot' }, timeoutMS: 15000 }))
}

module.exports = { prepareDevelopmentIndexes, checkConnection, missingIndexes, prepareIndexes }
