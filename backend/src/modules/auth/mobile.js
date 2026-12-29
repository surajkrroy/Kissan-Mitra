// Optional delivery contact verification, separate from account authentication.
// Short-lived state is scoped to one server process. Restarting invalidates it.
const { randomUUID } = require('node:crypto')
const express = require('express')
const rateLimit = require('express-rate-limit')

const minute = 60_000
const challenges = new Map()
const contacts = new Map()
let sent = []

function configured(env = process.env) {
  return env.KM_SMS_PROVIDER === 'twilio' &&
    /^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID || '') &&
    /^VA[0-9a-f]{32}$/i.test(env.TWILIO_VERIFY_SERVICE_SID || '') &&
    !!env.TWILIO_AUTH_TOKEN?.trim()
}

async function verifyApi(action, params) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = process.env
  const credentials = Buffer.from(TWILIO_ACCOUNT_SID + ':' + TWILIO_AUTH_TOKEN).toString('base64')
  const url = 'https://verify.twilio.com/v2/Services/' + TWILIO_VERIFY_SERVICE_SID + '/' + action
  try {
    const result = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(9000),
      headers: { Authorization: 'Basic ' + credentials },
      body: new URLSearchParams(params),
    })
    if (result.ok) return await result.json()
    if (action === 'VerificationCheck' && [400, 404].includes(result.status)) return {}
  } catch { /* Keep provider errors and personal details out of logs. */ }
  return null
}

function prune(now) {
  for (const map of [challenges, contacts]) {
    for (const [id, row] of map) if (row.expires <= now) map.delete(id)
  }
  sent = sent.filter(row => now - row.at < 60 * minute)
}

function verifiedContact(contact, address) {
  const row = contacts.get(contact)
  return !!row && !row.owner && row.expires > Date.now() && address.endsWith(', Mobile: ' + row.phone)
}

const router = express.Router()
router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})
router.get('/options', (_req, res) => res.json({ sms: configured() }))
router.use((req, res, next) => {
  if (!configured()) return res.status(503).json({ message: 'SMS verification is unavailable. You can skip this step.' })
  if (!req.is('application/json')) return res.status(415).json({ message: 'JSON required.' })
  next()
})
router.post('/send', rateLimit({ windowMs: 15 * minute, limit: 6, message: { message: 'Try again later.' } }),
  async (req, res) => {
    const { phone, consent } = req.body || {}
    if (consent !== true || typeof phone !== 'string' || !/^[6-9]\d{9}$/.test(phone)) {
      return res.status(422).json({ message: 'Confirm SMS and enter your 10-digit Indian mobile number.' })
    }
    const now = Date.now()
    prune(now)
    const recent = sent.filter(row => row.phone === phone)
    if (sent.length >= 20 || recent.length >= 3 || recent.some(row => now - row.at < minute)) {
      return res.status(429).json({ message: 'Please wait before requesting another code or skip for now.' })
    }
    sent.push({ phone, at: now })
    const result = await verifyApi('Verifications', { To: '+91' + phone, Channel: 'sms' })
    if (result?.status !== 'pending' || result.to !== '+91' + phone || !/^VE[0-9a-f]{32}$/i.test(result.sid)) {
      return res.status(502).json({ message: 'Unable to send SMS. Retry later or skip.' })
    }
    for (const [key, row] of challenges) if (row.phone === phone) challenges.delete(key)
    const challenge = randomUUID()
    challenges.set(challenge, { owner:req.user?.id, phone, sid: result.sid, expires: now + 5 * minute, attempts: 0 })
    res.status(201).json({ challenge })
  })

router.post('/check', rateLimit({ windowMs: 15 * minute, limit: 25, message: { message: 'Try again later.' } }),
  async (req, res) => {
    prune(Date.now())
    const { challenge, code } = req.body || {}
    const row = challenges.get(challenge)
    const invalid = () => res.status(422).json({ message: 'Incorrect or expired OTP. Retry or request a new code.' })
    if (!row || row.owner!==req.user?.id || row.attempts >= 5 || typeof code !== 'string' || !/^\d{4,10}$/.test(code)) return invalid()
    if (row.busy) return res.status(409).json({ message: 'Verification in progress.' })
    row.busy = true
    row.attempts++
    const result = await verifyApi('VerificationCheck', { VerificationSid: row.sid, Code: code })
    row.busy = false
    if (!result) return res.status(502).json({ message: 'Could not check OTP. Try later.' })
    if (challenges.get(challenge) !== row || row.expires <= Date.now() ||
        result.status !== 'approved' || result.to !== '+91' + row.phone || result.sid !== row.sid) return invalid()
    challenges.delete(challenge)
    const contact = randomUUID()
    contacts.set(contact, { owner:row.owner,verifiedAt:Date.now(),phone: row.phone, expires: Date.now() + 30 * minute })
    res.json({ contact, validSeconds: 1800 })
  })

function consumePartnerContact(contact,id,phone) {
  const grant=contacts.get(contact)
  if(!grant || !id || grant.owner!==id || grant.phone!==phone || grant.expires<=Date.now())return null
  contacts.delete(contact)
  return new Date(grant.verifiedAt)
}

module.exports = { router, configured, verifiedContact, consumePartnerContact }
