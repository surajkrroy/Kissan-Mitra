const { createHash, createHmac, timingSafeEqual } = require('node:crypto')
const mongoose = require('mongoose')
const {tradeQuotes,enforceTrade}=require('../catalogue/trade.mjs')
const Product = require('../catalogue/product.model')

function enabled(env = process.env, db = mongoose.connection.name) {
  const development = db === 'kisanmitra' && env.NODE_ENV !== 'production' &&
    (!env.KM_ENV || env.KM_ENV === 'development')
  const staging = db === 'kisanmitra_staging' && env.KM_ENV === 'staging' && env.NODE_ENV === 'production'
  return (development || staging) &&
    /^rzp_test_[a-zA-Z0-9]+$/.test(env.RAZORPAY_TEST_KEY_ID || '') && !!env.RAZORPAY_TEST_KEY_SECRET?.trim()
}

function fail(statusCode, message) {
  throw Object.assign(Error(message), { statusCode })
}

async function api(path, body) {
  const credentials = process.env.RAZORPAY_TEST_KEY_ID + ':' + process.env.RAZORPAY_TEST_KEY_SECRET
  try {
    const response = await fetch('https://api.razorpay.com/v1/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Authorization: 'Basic ' + Buffer.from(credentials).toString('base64'), 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (response.ok) return await response.json()
  } catch { /* Never forward upstream errors or credentials. */ }
  fail(502, 'Razorpay test service unavailable. Check test keys and retry this checkout.')
}

function signatureValid(proof, orderId, secret) {
  if (proof?.razorpay_order_id !== orderId || typeof proof.razorpay_payment_id !== 'string' ||
      !/^pay_[a-zA-Z0-9]+$/.test(proof.razorpay_payment_id) || typeof proof.razorpay_signature !== 'string' ||
      !/^[a-fA-F0-9]{64}$/.test(proof.razorpay_signature)) return false
  const expected = createHmac('sha256', secret).update(orderId + '|' + proof.razorpay_payment_id).digest()
  return timingSafeEqual(expected, Buffer.from(proof.razorpay_signature, 'hex'))
}

// No provider calls inside retryable MongoDB transactions.
async function prepare(Receipt, receiptId, fingerprint, quantities, prices, proof, agreement) {
  const filter = { _id: receiptId, request: fingerprint, closed: { $ne: true } }
  const prior = await Receipt.findOne(filter).lean()
  if (!prior) fail(409, 'Checkout closed or changed.')
  if (prior.orders.length) return {}
  const key = process.env.RAZORPAY_TEST_KEY_ID
  let orderId = prior.rzpOrder
  let amount = prior.rzpAmount
  if (!orderId) {
    if (proof !== undefined) fail(409, 'Start Razorpay checkout first.')
    const rows = await Product.find({ _id: { $in: [...quantities.keys()] }, status: 'active' }).lean()
    if (rows.length !== quantities.size) fail(409, 'Product unavailable.')
    const lines=tradeQuotes(rows,quantities)
    require('./offers').applyRate(lines,agreement)
    amount = 0
    for (const row of rows) {
      const id = String(row._id)
      const qty = quantities.get(id)
      const line=lines.get(id)
      enforceTrade(line,"razorpay-test")
      if (qty < 0.01 || row.quantityKg < qty || prices.get(id) !== (line?.price ?? row.pricePerKg)) fail(409, 'Review price and stock before paying.')
      amount += line?.linePaise ?? Math.round(row.pricePerKg * qty * 100)
    }
    if (!Number.isSafeInteger(amount) || amount < 100) fail(422, 'Minimum test payment is ₹1.')
    // Only one caller can start the external request. Never repeat an ambiguous POST.
    const claim = await Receipt.updateOne({ ...filter, rzpStarted: { $ne: true } }, { $set: { rzpStarted: true } })
    if (!claim.modifiedCount) fail(409, 'Checkout is starting. Retry shortly or close this test attempt.')
    const receipt = createHash('sha256').update(receiptId).digest('hex').slice(0, 40)
    const created = await module.exports.api('orders', { amount, currency: 'INR', receipt, partial_payment: false })
    if (!/^order_[a-zA-Z0-9]+$/.test(created?.id) || created.amount !== amount || created.currency !== 'INR' ||
        created.receipt !== receipt) fail(502, 'Invalid Razorpay order response.')
    orderId = created.id
    const saved = await Receipt.updateOne(filter, { $set: { rzpOrder: orderId, rzpAmount: amount, rzpKey: key } })
    if (!saved.modifiedCount) fail(409, 'Checkout closed.')
  } else {
    if (prior.rzpKey !== key) fail(409, 'Test account changed. Close this attempt.')
    let payment
    if (proof !== undefined) {
      if (!signatureValid(proof, orderId, process.env.RAZORPAY_TEST_KEY_SECRET)) fail(403, 'Invalid Razorpay signature.')
      payment = await module.exports.api('payments/' + proof.razorpay_payment_id)
      if (payment?.id !== proof.razorpay_payment_id) fail(409, 'Payment ID mismatch.')
    } else {
      // Recovery after a lost callback uses the server's order ID and authenticated API.
      const list = await module.exports.api('orders/' + orderId + '/payments')
      if (!Array.isArray(list?.items)) fail(502, 'Unable to check Razorpay payments.')
      payment = list.items.find(p => p.status !== 'failed')
    }
    if (payment) {
      if (payment.order_id !== orderId || payment.amount !== amount || payment.currency !== 'INR' ||
          payment.status !== 'captured' || payment.captured !== true || payment.amount_refunded !== 0 ||
          !/^pay_[a-zA-Z0-9]+$/.test(payment.id)) fail(409, 'Capture not confirmed. Retry the same checkout to check again.')
      return { amount, id: payment.id, orderId }
    }
  }
  return { checkout: { key, order_id: orderId, currency: 'INR', amount } }
}

module.exports = { enabled, api, prepare, signatureValid }
