// Owner terminal only. Never load the development URI into Mongoose.
const mongoose = require('mongoose')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { stagingHost, stagingClient } = require('./staging')
const { audit, required } = require('../src/config/databasePermissions')
const { TargetError, names } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')

const user = 'km_app_staging'
function options(args, env) {
  if (env.NODE_ENV === 'production' || (env.KM_ENV && env.KM_ENV !== 'development') ||
      args[0] !== names.staging || args.length > 2 || (args.length === 2 && args[1] !== '--check')) {
    throw new TargetError('Use npm run admin:staging or npm run admin:staging -- --check from a development terminal.')
  }
  return { checkOnly: args.length === 2 }
}

// A readiness check supports the exact baseline on either side of the
// users.update change. Server startup still requires its configured baseline.
async function inspectGrants(client) {
  if (client.db().databaseName !== names.staging) throw new TargetError('Unexpected database.')
  const baseline = { ...required, users: ['find', 'insert', 'listIndexes', 'update'] }
  const result = await audit(client, user, baseline)
  if (!result.known || result.review.length || result.missing.some(key => key !== 'users.update')) {
    throw new TargetError('Check the staging runtime identity and collection permissions. No account created.')
  }
  return result.missing.length === 0
}

async function main() {
  const { checkOnly } = options(process.argv.slice(2), process.env)
  const env = require('dotenv').parse(readFileSync(join(__dirname, '../.env')))
  const host = stagingHost(env, [names.staging])
  console.log('Staging only | kisanmitra_staging |', checkOnly ? 'Read only' : 'Check and optionally create the first admin')
  const client = await stagingClient(host, user)
  try {
    await client.connect()
    const granted = await inspectGrants(client)
    mongoose.set('autoIndex', false)
    mongoose.set('autoCreate', false)
    mongoose.connection.setClient(client)
    const { listingImpact } = require('../src/modules/users/verification')
    const impact = await listingImpact(client.db())
    console.log('Users update grant:', granted ? 'present' : 'missing for farmer verification')
    console.log('Active listings:', impact.total, '| Eligible:', impact.eligible, '| Would hide:', impact.total - impact.eligible)
    const { setupAdmin } = require('./admin')
    await setupAdmin(checkOnly)
  } finally {
    await client.close()
  }
}

module.exports = { options, inspectGrants }
if (require.main === module) main().catch(err => {
  if (err.name === 'AbortError') return
  console.error('Staging admin stopped:', err.code === 'ENOENT' ? 'Missing backend/.env.' : diagnosis(err))
  process.exitCode = 1
})
