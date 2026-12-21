const { join } = require('node:path')
const { createInterface } = require('node:readline/promises')
const { Writable } = require('node:stream')
const { mongo } = require('mongoose')
const { checkConnection, missingIndexes } = require('../src/config/databaseChecks')
const { databaseTarget, TargetError } = require('../src/config/databaseTarget')
const diagnosis = require('../src/config/databaseError')
const { audit } = require('../src/config/databasePermissions')

const devUser = 'km_app_dev'

async function promptPassword(label = 'New Atlas development user') {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new TargetError('Use an interactive terminal.')
  const output = new Writable({ write(chunk, encoding, done) { done() } })
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
  const cancel = new AbortController()
  rl.once('SIGINT', () => cancel.abort())
  rl.once('close', () => cancel.abort())
  try {
    process.stdout.write(label + ' password (hidden): ')
    return await rl.question('', { signal: cancel.signal })
  } catch {
    throw new TargetError('Verification cancelled.')
  } finally {
    rl.close()
    process.stdout.write('\n')
  }
}

async function candidateClient(target, prompt = promptPassword) {
  const { srvHost } = target.client.options
  if (target.stage !== 'development' || target.database !== 'kisanmitra' ||
      !srvHost || !/^[a-z0-9.-]+\.mongodb\.net$/i.test(srvHost)) {
    throw new TargetError('Expected a development Atlas SRV URI for kisanmitra.')
  }
  const password = await prompt()
  if (!password) throw new TargetError('Password required. No connection attempted.')
  // Reuse only the validated host. Never inherit credentials or authentication options.
  return new mongo.MongoClient('mongodb+srv://' + srvHost + '/kisanmitra', {
    auth: { username: devUser, password }, authSource: 'admin', tls: true, serverSelectionTimeoutMS: 10000,
  })
}

async function main() {
  require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  const verify = process.argv[2] === '--verify-dev'
  if (process.argv.length > (verify ? 3 : 2)) throw new TargetError('Unexpected arguments.')
  const target = databaseTarget(process.env, verify)
  const { stage, client: configured } = target
  console.log('Environment:', stage, '| Read-only runtime permission audit')
  const options = configured.options
  const tls = options.tls === true && options.rejectUnauthorized !== false &&
    !options.tlsInsecure && !options.checkServerIdentity && process.env.NODE_TLS_REJECT_UNAUTHORIZED !== '0'
  if (!tls) {
    console.log('REVIEW | Verified TLS is not configured. Audit stopped before connecting.')
    process.exitCode = 2
    return
  }
  const client = verify ? await candidateClient(target) : configured
  try {
    await client.connect()
    console.log('PASS | Connected with TLS verification enabled')
    const result = await audit(client, verify ? devUser : undefined)
    if (result.known && !result.missing.length) console.log('PASS | Required runtime grants present')
    for (const action of result.missing) console.log('MISSING |', action)
    for (const issue of result.review) console.log('REVIEW |', issue)
    if (!result.known || result.missing.length || result.review.length) process.exitCode = 2
    else console.log('PASS | Grants match the application baseline')
    if (verify && result.known && !result.missing.length) {
      console.log('PASS | New development identity verified')
      await checkConnection(client)
      console.log('PASS | Snapshot reads on all four collections')
      if ((await missingIndexes(client.db())).length) {
        console.log('REVIEW | Missing collections or indexes')
        process.exitCode = 2
      } else console.log('PASS | Required collections and indexes')
    }
    console.log('Scope: current database connection only. No writes or permission changes.')
    console.log('Not checked: Atlas project roles, IP access list, cluster restrictions or actual writes.')
  } finally { await client.close() }
}

module.exports = { candidateClient, devUser, promptPassword }

if (require.main === module) main().catch(error => {
  console.error('Permission audit unavailable:', diagnosis(error))
  process.exitCode = 1
})
