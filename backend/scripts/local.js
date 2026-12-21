// Local development only. Never change the installed standalone service or Atlas.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn, spawnSync, fork } = require('node:child_process')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')
const { setTimeout: wait } = require('node:timers/promises')
const mongoose = require('mongoose')

const root = path.join(process.env.LOCALAPPDATA || os.homedir(), 'KissanMitra', 'local-db')
const dbPath = path.join(root, 'data')
const log = path.join(root, 'mongod.log')
const setName = 'kmLocal'
const endpoint = port => 'mongodb://127.0.0.1:' + port + '/?directConnection=true'
const uri = 'mongodb://127.0.0.1:27018/kisanmitra_local?directConnection=true&replicaSet=kmLocal'
const binary = process.env.MONGOD_BIN || (process.platform === 'win32'
  ? path.join(process.env.ProgramFiles || 'C:\\Program Files', 'MongoDB', 'Server', '9.0', 'bin', 'mongod.exe')
  : 'mongod')

const both = process.argv.includes('--both')
// Capture the original environment before selecting the local database.
const networkEnv = both ? { ...process.env } : null
let child, server, network, refundTimer, stopping = false

function buildSites() {
  const cwd = path.resolve(__dirname, '../../frontend')
  const vite = path.join(cwd, 'node_modules/vite/bin/vite.js')
  if (!fs.existsSync(vite)) throw new Error('Run npm ci in frontend first.')
  const build = spawnSync(process.execPath, [vite, 'build', '--outDir', 'node_modules/km-both-build'], {
    cwd, stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production', VITE_API_BASE_URL: '/api/v1', VITE_KM_BOTH: '1' },
  })
  if (build.status !== 0) throw new Error('Frontend build failed.')
}
const stopped = () => child && (child.exitCode !== null || child.signalCode !== null)

async function probe(port) {
  const client = new mongoose.mongo.MongoClient(endpoint(port), {
    serverSelectionTimeoutMS: 800, connectTimeoutMS: 800, socketTimeoutMS: 2000,
  })
  try {
    await client.connect()
    return client
  } catch {
    await client.close()
    return null
  }
}

async function launch() {
  fs.mkdirSync(dbPath, { recursive: true, mode: 0o700 })
  child = spawn(binary, [
    ...(process.platform === 'win32' ? [] : ['--nounixsocket']),
    '--bind_ip', '127.0.0.1', '--port', '27018', '--replSet', setName,
    '--dbpath', dbPath, '--logpath', log, '--logappend', '--oplogSize', '128',
  ], { stdio: 'ignore', windowsHide: true })
  await once(child, 'spawn')
  for (let count = 0; count < 40 && !stopped(); count++) {
    const client = await probe(27018)
    if (client) return client
    await wait(250)
  }
  throw new Error('Could not start local MongoDB. Check port 27018 and ' + log)
}

async function prepare() {
  const service = await probe(27017)
  if (service) {
    try {
      const hello = await service.db('admin').command({ hello: 1 })
      console.log('Existing service on 27017:', hello.setName ? 'replica set' : 'standalone or router', '(unchanged)')
    } finally { await service.close() }
  }
  const client = await probe(27018) || await launch()
  try {
    const admin = client.db('admin')
    const { parsed } = await admin.command({ getCmdLineOpts: 1 })
    if ((parsed.replication?.replSetName || parsed.replication?.replSet) !== setName ||
        !parsed.storage?.dbPath || path.resolve(parsed.storage.dbPath) !== path.resolve(dbPath)) {
      throw new Error('Port 27018 belongs to another database. No changes made.')
    }
    const hello = await admin.command({ hello: 1 })
    if (!hello.setName && hello.isreplicaset) {
      await admin.command({ replSetInitiate: {
        _id: setName, members: [{ _id: 0, host: 'localhost:27018' }],
      } })
    }
    for (let i = 0; i < 60; i++) {
      const status = await admin.command({ hello: 1 })
      if (status.setName === setName && status.isWritablePrimary) return
      await wait(500)
    }
    throw new Error('Local replica set did not elect a primary. See ' + log)
  } finally { await client.close() }
}

async function shutdown(code) {
  if (stopping) return
  stopping = true
  clearInterval(refundTimer)
  if (network?.connected) network.disconnect()
  if (server?.listening) await new Promise(resolve => server.close(resolve))
  await mongoose.disconnect()
  if (child?.pid && !stopped()) {
    const client = await probe(27018)
    if (client) {
      try {
        const admin = client.db('admin')
        const info = await admin.command({ serverStatus: 1 })
        if (info.pid === child.pid) await admin.command({ shutdown: 1, force: true })
      } catch { /* Shutdown normally closes the connection. */ }
      finally { await client.close() }
    }
    child.unref()
  }
  process.exit(code)
}

async function main() {
  if (both) buildSites()
  // Import only the optional price feed key, preserving local database isolation.
  const file = path.resolve(__dirname, "../.env")
  if (!process.env.MANDI_API_KEY && fs.existsSync(file)) {
    process.env.MANDI_API_KEY = require("dotenv").parse(fs.readFileSync(file)).MANDI_API_KEY || ""
  }
  process.env.MONGO_URI = uri
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  process.env.KM_ENV = 'development'
  process.env.NODE_ENV = 'development'
  process.env.SERVE_FRONTEND = both ? 'true' : 'false'
  process.env.KM_BOTH = both ? '1' : '0'
  process.env.CLIENT_URL = both ? 'http://localhost:5000' : 'http://localhost:5173'
  await prepare()
  await require('../src/config/db')()
  if (process.argv.includes('--admin')) {
    const setup = spawn(process.execPath, [path.join(__dirname, 'admin.js')], { stdio: 'inherit' })
    const [code] = await once(setup, 'exit')
    if (code !== 0) throw new Error('Local admin setup did not complete.')
  }
  const app = require('../src/app')
  // This flag stays in the local process. The network server never inherits it.
  app.locals.farmerVerification = process.argv.includes('--verify-farmers')
  if (app.locals.farmerVerification) console.log('Local farmer verification enabled. Only approved farmers can sell.')
  app.locals.profileEdits = true
  app.locals.requirePrepayment = process.argv.includes('--require-prepayment')
  if (app.locals.requirePrepayment) console.log('Local prepayment required. Enable --upi-lab to accept test orders.')
  app.locals.paymentSimulator = true
  app.locals.upiLab = process.argv.includes('--upi-lab')
  server = app.listen(5000, '127.0.0.1')
  await once(server, 'listening')
  // A second launcher that loses the port race must not run a refund worker.
  if (app.locals.upiLab) {
    refundTimer = require('../src/modules/orders/labRefund').start()
    console.log('UPI Lab mode enabled. Checking local cancelled orders against port 8077.')
  }
  if (both) {
    console.log('Local site ready: http://localhost:5000/login')
    network = fork(path.join(__dirname, 'network.js'), [], { env: networkEnv })
    network.on('error', () => console.error('Network process failed. Local site remains available.'))
    network.on('exit', () => {
      if (!stopping) console.log('Network site offline. Local site remains available on port 5000.')
    })
  }
  console.log('Local API ready at http://localhost:5000/api/health · Ctrl+C to stop')
}
process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
main().catch(error => {
  console.error(error.code === 'EADDRINUSE' ? 'Port 5000 busy. Stop the other backend first.' :
    error.code === 'ENOENT' ? 'mongod missing. Set MONGOD_BIN to the executable path.' : error.message)
  shutdown(1)
})
