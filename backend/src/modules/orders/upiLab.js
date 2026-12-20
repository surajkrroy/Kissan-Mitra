// UPI Lab 0.1.0 fixtures only. No customer fields or live credentials.
const endpoint = 'http://127.0.0.1:8077/v1/payments'
const payer = 'asha@labbank'
const payee = 'chaipoint@labbank'

async function read(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(3000) })
  if (!response.ok) throw Error('UPI Lab unavailable')
  return response.json()
}

async function verifyLabPayment(amount, key) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw Object.assign(Error('Invalid demo amount.'), { statusCode: 422 })
  }
  try {
    const first = await read(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ payer_vpa: payer, payee_vpa: payee, amount, pin: '1234' }),
    })
    if (!/^txn_[a-f0-9]{16}$/.test(first.txn_id)) throw Error('Invalid demo reference')
    const status = await read(endpoint + '/' + first.txn_id)
    for (const result of [first, status]) {
      if (result.txn_id !== first.txn_id || result.amount !== amount ||
          result.payer_vpa !== payer || result.payee_vpa !== payee ||
          result.idempotency_key !== key || result.status !== first.status) {
        throw Error('Inconsistent demo receipt')
      }
    }
    if (status.status === 'FAILED') {
      const message = status.failure_code === 'INSUFFICIENT_FUNDS'
        ? 'Insufficient demo balance. Start a new lab session with a smaller cart.'
        : 'UPI Lab declined the test. Review your cart and restart checkout.'
      throw Object.assign(Error(message), { statusCode: 422 })
    }
    if (status.status !== 'SUCCESS') throw Error('Unconfirmed demo status')
    return status.txn_id
  } catch (error) {
    if (error.statusCode === 422) throw error
    throw Object.assign(Error('Could not verify UPI Lab. Check the test server on port 8077 and retry.'), { statusCode: 503 })
  }
}
module.exports = verifyLabPayment

// UPI Lab exposes refund references on individual payments, not on the
// original debit. Inspect the local ledger without replaying a payment.
async function ledgerRows(reverse) {
  const rows = []
  let after = 0
  for (let page = 0; page < 20; page++) {
    const events = await read('http://127.0.0.1:8077/v1/events?after=' + after + '&limit=500')
    if (!Array.isArray(events)) throw Error('Invalid ledger')
    for (const event of events) {
      if (event.type !== 'payment.success') continue
      const { payer_vpa, payee_vpa, txn_id } = event.data
      if (payer_vpa === (reverse ? payee : payer) && payee_vpa === (reverse ? payer : payee)) {
        rows.push(txn_id)
      }
    }
    if (events.length < 500) return [...new Set(rows)]
    after = events.at(-1).seq
  }
  throw Error('Review large demo ledger manually')
}

async function lookup(id) {
  if (!/^txn_[a-f0-9]{16}$/.test(id)) throw Error('Invalid lab reference')
  const row = await read(endpoint + '/' + id)
  if (row.txn_id !== id || row.status !== 'SUCCESS' || !Number.isSafeInteger(row.amount) || row.amount <= 0) {
    throw Error('Invalid lab entry')
  }
  return row
}

function matches(row, key) {
  return row.payer_vpa === payer && row.payee_vpa === payee && row.idempotency_key === key
}

module.exports.debit = async (key, id) => {
  for (const ref of id ? [id] : await ledgerRows(false)) {
    const row = await lookup(ref)
    if (matches(row, key)) return row
  }
  return null
}

function refundMatches(row, id) {
  return row.payer_vpa === payee && row.payee_vpa === payer && row.note === 'refund:' + id
}

module.exports.returned = async id => {
  let amount = 0
  for (const ref of await ledgerRows(true)) {
    const row = await lookup(ref)
    if (refundMatches(row, id)) amount += row.amount
  }
  return amount
}

module.exports.refund = async (id, amount) => {
  const result = await read(endpoint + '/' + id + '/refunds', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount }),
  })
  const row = await lookup(result.txn_id)
  if (!refundMatches(row, id) || row.amount !== amount) throw Error('Unconfirmed lab refund')
}
