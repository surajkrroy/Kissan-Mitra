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

async function main() {
  require('dotenv').config({ path: join(__dirname, '../.env'), quiet: true })
  if (!process.env.MONGO_URI) throw new Error('missing configuration')
  await mongoose.connect(process.env.MONGO_URI, {
    autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000,
  })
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
    if (await ask('Type CREATE to confirm: ') !== 'CREATE') return
    console.log(await createAdmin(name, email, password))
  } finally {
    rl.close()
  }
}

if (require.main === module) {
  main().catch(err => {
    if (err.name === 'AbortError') return
    console.error(err.code === 11000 ? 'Account conflict. Check existing accounts.' :
      'Admin check or creation failed. Verify backend/.env, Atlas access and database permissions.')
    process.exitCode = 1
  }).finally(() => mongoose.disconnect())
}

module.exports = { adminStatus, createAdmin }
