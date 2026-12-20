const { join } = require('node:path')
const { databaseTarget } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')
const { checkConnection, missingIndexes, prepareIndexes } = require('../src/config/databaseChecks')

async function main() {
  require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  const { client, stage, database, deployed } = databaseTarget()
  const args = process.argv.slice(2)
  const prepare = args[0] === '--prepare'
  if (args.length && !(prepare && deployed && args.length === 2 && args[1] === database)) {
    console.error('Index preparation requires a deployment environment and its exact database name.')
    process.exitCode = 1
    return
  }
  console.log('Environment:', stage, '| Database:', database, '|', prepare ? 'Prepare indexes' : 'Read only')
  try {
    await client.connect()
    await checkConnection(client)
    console.log('PASS | Connection, read access and snapshot transaction')
    if (prepare) await prepareIndexes(client.db())
    const missing = await missingIndexes(client.db())
    for (const { name, spec } of missing) {
      console.log('MISSING |', name, spec ? JSON.stringify(spec) : 'collection')
    }
    if (missing.length) {
      console.log('REVIEW | Missing collections or indexes. Development can continue.')
      process.exitCode = 2
    } else console.log('PASS | Required collections and indexes')
    console.log('Not tested: write permissions, backups, restore or network access from other hosts.')
  } finally {
    await client.close()
  }
}

main().catch(error => {
  console.error('Database check failed:', error.code === 11000 ? 'Duplicate keys prevent a unique index.' : diagnosis(error))
  process.exitCode = 1
})
