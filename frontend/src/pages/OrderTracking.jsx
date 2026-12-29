import { OrderHelp } from '../components/Delivery'
import { Shipment } from '../components/Shipment'
import { OrderReviewItem } from '../components/CustomerReviews'
import { labels } from '../services/orderLabels'
import Icon from '../components/Icon'
import { useContext, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest, SessionContext } from '../services/apiClient'

const stages = ['placed', 'accepted', 'packed', 'shipped', 'delivered']
const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const complete = status => status === 'delivered' || status === 'cancelled'

function Timeline({ order }) {
  const history = order.statusHistory || []
  const dates = new Map(history.map(entry => [entry.status, entry.at]))
  if (!dates.has('placed')) dates.set('placed', order.createdAt)
  const cancelled = order.status === 'cancelled'
  const steps = cancelled
    ? [...stages.filter(stage => dates.has(stage)), 'cancelled']
    : [...stages.filter(s=>!order.pickup||s!=="shipped"), ...history.filter(row => row.status.startsWith('return')).map(row => row.status)]
  const latest = order.returnStatus || order.status

  const horizontal = steps.length <= 5
  return (
    <ol aria-label="Order progress" className={'mt-8 ' + (horizontal ? 'md:flex' : '')}>
      {steps.map((stage, index) => {
        const current = stage === latest
        const reached = index <= steps.indexOf(latest)
        const date = dates.get(stage)
        return (
          <li key={stage} aria-current={current ? 'step' : undefined}
            className={'relative flex gap-4 pb-7 last:pb-0 ' + (horizontal ? 'md:flex-1 md:flex-col md:items-center md:gap-3 md:pb-0 md:text-center' : '')}>
            {index < steps.length - 1 && (
              <span aria-hidden="true" className={'absolute bottom-0 left-4 top-8 w-0.5 ' +
                (horizontal ? 'md:top-4 md:left-1/2 md:h-0.5 md:w-full ' : '') +
                (reached && !current ? 'bg-green-600' : 'bg-gray-200')} />
            )}
            <span aria-hidden="true" className={'z-10 grid size-8 shrink-0 place-items-center rounded-full text-sm ' +
              (current ? 'ring-4 ring-green-900/10 ' : '') +
              (stage === 'cancelled' ? 'bg-red-600 text-white' : reached
                ? 'bg-green-700 text-white' : 'border border-gray-300 bg-white text-gray-500')}>
              {stage === 'cancelled' ? '×' : reached ? '✓' : index + 1}
            </span>
            <div>
              <p className={current ? 'font-bold' : reached ? 'font-medium' : 'text-gray-500'}>
                {labels[stage]}
              </p>
              {reached && date && (
                <time className="mt-1 block text-xs text-slate-600" dateTime={date}>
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
  const { user } = useContext(SessionContext)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  async function change(status) {
    if (busy || (status === 'cancelled' && !window.confirm('Cancel this order? This cannot be undone.'))) return
    setBusy(true)
    setActionError('')
    try {
      const { data } = await apiRequest('/orders/' + encodeURIComponent(id) + '/status', {
        method: 'PATCH', body: JSON.stringify({ status, reason }),
      })
      setOrder(data)
    } catch (err) {
      setActionError(err.message || 'Refresh to check the latest status.')
    } finally {
      setRevision(value => value + 1)
      setBusy(false)
    }
  }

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
        if (match && (!complete(match.status) || ['return_requested', 'return_approved'].includes(match.returnStatus) || match.labRefund === 'pending')) timer = setTimeout(load, 15000)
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
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="km-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Order #{order._id.slice(-6).toUpperCase()}</h2>
              <span role="status" className={'rounded-full px-3 py-1 text-sm font-semibold ' +
                (order.status === 'cancelled' ? 'bg-red-50 text-red-800' : 'bg-green-100 text-green-800')}>
                {labels[order.returnStatus || order.status]}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">{order.items.length} {order.items.length === 1 ? 'listing' : 'listings'} · {Number(order.items.reduce((kg, item) => kg + item.quantityKg, 0).toFixed(3))} kg</p>
            <Timeline order={order} />
            {user?.role === 'buyer' && ['placed', 'accepted'].includes(order.status) && (
              <button disabled={busy || loading} onClick={() => change('cancelled')}
                className="mt-6 rounded-xl border border-red-200 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">
                {busy ? 'Cancelling…' : 'Cancel order'}
              </button>
            )}
            {order.pickup && order.status==='packed' && user?.role==='buyer' && <button className="km-button mt-3" disabled={busy}
              onClick={()=>{if(window.confirm('Have you collected all items from this farm?')) change('delivered')}}>Confirm farm pickup</button>}
            {user?.role === 'buyer' && order.status === 'delivered' && !order.returnStatus && (
              <form className="mt-6 border-t border-gray-200 pt-4" onSubmit={event => {
                event.preventDefault()
                change('return_requested')
              }}>
                <label className="font-semibold">Reason for returning this order
                  <textarea required maxLength={300} value={reason} onChange={e => setReason(e.target.value)}
                    className="mt-2 block w-full rounded-lg border border-gray-300 p-3 font-normal" />
                </label>
                <button disabled={busy || !reason.trim()} className="km-button mt-3 disabled:opacity-50">
                  {busy ? 'Submitting…' : 'Request return'}
                </button>
              </form>
            )}
            {order.returnStatus && <p className="mt-4 break-words text-sm">Reason · {order.returnReason}</p>}
            {order.status === 'delivered' && <p className="mt-2 text-sm text-gray-600">Returns are reviewed separately. No automatic refund.</p>}
            {user?.role === 'buyer' && order.status === 'delivered' && !order.sample && !order.testPaymentId &&
              <section className="mt-6 border-t border-green-950/10 pt-5">
                <h3 className="text-lg font-bold">Rate your purchase</h3>
                {order.items.map(item => <OrderReviewItem key={item.product} orderId={order._id} item={item}
                  onChange={review => setOrder(previous => ({ ...previous, items: previous.items.map(row =>
                    row.product === item.product ? { ...row, review } : row) }))} />)}
              </section>}
            {actionError && <p role="alert" className="mt-3 text-red-700">{actionError}</p>}
            {!complete(order.status) && <p className="mt-6 text-sm text-slate-600">Updates every 15 seconds.</p>}
          </section>
          <section className="km-panel [overflow-wrap:anywhere]">
            <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="Orders"/>{order.sample ? 'Sample summary' : 'Order summary'}</h2>
            {order.sample && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm">{order.totalAmount===0?'Free sample':'Sample · Cash on delivery'}{order.sampleNote && <span className="block">Note · {order.sampleNote}</span>}</p>}
            {order.items.map((item, i) => (
              <div key={i} className="flex justify-between gap-4 border-b border-gray-100 py-4">
                <div>
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-sm text-gray-600">{item.quantityKg} kg × {price.format(item.pricePerKg)}</p>
                </div>
                <span>{price.format(item.lineTotal)}</span>
              </div>
            ))}
            <p className="mt-4 flex flex-wrap justify-between gap-2 rounded-xl bg-green-50 p-4 text-lg font-bold text-green-800">
              {order.canUpdateStatus === false ? 'Your subtotal' : 'Order total'}
              <span>{price.format(order.totalAmount)}</span>
            </p>
            {!order.testPaymentId && !order.sample && <p className="mt-3 text-sm">{order.pickup?'Cash at pickup':'Cash on delivery'}</p>}
            {order.testPaymentId && (
              <p className="mt-3 text-sm font-semibold text-amber-800">
                {order.razorpayTestPayment ? 'Razorpay Test · ' + order.razorpayTestPayment : order.labTransaction ? 'UPI Lab · ' + order.labTransaction : 'Local test'} · {order.status === 'cancelled' ? 'Order cancelled' : 'Simulated approval'} · No payment due
                  {order.labRefund && <span className="block mt-1">
                    {order.labRefund === 'confirmed' ? 'Demo refund confirmed' : 'Demo refund pending verification'} · ₹{Number(order.totalAmount).toFixed(2)}
                  </span>}
              </p>
            )}
            <OrderHelp order={order}/>
              <Shipment key={order.shipment?.revision} shipment={order.shipment} />
            <h3 className="mt-6 flex items-center gap-2 border-t border-green-900/10 pt-5 font-semibold"><Icon name="Location"/>{order.pickup?'Pickup contact':'Delivery address'}</h3>
            {order.mobileVerified && <p className="text-xs font-semibold text-green-700">Delivery mobile verified by OTP</p>}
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
    <main className="min-h-screen bg-[#f4f8f5] text-green-950">
      <div className="km-container py-7">
        <Link to="/orders" className="font-semibold text-green-700">← Order history</Link>
        {id ? <TrackingDetails key={id} id={id} /> :
          <p className="mt-6">Select an order from Order history to track it.</p>}
      </div>
    </main>
  )
}
