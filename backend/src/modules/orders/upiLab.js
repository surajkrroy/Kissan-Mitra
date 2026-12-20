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
