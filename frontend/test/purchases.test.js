import test from 'node:test'
import assert from 'node:assert/strict'
import { purchases } from '../src/services/purchases.js'

const now = '2026-12-21T12:00:00Z'
const delivered = at => ({
  status: 'delivered', totalAmount: 35.25, statusHistory: [{ status: 'delivered', at }],
  items: [{ name: 'Rice', quantityKg: 1.125, farmer: 'a' }],
})

test('period starts at India midnight and sums exact paise and grams', () => {
  const result = purchases([
    delivered('2026-12-14T18:29:59Z'), delivered('2026-12-14T18:30:00Z'),
    delivered('2026-12-21T18:30:00Z'), { ...delivered(now), items: [{ name: 'rice', quantityKg: 1, farmer: { _id: 'a' } }] },
  ], 7, now)
  assert.equal(result.value, 70.5)
  assert.equal(result.count, 2)
  assert.equal(result.farms, 1)
  assert.equal(result.kg, 2.125)
  assert.deepEqual(result.crops, [{ name: 'Rice', grams: 2125 }])
  assert.deepEqual(result.trend.map(d => d.paise), [3525, 0, 0, 0, 0, 0, 3525])
})

test('omit undated, test, cancelled, in-progress and returned purchases', () => {
  const changes = [{ testPaymentId: 'test' }, { statusHistory: [] }, { status: 'cancelled' },
    { status: 'shipped' }, { returnStatus: 'return_requested' }, { returnStatus: 'returned' }, { returnStatus: 'return_approved' }]
  assert.equal(purchases(changes.map(change => ({ ...delivered(now), ...change })), 30, now).count, 0)
  assert.equal(purchases([{ ...delivered(now), returnStatus: 'return_rejected' }], 30, now).count, 1)
})
