const { join } = require('node:path')
const { databaseTarget } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')
const { prepareDevelopmentIndexes, checkConnection, missingIndexes, prepareIndexes } = require('../src/config/databaseChecks')

async function main() {
  if (process.env.NODE_ENV !== 'production' && !['staging', 'production'].includes(process.env.KM_ENV)) {
    require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  }
  const { client, stage, database, deployed } = databaseTarget()
  const args = process.argv.slice(2)
  const prepare = args[0] === '--prepare'
  const existingDev = stage === 'development' && database === 'kisanmitra'
  if (args.length && !(prepare && (deployed || existingDev) && args.length === 2 && args[1] === database)) {
    console.error('Index preparation requires the exact configured deployment name or the development name kisanmitra.')
    process.exitCode = 1
    return
  }
  console.log('Environment:', stage, '| Database:', database, '|', prepare ? 'Prepare indexes' : 'Read only')
  try {
    await client.connect()
    if (deployed) {
      await require('../src/config/databasePermissions').enforceDeploymentGrants(client, prepare)
      console.log('PASS | Verified deployment grants for', prepare ? 'migration' : 'runtime')
    }
    await checkConnection(client)
    console.log('PASS | Connection, read access and snapshot transaction')
    if (prepare && existingDev) await prepareDevelopmentIndexes(client.db())
    else if (prepare) await prepareIndexes(client.db())
    const missing = await missingIndexes(client.db())
    for (const { name, spec } of missing) {
      console.log('MISSING |', name, spec ? JSON.stringify(spec) : 'collection')
    }
    if (missing.length) {
      console.log(deployed ? 'STOP | Missing collections or indexes.' : 'REVIEW | Missing collections or indexes. Development can continue.')
      process.exitCode = 2
    } else console.log('PASS | Required collections and indexes')
    console.log('Not tested: application writes, backups, restore or network access from other hosts.')
  } finally {
    await client.close()
  }
}

main().catch(error => {
  const message = [85, 86].includes(error.code) ? 'Index definition conflict. No index was dropped.'
    : error.code === 11000 ? 'Duplicate keys prevent a unique index.' : diagnosis(error)
  console.error('Database check failed:', message)
  process.exitCode = 1
})
