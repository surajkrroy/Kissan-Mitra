const { createHash } = require('node:crypto')
const mongoose = require('mongoose')
const Order = require('./order.model')
const lab = require('./upiLab')
const sum = orders => orders.reduce((total, order) => total + Math.round(order.totalAmount * 100), 0)

async function reconcile(id) {
  const Receipt = mongoose.model('CheckoutReceipt')
  const receipt = await Receipt.findById(id).lean()
  if (!receipt?.labDue || receipt.labDue > new Date()) return
  const orders = await Order.find({ _id: { $in: receipt.orders } }).lean()
  const guard = { _id: id, revision: receipt.revision, labDue: receipt.labDue }
  const key = createHash('sha256').update(id).digest('hex')
  const txn = orders[0]?.labTransaction
  if (orders.length !== receipt.orders.length || orders.some(o =>
    !txn || o.labTransaction !== txn || o.buyer + ':' + o.testPaymentId !== id)) return
  if (!orders.length && !receipt.closed) {
    // Expire abandoned attempts before scanning. A racing successful checkout
    // changes the revision and wins instead of being refunded.
    const expired = await Receipt.updateOne(guard, { $set: { closed: true } })
    if (!expired.matchedCount) return
  }
  const debit = await lab.debit(key, txn)
  if (!debit) {
    if (!orders.length) await Receipt.updateOne(guard, { $unset: { labDue: 1 } })
    return
  }
  if (orders.length && sum(orders) !== debit.amount) return
  const cancelled = orders.filter(o => o.status === 'cancelled')
  const target = orders.length ? sum(cancelled) : debit.amount
  if (!target || target > debit.amount) return
  const returned = await lab.returned(debit.txn_id)
  if (returned > target || returned < (receipt.sentTarget || 0)) return

  // Fence off delayed checkouts before compensating an orphan debit. For split
  // orders claim only the outstanding difference. A lost reply is read-only
  // until the lab ledger confirms the entire previously claimed amount.
  const claim = await Receipt.updateOne(guard, {
    $inc: { revision: 1 }, $set: { sentTarget: target, ...(!orders.length && { closed: true }) },
  })
  if (!claim.matchedCount) return
  if (returned < target) await lab.refund(debit.txn_id, target - returned)
  await mongoose.connection.transaction(async session => {
    const done = await Receipt.updateOne({ _id: id, revision: receipt.revision + 1 }, {
      $unset: { labDue: 1 }, $set: { refundedPaise: target },
    }, { session })
    if (done.matchedCount && cancelled.length) {
      await Order.updateMany({ _id: { $in: cancelled.map(o => o._id) } },
        { $set: { labRefund: 'confirmed' } }, { session })
    }
  })
}

async function check(id) {
  try { await reconcile(id) } catch {
    console.warn('UPI Lab refund pending. Check the demo ledger and service on port 8077.')
  }
}

function start() {
  let running = false
  const tick = async () => {
    if (running) return
    running = true
    try {
      const Receipt = mongoose.model('CheckoutReceipt')
      for await (const row of Receipt.find({ labDue: { $lte: new Date() } }).select('_id').lean().cursor()) {
        await check(row._id)
      }
    } catch {
      console.warn('Local refund check interrupted.')
    } finally { running = false }
  }
  const timer = setInterval(tick, 30000)
  timer.unref()
  tick()
  return timer
}

module.exports = { check, start }
