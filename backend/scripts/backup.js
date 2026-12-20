const { randomBytes, scryptSync, createCipheriv, createDecipheriv } = require('node:crypto')
const fs = require('node:fs/promises')
const { join, basename } = require('node:path')
const { homedir } = require('node:os')
const { createInterface } = require('node:readline/promises')
const { Writable } = require('node:stream')
const { databaseTarget } = require('../src/config/databaseTarget')
const { missingIndexes } = require('../src/config/databaseChecks')
const diagnosis = require('../src/config/databaseError')
const { collections, restoreDrill } = require('./restoreDrill')

const folder = join(process.env.LOCALAPPDATA || homedir(), 'KissanMitra', 'backups')
const header = Buffer.from('KMDEV01')
const maxBytes = 32 * 1024 * 1024
class BackupError extends Error {}

function derive(secret, salt) {
  return scryptSync(secret, salt, 32, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 })
}

function seal(snapshot, secret) {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', derive(secret, salt), iv)
  const data = cipher.update(JSON.stringify(snapshot))
  const end = cipher.final()
  return Buffer.concat([header, salt, iv, cipher.getAuthTag(), data, end])
}

function open(bytes, secret) {
  try {
    if (!bytes.subarray(0, 7).equals(header)) throw Error()
    const decipher = createDecipheriv('aes-256-gcm', derive(secret, bytes.subarray(7, 23)), bytes.subarray(23, 35))
    decipher.setAuthTag(bytes.subarray(35, 51))
    const snapshot = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(51)), decipher.final()]).toString())
    if (snapshot.database !== 'kisanmitra' || !collections.every(name => Array.isArray(snapshot.rows[name]))) throw Error()
    return snapshot
  } catch {
    throw new BackupError('Cannot open backup. Check the passphrase and file.')
  }
}

async function capture(client) {
  const db = client.db()
  if (db.databaseName !== 'kisanmitra') throw new BackupError('Expected the development database kisanmitra.')
  if ((await missingIndexes(db)).some(item => !item.spec)) throw new BackupError('Missing collection. Run npm run db:check.')
  return client.withSession(session => session.withTransaction(async () => {
    const rows = {}
    let size = 0
    for (const name of collections) {
      rows[name] = []
      for await (const raw of db.collection(name).find({}, { session, raw: true }).sort({ _id: 1 })) {
        size += raw.length
        if (size > maxBytes) throw new BackupError('Over 32 MiB. Use a managed snapshot or MongoDB Database Tools.')
        rows[name].push(raw.toString('base64'))
      }
    }
    return { database: db.databaseName, created: new Date().toISOString(), rows }
  }, { readConcern: { level: 'snapshot' }, timeoutMS: 45000 }))
}

async function passphrase(confirm) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new BackupError('Use an interactive terminal.')
  const output = new Writable({ write(chunk, encoding, done) { done() } })
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
  const abort = new AbortController()
  rl.on('SIGINT', () => abort.abort())
  async function ask(label) {
    process.stdout.write(label)
    try { return await rl.question('', { signal: abort.signal }) } finally { process.stdout.write('\n') }
  }
  try {
    const value = await ask('Backup passphrase (hidden, 16+ characters): ')
    if (value.trim().length < 16) throw new BackupError('Use at least 16 characters.')
    if (confirm && value !== await ask('Confirm passphrase (hidden): ')) throw new BackupError('Passphrases differ.')
    return value
  } finally { rl.close() }
}

async function main() {
  const [mode, file, ...extra] = process.argv.slice(2)
  const create = mode === 'create'
  const pattern = /^kisanmitra-[0-9TZ-]+-[a-f0-9]{12}\.kmbackup$/
  if (extra.length || (create ? file !== 'kisanmitra' : mode !== 'verify' || (file && !pattern.test(file)))) {
    throw new BackupError('Use npm run db:backup -- kisanmitra or npm run db:restore-test')
  }
  let path
  let secret
  if (create) {
    require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
    const { client, database } = databaseTarget(process.env, true)
    if (database !== file) throw new BackupError('Only development kisanmitra is supported.')
    secret = await passphrase(true)
    let snapshot
    try {
      await client.connect()
      snapshot = await capture(client)
    } catch (error) {
      throw error instanceof BackupError ? error : new BackupError(diagnosis(error))
    } finally { await client.close() }
    await fs.mkdir(folder, { recursive: true, mode: 0o700 })
    const stamp = snapshot.created.replace(/[:.]/g, '-')
    path = join(folder, 'kisanmitra-' + stamp + '-' + randomBytes(6).toString('hex') + '.kmbackup')
    const temp = path + '.partial'
    await fs.writeFile(temp, seal(snapshot, secret), { flag: 'wx', mode: 0o600, flush: true })
    await fs.rename(temp, path)
    console.log('Encrypted backup saved:', basename(path))
  } else {
    const latest = file || (await fs.readdir(folder)).filter(name => pattern.test(name)).sort().at(-1)
    if (!latest) throw new BackupError('No backup found.')
    path = join(folder, latest)
    console.log('Checking:', latest)
    secret = await passphrase(false)
  }
  const snapshot = open(await fs.readFile(path), secret)
  console.log('Starting an isolated restore test. Keep this terminal open.')
  const counts = await restoreDrill(snapshot)
  console.log('PASS | Isolated restore, BSON comparison and required indexes', counts)
}
if (require.main === module) main().catch(error => {
  console.error(error instanceof BackupError ? error.message :
    'Backup or restore test failed. Check the backup directory, disk space and MONGOD_BIN. No source data was changed.')
  process.exitCode = 1
})
module.exports = { capture, seal, open }
