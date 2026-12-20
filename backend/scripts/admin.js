const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const { createInterface } = require('node:readline/promises')
const { Writable } = require('node:stream')
const { join } = require('node:path')
const User = require('../src/modules/users/user.model')

async function adminStatus() {
  const admins = await User.find({ role: 'admin' }).select('isActive').lean()
  return { total: admins.length, active: admins.filter(row => row.isActive).length }
}

async function createAdmin(name, email, password) {
  email = email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      name.trim().length < 2 || name.trim().length > 80) return 'Invalid name or email.'
  if (password.length < 12 || password.length > 72 || Buffer.byteLength(password) > 72 ||
      !password.trim()) return 'Use at least 12 characters and at most 72 UTF-8 bytes.'
  if (await User.exists({ email })) return 'Email already registered. No role changed.'
  const hash = await bcrypt.hash(password, 12)
  return mongoose.connection.transaction(async session => {
    if (await User.exists({ role: 'admin' }).session(session)) return 'An admin already exists.'
    // A fixed bootstrap ID prevents two simultaneous first-admin inserts from both succeeding.
    await User.create([{
      _id: new mongoose.Types.ObjectId('6a0000000000000000000001'),
      name: name.trim(), email, password: hash, role: 'admin',
    }], { session })
    return 'Admin created. Sign in at /login.'
  })
}

// Only print known diagnostic labels. Driver messages can contain connection details.
function diagnosis(err) {
  const errors = [err, ...Array.from(err.reason?.servers?.values?.() || [], s => s.error)]
  const codes = errors.flatMap(e => [e?.code, e?.cause?.code, e?.cause?.cause?.code]).filter(Boolean)
  const has = (...values) => values.some(code => codes.includes(code))
  if (err.code === 'NO_URI') return 'CONFIG: MONGO_URI missing in backend/.env'
  if (err.name === 'MongoParseError') return 'CONFIG: invalid MongoDB connection string'
  if (has(11000)) return 'CONFLICT: account already exists. Run the read-only check.'
  if (has(13)) return 'PERMISSION: database user lacks access for this operation.'
  if (has(18) || errors.some(e => /authentication failed|bad auth/i.test(e?.message))) {
    return 'AUTH: verify Atlas database credentials.'
  }
  if (has('ENOTFOUND', 'EAI_AGAIN', 'ENODATA', 'ESERVFAIL')) return 'DNS: cluster name lookup failed.'
  if (has('ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR')) {
    return 'TLS: ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR. Compare current public IP with Atlas IP Access List.'
  }
  if (codes.some(c => /^(ERR_TLS|ERR_SSL|CERT_|UNABLE_TO_)/.test(c))) {
    return 'TLS: secure connection failed. Check system clock and network.'
  }
  if (has('ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH') ||
      err.name === 'MongooseServerSelectionError' || err.name === 'MongoServerSelectionError') {
    return 'NETWORK: cluster unreachable. Check Atlas status, IP access and network.'
  }
  if (has(20)) return 'TRANSACTION: check replica set support.'
  return 'UNKNOWN: operation failed. No credentials printed.'
}

let stage = 'configuration'
async function main() {
  require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  if (!process.env.MONGO_URI) throw Object.assign(new Error(), { code: 'NO_URI' })
  stage = 'connect'
  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000,
  })
  stage = 'read admin count'
  const db = mongoose.connection.name
  const { total, active } = await adminStatus()
  console.log('Database:', db, '| Admins:', total, '| Active:', active)
  if (total) {
    console.log(active ? 'Use the existing admin login.' : 'Existing admins are inactive. Contact the project owner.')
    return
  }
  if (process.argv.includes('--check')) return
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.log('Interactive terminal required. Run node scripts/admin.js directly in PowerShell.')
    return
  }
  console.log('Setup ready. Type the new admin name below, then press Enter.')

  stage = 'input'
  let hidden = false
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk)
      done()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 })
  const abort = new AbortController()
  rl.on('SIGINT', () => abort.abort())
  async function ask(prompt, secret = false) {
    // Let readline redraw visible prompts when it clears the input line.
    if (!secret) return rl.question(prompt, { signal: abort.signal })
    process.stdout.write(prompt)
    hidden = true
    try {
      return await rl.question('', { signal: abort.signal })
    } finally {
      hidden = false
      process.stdout.write('\n')
    }
  }
  try {
    const name = await ask('New admin name (Enter to skip): ')
    if (!name.trim()) {
      console.log('Empty name. Setup skipped.')
      return
    }
    const email = (await ask('New admin email: ')).trim().toLowerCase()
    const password = await ask('Password (hidden, 12+ characters): ', true)
    if (password !== await ask('Confirm password (hidden): ', true)) {
      console.log('Passwords do not match. No changes.')
      return
    }
    console.log('Create first admin for', email, 'in', db)
    if (await ask('Type CREATE to confirm: ') !== 'CREATE') {
      console.log('Setup cancelled. No changes.')
      return
    }
    stage = 'create admin'
    console.log(await createAdmin(name, email, password))
  } finally {
    rl.close()
  }
}

if (require.main === module) {
  main().catch(err => {
    if (err.name === 'AbortError') return
    console.error('Admin setup [' + stage + '] ' + diagnosis(err))
    if (stage === 'create admin') console.error('Run npm run admin -- --check before trying again.')
    process.exitCode = 1
  }).finally(() => mongoose.disconnect())
}

module.exports = { adminStatus, createAdmin }
