const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { randomUUID } = require('node:crypto')
const express = require('express')
const { router, verifiedContact } = require('../src/modules/auth/mobile')
const gateway = require('../src/modules/orders/razorpayTest')

test('Razorpay test access requires the matching stage, database, secret and test ID', () => {
  const staging = { KM_ENV: 'staging', NODE_ENV: 'production', RAZORPAY_TEST_KEY_ID: 'rzp_test_example', RAZORPAY_TEST_KEY_SECRET: randomUUID() }
  assert.equal(gateway.enabled(staging, 'kisanmitra_staging'), true)
  for (const db of ['kisanmitra_local', 'kisanmitra_production', 'kisanmitra']) assert.equal(gateway.enabled(staging, db), false)
  for (const change of [{ RAZORPAY_TEST_KEY_ID: 'rzp_live_example' }, { RAZORPAY_TEST_KEY_SECRET: '' }, { KM_ENV: 'production' }]) {
    assert.equal(gateway.enabled({ ...staging, ...change }, 'kisanmitra_staging'), false)
  }
})

test('mobile consent, rate limits, binding, expiry, provider approval and replay', async t => {
  const server = express().use(express.json(), router).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const root = 'http://127.0.0.1:' + server.address().port
  const call = fetch
  const original = process.env
  process.env = { ...original, KM_SMS_PROVIDER: '' }
  t.after(() => { process.env = original; server.close() })
  const post = async (path, data, status) => {
    const result = await call(root + '/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
    assert.equal(result.status, status)
    return result.json()
  }
  const phone = '9000000000'
  const data = { phone, consent: true }
  const sid = 'VE' + '3'.repeat(32)
  const code = '493216'
  let count = 0
  t.mock.method(global, 'fetch', async (url, { body }) => {
    count++
    assert.ok(url.startsWith('https://verify.twilio.com/v2/Services/VA'))
    const send = url.endsWith('/Verifications')
    if (send) assert.equal(body.get('To'), '+91' + phone)
    else assert.equal(body.get('VerificationSid'), sid)
    return Response.json({ sid, to: '+91' + phone, status: !send && body.get('Code') === code ? 'approved' : 'pending' })
  })
  assert.deepEqual(await (await call(root + '/options')).json(), { sms: false })
  await post('send', data, 503)
  Object.assign(process.env, { KM_SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
    TWILIO_AUTH_TOKEN: randomUUID(), TWILIO_VERIFY_SERVICE_SID: 'VA' + 'b'.repeat(32) })
  await post('send', { phone }, 422)
  await post('send', { ...data, phone: '123' }, 422)
  assert.equal(count, 0)
  const { challenge } = await post('send', data, 201)
  await post('send', data, 429)
  await post('check', { challenge, code: '111111' }, 422)
  const { contact } = await post('check', { challenge, code }, 200)
  await post('check', { challenge, code }, 422)
  assert.equal(count, 3)
  const address = 'Ranchi, Mobile: ' + phone
  assert.equal(verifiedContact(contact, address), true)
  assert.equal(verifiedContact(contact, address + '1'), false)
  assert.equal(verifiedContact(challenge, address), false)
  let clock = Date.now() + 61000
  t.mock.method(Date, 'now', () => clock)
  const second = await post('send', data, 201)
  clock += 31 * 60000
  await post('check', { challenge: second.challenge, code }, 422)
  assert.equal(verifiedContact(contact, address), false)
})
