import { Shipment, ShipmentEditor } from './Shipment'
import { OrderReviewItem } from './CustomerReviews'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { orderApi } from '../services/apiClient'

const nextAction = {
  return_requested: ['return_approved', 'Approve return'],
  return_approved: ['returned', 'Confirm goods received'],
  placed: ['accepted', 'Accept order'],
  accepted: ['packed', 'Mark packed'],
  packed: ['shipped', 'Mark shipped'],
  shipped: ['delivered', 'Mark delivered'],
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export default function OrderManager({ onStockChange, admin = false, onUpdate, samples = false, initialSearch = '' }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [view, setView] = useState('All')
  const [search, setSearch] = useState(initialSearch)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    orderApi.mine()
      .then(({ data }) => { if (active) setOrders(samples ? data.filter(row => row.sample) : data) })
      .catch(err => { if (active) setError(err.message || 'Orders load nahi ho paaye.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload, samples])

  function refresh() {
    setLoading(true)
    setError('')
    setMessage('')
    setReload(value => value + 1)
  }

  async function update(order, status, shipment) {
    const id = order._id
    const label = '#' + id.slice(-6)
    if (status === 'cancelled' &&
        !window.confirm('Cancel order ' + label + '? Stock will be restored.')) return

    if (status === 'returned' && !window.confirm('Have you received the returned goods?')) return
    if (status === 'return_rejected' && !window.confirm('Decline this return request?')) return
    setBusy(id)
    setError('')
    setMessage('')
    try {
      const { data } = await orderApi.updateStatus(id, status, shipment)
      setOrders(current => current.map(row => row._id === id
        ? { ...row, shipment: data.shipment, status: data.status, returnStatus: data.returnStatus, statusHistory: data.statusHistory }
        : row))
      setMessage('Order ' + label + ' ' + (data.returnStatus || data.status).replaceAll('_', ' ') + '.')
      onUpdate?.()
      if (data.status === 'cancelled') await onStockChange?.()
    } catch (err) {
      if (err.status === 409) {
        refresh()
        setError('Order update nahi hua. Latest status check karein.')
        await onStockChange?.()
      } else {
        setError(err.message || 'Order update nahi hua. Refresh karke dekhein.')
      }
    } finally {
      setBusy('')
    }
  }

  const open = orders.filter(order => nextAction[order.returnStatus || order.status])
  const groups = {
    All: orders,
    Open: open,
    'To accept': orders.filter(order => order.status === 'placed'),
    'To ship': orders.filter(order => ['accepted', 'packed'].includes(order.status)),
    Shipped: orders.filter(order => order.status === 'shipped'),
    Returns: orders.filter(order => order.returnStatus),
    Closed: orders.filter(order => !nextAction[order.returnStatus || order.status]),
  }
  const filtered = groups[view]

  const query = search.trim().toLowerCase()
  const visible = !query ? filtered : filtered.filter(order =>
    [order._id, '#' + order._id.slice(-6), order.buyer?.name, ...order.items.map(item => item.name)]
      .some(value => value?.toLowerCase().includes(query)))

  return (
    <section className="mt-6" aria-label={admin ? "Marketplace orders" : "Farm orders"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-green-950">{samples ? 'Sample requests' : 'Customer orders'}</h2>
        <button onClick={refresh} disabled={loading || !!busy}
          className="rounded-lg border border-green-700 px-4 py-2 text-sm font-semibold text-green-800 disabled:opacity-50">
          Refresh
        </button>
      </div>
        <input type="search" aria-label="Search orders" placeholder="Order ID, buyer or crop"
          maxLength={80} value={search} onChange={event => setSearch(event.target.value)}
          className="mt-4 w-full rounded-lg border border-gray-300 bg-white px-4 py-2" />
      <div className="my-4 flex flex-wrap gap-2">
        {Object.keys(groups).map(name => (
          <button key={name} aria-pressed={view === name} onClick={() => setView(name)}
            className="rounded-full border border-gray-200 bg-white px-3 py-2 text-sm font-medium aria-pressed:border-green-800 aria-pressed:bg-green-800 aria-pressed:text-white">
            {name} {groups[name].length}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {message && <p role="status" className="mb-3 text-green-800">{message}</p>}
      {loading ? <p role="status">Loading orders…</p> : !visible.length && !error
        ? <p className="rounded-xl bg-white p-6">No orders in this view.</p>
        : visible.map(order => {
          const action = nextAction[order.returnStatus || order.status]
          const readOnly = order.canUpdateStatus === false
          return (
            <article key={order._id} className="mb-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">{order.sample ? 'Sample' : 'Order'} #{order._id.slice(-6)}</h3>
                <span className={'rounded-full px-3 py-1 text-sm font-semibold capitalize ' +
                  (order.status === 'cancelled' ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800')}>
                  {(order.returnStatus || order.status).replaceAll('_', ' ')}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-600">
                {order.buyer?.name || 'Buyer'} · {new Date(order.createdAt).toLocaleString('en-IN')}
              </p>
              <ul className="my-4 space-y-2 border-y border-gray-100 py-3">
                {order.items.map(item => (
                  <li key={item.product} className="flex justify-between gap-3">
                    <span>{item.name} · {item.quantityKg} kg × {money.format(item.pricePerKg)}</span>
                    <span>{money.format(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              {admin && order.items.filter(item => item.review).map(item =>
                <OrderReviewItem key={item.product} orderId={order._id} item={item} admin
                  onChange={review => setOrders(rows => rows.map(row => row._id !== order._id ? row :
                    { ...row, items: row.items.map(crop => crop.product === item.product ? { ...crop, review } : crop) }))} />)}
              {order.sample && <p className="mb-3 rounded-xl bg-green-50 p-3 text-sm">Sample · Cash on delivery{order.sampleNote && <span className="block">Buyer note · {order.sampleNote}</span>}</p>}
              {order.testPaymentId && (
                <p className="mt-3 text-sm font-semibold text-amber-800">
                  {order.razorpayTestPayment ? 'Razorpay Test · ' + order.razorpayTestPayment : order.labTransaction ? 'UPI Lab · ' + order.labTransaction : 'Local test'} · {order.status === 'cancelled' ? 'Order cancelled' : 'Simulated approval'} · No payment due
                  {order.labRefund && <span className="block mt-1">
                    {order.labRefund === 'confirmed' ? 'Demo refund confirmed' : 'Demo refund pending verification'} · ₹{Number(order.totalAmount).toFixed(2)}
                  </span>}
                </p>
              )}
              <p className="font-bold">{readOnly ? 'Your subtotal' : 'Total'} {money.format(order.totalAmount)}</p>
              <p className="mt-2 text-sm text-gray-700">Delivery · {order.deliveryAddress}</p>
              {order.mobileVerified && <p className="text-xs font-semibold text-green-700">Delivery mobile verified by OTP</p>}
              <Shipment key={order.shipment?.revision} shipment={order.shipment} />
              {!readOnly && ['packed','shipped'].includes(order.status) && <ShipmentEditor
                key={order.status + (order.shipment?.revision || 0)} order={order} busy={!!busy}
                onSave={shipment => update(order, 'shipped', shipment)} />}
              {admin && <Link to={'/order-tracking?id=' + order._id}
                className="mt-3 inline-block font-semibold text-green-800 underline">View timeline</Link>}
              {order.returnStatus && <p className="mt-3 break-words text-sm">Reason · {order.returnReason}. Refund and restocking are separate.</p>}
              {readOnly ? <p className="mt-3 text-sm text-amber-900">Mixed order · Only an admin can change its status.</p>
                : action && order.status !== 'packed' && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button disabled={!!busy} onClick={() => update(order, action[0])}
                      className="rounded-lg bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800 disabled:opacity-50">
                      {busy === order._id ? 'Updating…' : order.sample && order.status === 'placed' ? 'Accept sample' : action[1]}
                    </button>
                    {order.returnStatus === 'return_requested' && (
                      <button disabled={!!busy} onClick={() => update(order, 'return_rejected')}
                        className="rounded-lg border border-red-200 px-4 py-2 font-semibold text-red-700">Decline return</button>
                    )}
                    {['placed', 'accepted'].includes(order.status) && (
                      <button disabled={!!busy} onClick={() => update(order, 'cancelled')}
                        className="rounded-lg border border-red-200 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">
                        {order.sample && order.status === 'placed' ? 'Decline sample' : 'Cancel order'}
                      </button>
                    )}
                  </div>
                )}
            </article>
          )
        })}
    </section>
  )
}
