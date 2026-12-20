const { join } = require('node:path')
const { databaseTarget } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')
const { audit } = require('../src/config/databasePermissions')

async function main() {
  require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  const { client, stage } = databaseTarget()
  console.log('Environment:', stage, '| Read-only runtime permission audit')
  const options = client.options
  const tls = options.tls === true && options.rejectUnauthorized !== false &&
    !options.tlsInsecure && !options.checkServerIdentity && process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0'
  if (!tls) {
    console.log('REVIEW | Verified TLS is not configured. Audit stopped before connecting.')
    process.exitCode = 2
    return
  }
  try {
    await client.connect()
    console.log('PASS | Connected with TLS verification enabled')
    const result = await audit(client)
    if (result.known && !result.missing.length) console.log('PASS | Required runtime grants present')
    for (const action of result.missing) console.log('MISSING |', action)
    for (const issue of result.review) console.log('REVIEW |', issue)
    if (!result.known || result.missing.length || result.review.length) process.exitCode = 2
    else console.log('PASS | Grants match the application baseline')
    console.log('Scope: current database connection only. No writes or permission changes.')
    console.log('Not checked: Atlas project roles, IP access list, cluster restrictions or actual writes.')
  } finally { await client.close() }
}

main().catch(error => {
  console.error('Permission audit unavailable:', diagnosis(error))
  process.exitCode = 1
})
