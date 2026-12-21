import test from 'node:test'
import assert from 'node:assert/strict'
import { farmReport } from '../src/services/purchases.js'

test('farm demand and delivered value use separate dates, prior period and return semantics', () => {
  const now = '2026-12-22T12:30:00Z'
  const order = { status: 'delivered', totalAmount: 15, createdAt: now,
    items: [{ name: 'Rice', quantityKg: 0.75, lineTotal: 15 }],
    statusHistory: [{ status: 'delivered', at: now }] }
  const result = farmReport([order, { ...order, createdAt: '2026-12-15T02:00:00Z' },
    { ...order, returnStatus: 'returned' }, { ...order, status: 'placed' },
    { ...order, status: 'cancelled' }, { ...order, testPaymentId: 'test' }], 7, now)
  assert.equal(result.sales.value, 30)
  assert.equal(result.demandKg, 2.25)
  assert.deepEqual(result.rows, [{ name: 'Rice', previous: 750, current: 2250, delivered: 1500, paise: 3000 }])
})
