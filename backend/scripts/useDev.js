const fs = require('node:fs/promises')
const { join } = require('node:path')
const { randomUUID } = require('node:crypto')
const { parse } = require('dotenv')
const { databaseTarget, TargetError } = require('../src/config/databaseTarget')
const { checkConnection, missingIndexes } = require('../src/config/databaseChecks')
const { audit } = require('../src/config/databasePermissions')
const diagnosis = require('../src/config/databaseError')
const { candidateClient, devUser } = require('./permissions')

function replaceCredentials(text, password) {
  const before = parse(text)
  const uri = before.MONGO_URI
  const lines = [...text.matchAll(/^[ \t]*(?:export[ \t]+)?MONGO_URI[ \t]*[=:][^\r\n]*/gm)]
  if (lines.length !== 1 || !uri || !lines[0][0].includes(uri) || !/^mongodb\+srv:\/\/[^/?#]+@/.test(uri)) {
    throw new TargetError('Expected one single-line Atlas MONGO_URI.')
  }
  const encoded = encodeURIComponent(password).replace(/'/g, '%27')
  const next = uri.replace(/^mongodb\+srv:\/\/[^/?#]+@/, () => 'mongodb+srv://' + devUser + ':' + encoded + '@')
  const start = lines[0].index + lines[0][0].indexOf(uri)
  const updated = text.slice(0, start) + next + text.slice(start + uri.length)
  if (JSON.stringify(parse(updated)) !== JSON.stringify({ ...before, MONGO_URI: next })) {
    throw new TargetError('Cannot safely update .env.')
  }
  return updated
}

async function save(file, original, updated) {
  const tmp = file + '.' + randomUUID()
  const handle = await fs.open(tmp, 'wx', 0o600)
  try {
    try {
      await handle.writeFile(updated)
      await handle.sync()
    } finally { await handle.close() }
    if (await fs.readFile(file, 'utf8') !== original) throw new TargetError('.env changed. Retry.')
    await fs.rename(tmp, file)
  } finally { await fs.rm(tmp, { force: true }) }
}

async function run(file) {
  if (process.argv.length !== 2 || process.env.MONGO_URI !== undefined) {
    throw new TargetError('Run without arguments or a shell MONGO_URI override.')
  }
  if (!(await fs.lstat(file)).isFile()) throw new TargetError('Expected a regular backend/.env file.')
  const original = await fs.readFile(file, 'utf8')
  const env = parse(original)
  const target = databaseTarget({ ...env, ...process.env }, true)
  databaseTarget(env, true)
  const opts = target.client.options
  if (!opts.tls || opts.tlsInsecure || opts.rejectUnauthorized === false || opts.checkServerIdentity ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new TargetError('Verified TLS required.')
  if (opts.credentials?.username === devUser) {
    console.log('Already configured. No changes. Run npm run db:permissions.')
    return
  }
  console.log('Will replace only backend/.env MONGO_URI credentials after checks. Ctrl+C to cancel.')
  const candidate = await candidateClient(target)
  const updated = replaceCredentials(original, candidate.options.credentials.password)
  const { client } = databaseTarget(parse(updated), true)
  if (client.options.srvHost !== opts.srvHost || client.options.dbName !== 'kisanmitra' ||
      client.options.credentials?.username !== devUser) throw new TargetError('Unexpected connection target.')
  try {
    await client.connect()
    const grants = await audit(client, devUser)
    if (!grants.known || grants.missing.length || grants.review.length) throw new TargetError('Identity or grants mismatch.')
    await checkConnection(client)
    if ((await missingIndexes(client.db())).length) throw new TargetError('Missing collections or indexes.')
  } finally { await client.close() }
  await save(file, original, updated)
  console.log('PASS | Restricted development credentials verified and saved. Restart the network server.')
}

module.exports = { replaceCredentials, save }

if (require.main === module) run(join(__dirname, '../.env')).catch(error => {
  console.error('Switch failed:', diagnosis(error))
  process.exitCode = 1
})
