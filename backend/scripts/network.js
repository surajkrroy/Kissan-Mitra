// The network API has its own Mongoose connection, auth secret and loopback port.
const { join } = require('node:path')
const { once } = require('node:events')
const mongoose = require('mongoose')
require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })

let server
async function stop(code = 0) {
  if (server?.listening) server.close()
  await mongoose.disconnect()
  process.exit(code)
}

async function run() {
  const { MONGO_URI, JWT_SECRET } = process.env
  if (!MONGO_URI || !JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('replace_with_')) {
    console.error('Network site skipped. Check MONGO_URI and JWT_SECRET in backend/.env.')
    return stop(1)
  }
  require('../src/config/databaseTarget').databaseTarget(process.env, true)
  process.env.CLIENT_URL = 'http://localhost:5001'
  process.env.SERVE_FRONTEND = 'true'
  process.env.KM_BOTH = '1'
  process.env.NODE_ENV = 'development'
  await require('../src/config/db')()
  const hello = await mongoose.connection.db.admin().command({ hello: 1 })
  if (hello.setName === 'kmLocal' || mongoose.connection.name === 'kisanmitra_local') {
    console.error('Network site skipped. The configured URI points to local development.')
    return stop(1)
  }
  server = require('../src/app').listen(5001, '127.0.0.1')
  await once(server, 'listening')
  console.log('Network site ready: http://localhost:5001/login (uses backend/.env)')
}

process.on('disconnect', () => stop())
process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())
run().catch(error => {
  console.error(error.code === 'EADDRINUSE' ? 'Network port 5001 is busy.' :
    'Network startup failed. Check Atlas access, connection and backend/.env.')
  stop(1)
})
