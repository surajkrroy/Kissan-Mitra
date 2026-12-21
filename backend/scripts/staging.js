const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { mongo } = require('mongoose')
const { databaseTarget, TargetError, names } = require('../src/config/databaseTarget')
const { checkConnection, missingIndexes, prepareIndexes } = require('../src/config/databaseChecks')
const { enforceDeploymentGrants } = require('../src/config/databasePermissions')
const diagnosis = require('../src/config/databaseError')
const { promptPassword } = require('./permissions')

const runtime = 'km_app_staging'
const migration = 'km_migrate_staging'

function stagingHost(env, args) {
  if (args.length !== 1 || args[0] !== names.staging) {
    throw new TargetError('Use npm run db:staging -- kisanmitra_staging')
  }
  const { database, client } = databaseTarget(env, true)
  const o = client.options
  if (database !== 'kisanmitra' || !o.srvHost || !/^[a-z0-9.-]+\.mongodb\.net$/i.test(o.srvHost) ||
      !o.tls || o.tlsInsecure || o.rejectUnauthorized === false || o.checkServerIdentity ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new TargetError('Expected the verified development Atlas SRV host in backend/.env.')
  }
  return o.srvHost
}

async function stagingClient(host, username, prompt = promptPassword) {
  const password = await prompt(username)
  if (!password) throw new TargetError('Password required. Setup stopped.')
  return new mongo.MongoClient('mongodb+srv://' + host + '/' + names.staging, {
    auth: { username, password }, authSource: 'admin', tls: true, serverSelectionTimeoutMS: 12000,
  })
}

async function setup(host) {
  console.log('Staging only | Verify both users, then add missing collections and indexes.')
  const app = await stagingClient(host, runtime)
  try {
    await app.connect()
    await enforceDeploymentGrants(app, false, runtime)
    await checkConnection(app)
    console.log('PASS | Staging runtime identity, permissions and snapshot reads')
    const schema = await stagingClient(host, migration)
    try {
      await schema.connect()
      await enforceDeploymentGrants(schema, true, migration)
      await checkConnection(schema)
      console.log('PASS | Staging migration identity and permissions')
      const missing = await missingIndexes(schema.db())
      const collections = missing.filter(row => !row.spec).length
      console.log('Missing collections:', collections, '| Missing indexes:', missing.length - collections)
      if (missing.length) await prepareIndexes(schema.db())
    } finally { await schema.close() }
    await checkConnection(app)
    if ((await missingIndexes(app.db())).length) throw new TargetError('Staging schema incomplete.')
    console.log('PASS | kisanmitra_staging verified with runtime access. No application records added.')
  } finally { await app.close() }
}

async function main() {
  if (process.env.NODE_ENV === 'production' || (process.env.KM_ENV && process.env.KM_ENV !== 'development')) {
    throw new TargetError('Run from a development terminal only.')
  }
  const env = require('dotenv').parse(readFileSync(join(__dirname, '../.env')))
  await setup(stagingHost(env, process.argv.slice(2)))
}

module.exports = { stagingHost, stagingClient }
if (require.main === module) main().catch(error => {
  const message = [85, 86, 11000].includes(error.code) ? 'Index conflict. Review staging before retrying.'
    : error.code === 'ENOENT' ? 'Missing backend/.env.' : diagnosis(error)
  console.error('Staging setup stopped:', message)
  process.exitCode = 1
})
