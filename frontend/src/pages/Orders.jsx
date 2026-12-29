import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import OrderManager from '../components/OrderManager'
import { orderApi, SessionContext } from '../services/apiClient'
import { labels, statusColor } from '../services/orderLabels'
import { currency } from '../services/purchases'

const tabs = ['All', 'In progress', 'Delivered', 'Returns', 'Cancelled']
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

function category(order) {
  if (order.returnStatus) return 'Returns'
  if (order.status === 'cancelled') return 'Cancelled'
  if (order.status === 'delivered') return 'Delivered'
  return 'In progress'
}

function OrderCard({ order }) {
  const status = order.returnStatus || order.status
  const amount = currency.format(order.totalAmount)
  const test = order.razorpayTestPayment ? 'Razorpay Test · ' + order.razorpayTestPayment
    : order.labTransaction ? 'UPI Lab · ' + order.labTransaction : 'Local test'
  return <article className="km-panel wrap-anywhere">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-50 text-green-800">
          <Icon name={order.returnStatus ? 'Returns' : order.sample ? 'Leaf' : 'Orders'} />
        </span>
        <div>
          <h2 className="font-bold">{order.sample ? 'Sample' : 'Order'} #{order._id.slice(-6).toUpperCase()}</h2>
          {order.createdAt && <time className="text-sm text-slate-600" dateTime={order.createdAt}>{date.format(new Date(order.createdAt))}</time>}
        </div>
      </div>
      <span className={'rounded-full px-3 py-1 text-sm font-semibold ' + statusColor(status)}>{labels[status] || status}</span>
    </header>
    <ul className="my-4 divide-y divide-slate-100 border-y border-slate-100">
      {order.items.map((item, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-4">
        <div className="min-w-0 flex-1 basis-40">
          <strong>{item.name}</strong>
          <p className="text-sm text-slate-600">{item.quantityKg} kg × {currency.format(item.pricePerKg)} / kg</p>
        </div>
        <span className="font-medium tabular-nums">{currency.format(item.lineTotal)}</span>
      </li>)}
    </ul>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">Order total</p>
        <strong className="text-xl tabular-nums">{amount}</strong>
      </div>
      <Link to={'/order-tracking?id=' + order._id} className="km-button">
        {order.status === 'delivered' && !order.testPaymentId && !order.sample ? 'View & review' : 'Track Order'}
      </Link>
    </div>
    {order.testPaymentId && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      {test} · {order.status === 'cancelled' ? 'Order cancelled' : 'Simulated approval'} · No payment due
      {order.labRefund && <span className="mt-1 block">
        {order.labRefund === 'confirmed' ? 'Demo refund confirmed' : 'Demo refund pending verification'} · {amount}
      </span>}
    </p>}
    <details className="mt-4 text-sm text-slate-600">
      <summary className="cursor-pointer font-semibold text-green-700">{order.pickup?'Farm pickup':'Delivery address'}{!order.testPaymentId && (order.sample && order.totalAmount===0?' · Free sample':order.pickup?' · Cash at pickup':' · Cash on delivery')}</summary>
      <p className="mt-2 whitespace-pre-line">{order.deliveryAddress}</p>
    </details>
  </article>
}

function OrderList({ samples }) {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [tab, setTab] = useState('All')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(10)

  useEffect(() => {
    let active = true
    orderApi.mine()
      .then(({ data }) => { if (active) setOrders(data) })
      .catch(() => { if (active) setError('Could not load orders. Check your connection and refresh.') })
    return () => { active = false }
  }, [revision])

  const rows = (orders || []).filter(order => !samples || order.sample)
  const term = query.trim().toLowerCase().replace(/^#/, '')
  const found = rows.filter(order => order._id.includes(term) || order.items.some(item => item.name.toLowerCase().includes(term)))
  const counts = { All: found.length }
  for (const row of found) counts[category(row)] = (counts[category(row)] || 0) + 1
  const shown = tab === 'All' ? found : found.filter(row => category(row) === tab)

  function refresh() {
    setOrders(null)
    setError('')
    setRevision(n => n + 1)
  }

  return <main className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{samples ? 'My samples' : 'Order history'}</h1>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-green-950/15 bg-white px-3 text-sm">
            <Icon name="Search" />
            <input aria-label="Search orders" type="search" placeholder="Order ID or crop" className="min-w-0 flex-1"
              value={query} onChange={e => { setQuery(e.target.value); setLimit(10) }} />
          </label>
          <button onClick={refresh} disabled={!orders && !error} className="km-button km-outline">Refresh</button>
        </div>
      </header>
      {error ? <p className="km-panel text-red-700" role="alert">{error}</p>
        : !orders ? <p role="status">Loading orders…</p>
          : !rows.length ? <section className="km-panel text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-green-50"><Icon name="Orders"/></span>
            <h2 className="mt-4 text-xl font-bold">{samples ? 'No samples yet' : 'No orders yet'}</h2>
            <p className="mt-2 text-slate-600">{samples ? 'Open a crop and select Request sample.' : 'Orders will appear here once placed.'}</p>
            <Link to="/marketplace" className="km-button mt-6">Explore Marketplace →</Link>
          </section> : <>
            <div className="mb-5 flex flex-wrap gap-2">
              {tabs.map(label => <button key={label} aria-pressed={tab === label}
                onClick={() => { setTab(label); setLimit(10) }}
                className="rounded-full border border-green-950/10 bg-white px-4 py-2 text-sm font-semibold hover:bg-green-50 aria-pressed:bg-green-800 aria-pressed:text-white">
                {label} <span className="ml-1">{counts[label] || 0}</span>
              </button>)}
            </div>
            {!shown.length && <div className="km-panel">No matching orders.
              <button className="ml-2 font-semibold underline" onClick={() => { setTab('All'); setQuery('') }}>Clear filters</button>
            </div>}
            <div className="grid items-start gap-4 xl:grid-cols-2">
              {shown.slice(0, limit).map(order => <OrderCard key={order._id} order={order} />)}
            </div>
            {shown.length > limit && <button className="km-button km-outline mt-5" onClick={() => setLimit(limit + 10)}>Show more</button>}
          </>}
    </div>
  </main>
}

export default function Orders({ samples = false }) {
  const { user } = useContext(SessionContext)
  if (user.role === 'farmer') return <main className="km-container py-5"><OrderManager samples /></main>
  return <OrderList key={String(samples)} samples={samples} />
}
