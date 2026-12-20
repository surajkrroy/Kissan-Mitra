// Restore only to a new private mongod owned by this process. Never accept a destination URI.
const { spawn } = require('node:child_process')
const { randomBytes } = require('node:crypto')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { mongo } = require('mongoose')
const { prepareIndexes, missingIndexes } = require('../src/config/databaseChecks')

const collections = ['users', 'products', 'orders', 'testreceipts']

function waitForPort(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Startup timeout')), 30000)
    let buffer = ''
    child.on('error', err => { clearTimeout(timer); reject(err) })
    child.once('exit', () => { clearTimeout(timer); reject(Error('Temporary MongoDB stopped')) })
    child.stdout.on('data', chunk => {
      buffer = (buffer + chunk).slice(-16384)
      const match = buffer.match(/"msg"\s*:\s*"Waiting for connections".*?"port"\s*:\s*(\d+)/)
      if (match) { clearTimeout(timer); resolve(Number(match[1])) }
    })
  })
}

async function restoreDrill(snapshot) {
  const binary = process.env.MONGOD_BIN || (process.platform === 'win32'
    ? join(process.env.ProgramFiles || 'C:\\Program Files', 'MongoDB', 'Server', '9.0', 'bin', 'mongod.exe')
    : 'mongod')
  const directory = await mkdtemp(join(tmpdir(), 'km-drill-'))
  const child = spawn(binary, ['--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', '0',
    '--auth', '--wiredTigerCacheSizeGB', '0.25', ...(process.platform === 'win32' ? [] : ['--nounixsocket'])],
  { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
  const closed = new Promise(resolve => child.once('close', resolve))
  let client
  try {
    const port = await waitForPort(child)
    const uri = 'mongodb://127.0.0.1:' + port + '/km_restore'
    const options = { directConnection: true, serverSelectionTimeoutMS: 5000 }
    const bootstrap = new mongo.MongoClient(uri, options)
    const password = randomBytes(32).toString('hex')
    try {
      await bootstrap.db('admin').command({ createUser: 'drill', pwd: password,
        roles: [{ role: 'readWriteAnyDatabase', db: 'admin' }, { role: 'hostManager', db: 'admin' }] })
    } finally { await bootstrap.close() }
    client = new mongo.MongoClient(uri, { ...options, authSource: 'admin', auth: { username: 'drill', password } })
    await client.connect()
    const db = client.db()
    await prepareIndexes(db)
    const counts = {}
    for (const name of collections) {
      const rows = snapshot.rows[name]
      const collection = db.collection(name)
      for (let i = 0; i < rows.length; i += 100) {
        await collection.insertMany(rows.slice(i, i + 100).map(value =>
          mongo.BSON.deserialize(Buffer.from(value, 'base64'), { promoteValues: false })))
      }
      let count = 0
      for await (const raw of collection.find({}, { raw: true }).sort({ _id: 1 })) {
        if (raw.toString('base64') !== rows[count++]) throw Error('Document mismatch')
      }
      if (count !== rows.length) throw Error('Count mismatch')
      counts[name] = count
    }
    if ((await missingIndexes(db)).length) throw Error('Missing indexes')
    return counts
  } finally {
    if (client) {
      await client.db('admin').command({ shutdown: 1, force: true }, { timeoutMS: 3000 }).catch(() => {})
      await client.close()
    }
    if (child.pid && child.exitCode === null && child.signalCode === null) child.kill()
    await closed
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  }
}
module.exports = { collections, restoreDrill }
