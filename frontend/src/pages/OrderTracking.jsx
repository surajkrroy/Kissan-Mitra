import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../services/apiClient'

const stages = ['placed', 'accepted', 'packed', 'shipped', 'delivered']
const labels = {
  placed: 'Order placed',
  accepted: 'Accepted',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const complete = status => status === 'delivered' || status === 'cancelled'

function Timeline({ order }) {
  const history = order.statusHistory || []
  const dates = new Map(history.map(entry => [entry.status, entry.at]))
  if (!dates.has('placed')) dates.set('placed', order.createdAt)
  const cancelled = order.status === 'cancelled'
  const steps = cancelled
    ? [...stages.filter(stage => dates.has(stage)), 'cancelled']
    : stages

  return (
    <ol aria-label="Order progress" className="mt-6">
      {steps.map((stage, index) => {
        const current = stage === order.status
        const reached = index <= steps.indexOf(order.status)
        const date = dates.get(stage)
        return (
          <li key={stage} aria-current={current ? 'step' : undefined}
            className="relative flex gap-4 pb-7 last:pb-0">
            {index < steps.length - 1 && (
              <span aria-hidden="true" className={'absolute bottom-0 left-3 top-6 w-0.5 ' +
                (reached && !current ? 'bg-green-600' : 'bg-gray-200')} />
            )}
            <span aria-hidden="true" className={'z-10 grid size-6 shrink-0 place-items-center rounded-full text-sm ' +
              (stage === 'cancelled' ? 'bg-red-600 text-white' : reached
                ? 'bg-green-700 text-white' : 'border border-gray-300 bg-white text-gray-500')}>
              {stage === 'cancelled' ? '×' : reached ? '✓' : index + 1}
            </span>
            <div>
              <p className={current ? 'font-bold' : reached ? 'font-medium' : 'text-gray-500'}>
                {labels[stage]}
              </p>
              {reached && date && (
                <time className="text-sm text-gray-600" dateTime={date}>
                  {new Date(date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

function TrackingDetails({ id }) {
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let timer
    async function load() {
      try {
        const { data } = await apiRequest('/orders/mine?orderId=' + encodeURIComponent(id), {
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const match = data.find(row => row._id === id)
        setOrder(match || null)
        setError(match ? '' : 'Order not found for this account.')
        if (match && (!complete(match.status) || match.labRefund === 'pending')) timer = setTimeout(load, 15000)
      } catch (err) {
        if (controller.signal.aborted) return
        setOrder(null)
        setError(err.status === 401 ? 'Please log in to track your order.' :
          err.status === 400 ? 'Invalid order ID.' : 'Unable to load order. Please retry.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [id, revision])

  return (
    <>
      <div className="my-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-green-900">Order tracking</h1>
        <button disabled={loading} onClick={() => {
          setLoading(true)
          setRevision(value => value + 1)
        }} className="rounded-lg border border-green-700 px-4 py-2 font-semibold text-green-800 disabled:opacity-50">
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-white p-5 text-red-800">
        {error} <Link to="/login" className="underline">Login</Link>
      </p>}
      {order && (
        <div className="grid items-start gap-5 md:grid-cols-2">
          <section className="rounded-2xl bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">#{order._id.slice(-6).toUpperCase()}</h2>
              <span role="status" className={'rounded-full px-3 py-1 text-sm font-semibold ' +
                (order.status === 'cancelled' ? 'bg-red-50 text-red-800' : 'bg-green-100 text-green-800')}>
                {labels[order.status]}
              </span>
            </div>
            <Timeline order={order} />
            {!complete(order.status) && <p className="mt-6 text-sm text-gray-500">Updates every 15 seconds.</p>}
          </section>
          <section className="min-w-0 rounded-2xl bg-white p-6 shadow-sm [overflow-wrap:anywhere]">
            <h2 className="text-xl font-bold">Order summary</h2>
            {order.items.map((item, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-gray-100 py-4">
                <div>
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-sm text-gray-600">{item.quantityKg} kg × {price.format(item.pricePerKg)}</p>
                </div>
                <span>{price.format(item.lineTotal)}</span>
              </div>
            ))}
            <p className="mt-4 flex flex-wrap justify-between gap-2 font-bold text-green-800">
              {order.canUpdateStatus === false ? 'Your subtotal' : 'Order total'}
              <span>{price.format(order.totalAmount)}</span>
            </p>
            {order.testPaymentId && (
              <p className="mt-3 text-sm font-semibold text-amber-800">
                {order.labTransaction ? 'UPI Lab · ' + order.labTransaction : 'Local test'} · {order.status === 'cancelled' ? 'Order cancelled' : 'Simulated approval'} · No payment due
                  {order.labRefund && <span className="block mt-1">
                    {order.labRefund === 'confirmed' ? 'Demo refund confirmed' : 'Demo refund pending verification'} · ₹{Number(order.totalAmount).toFixed(2)}
                  </span>}
              </p>
            )}
            <h3 className="mt-6 font-semibold">Delivery address</h3>
            <p className="mt-1 whitespace-pre-line text-gray-600">{order.deliveryAddress}</p>
          </section>
        </div>
      )}
    </>
  )
}

export default function OrderTracking() {
  const [params] = useSearchParams()
  const id = params.get('id')
  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Link to="/orders" className="font-semibold text-green-700">← My Orders</Link>
        {id ? <TrackingDetails key={id} id={id} /> :
          <p className="mt-6">Select an order from My Orders to track it.</p>}
      </div>
    </main>
  )
}
