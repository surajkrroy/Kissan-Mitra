import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SessionContext, orderApi, productApi } from '../services/apiClient'
import { savedIds, toggleSaved } from '../services/favorites'
import Icon from '../components/Icon'
import { currency, purchases } from '../services/purchases'
import CropCard from '../components/CropCard'

function Saved({ id }) {
  const [ids, setIds] = useState(() => savedIds(id))
  const [items, setItems] = useState({})
  const [query, setQuery] = useState('')
  const [seller, setSeller] = useState('')
  const [limit, setLimit] = useState(8)
  useEffect(() => {
    const sync = () => setIds(savedIds(id))
    window.addEventListener('km-favorites', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('km-favorites', sync)
      window.removeEventListener('storage', sync)
    }
  }, [id])
  useEffect(() => {
    let active = true
    const missing = ids.slice(0, limit).filter(key => !(key in items))
    if (missing.length) Promise.all(missing.map(async key => {
      try { return [key, (await productApi.get(key)).data || null] }
      catch (error) { return [key, error.status === 404 ? null : false] }
    })).then(rows => { if (active) setItems(prev => ({ ...prev, ...Object.fromEntries(rows) })) })
    return () => { active = false }
  }, [ids, items, limit])
  const visible = ids.slice(0, limit)
  const farmers = new Map()
  for (const key of visible) {
    const farmer = items[key]?.farmer
    if (farmer?._id) farmers.set(farmer._id, farmer.name)
  }
  const selected = farmers.has(seller) ? seller : ''
  const matches = visible.filter(key => {
    const item = items[key]
    return (!selected || item?.farmer?._id === selected) &&
      [item?.name, item?.farmer?.name, item?.location].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  })
  return <>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl font-bold">My favorites</h1>
        <p className="mt-2 text-sm text-slate-600">{ids.length} saved in this browser · Stock and prices refresh on opening.</p></div>
      <Link to="/marketplace" className="km-button">Browse marketplace →</Link>
    </div>
    {ids.length > 0 && <div className="my-6 flex flex-wrap gap-3">
      <label className="flex min-w-0 flex-auto items-center gap-3 rounded-xl border border-green-900/20 bg-white px-4 py-3">
        <Icon name="Search" /><input className="min-w-0 flex-1" type="search" aria-label="Search loaded favorites"
          placeholder="Search loaded favorites" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <select className="max-w-full rounded-xl border border-green-900/20 bg-white px-4 py-3" aria-label="Filter by farmer"
        value={selected} onChange={e => setSeller(e.target.value)}>
        <option value="">All farmers</option>
        {[...farmers].map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </div>}
    {!matches.length && <p className="km-panel my-6">{ids.length ? 'No matches in the loaded listings.' : 'Select the heart on a crop to keep it here.'}</p>}
    <div className="my-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {matches.map(key => items[key] ? <CropCard key={key} product={items[key]} /> :
        <div key={key} className="km-panel">{key in items ? <>
          {items[key] === false ? <button className="underline" onClick={() => {
            const next = { ...items }
            delete next[key]
            setItems(next)
          }}>Could not load. Retry</button> : 'Listing unavailable.'}
          <button onClick={() => toggleSaved(id, key)} className="ml-3 underline">Remove</button>
        </> : 'Checking listing…'}</div>)}
    </div>
    {ids.length > limit && <button onClick={() => setLimit(limit + 8)} className="km-button km-outline">Show more ({ids.length - limit})</button>}
  </>
}

const dayLabel = date => date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function Breakdown({ report }) {
  const { trend, crops, kg } = report
  const peak = Math.max(...trend.map(d => d.paise), 1)
  return <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
    <section className="km-panel">
      <h2 className="text-lg font-bold">Daily order value</h2>
      <p className="mt-1 text-sm text-slate-600">By delivery date · IST · Peak {currency.format(peak / 100)}</p>
      <div aria-hidden="true" className="mt-6 flex h-40 items-end gap-px border-b border-green-900/20 bg-[repeating-linear-gradient(#edf2ef_0_1px,transparent_1px_25%)]">
        {trend.map(d => <div key={d.date.getTime()} className="flex h-full flex-1 items-end justify-center">
          <div title={dayLabel(d.date) + ' · ' + currency.format(d.paise / 100)}
            className="w-4/5 max-w-10 rounded-t-md bg-emerald-700 hover:bg-green-950"
            style={{ height: d.paise / peak * 100 + '%', minHeight: d.paise ? 4 : 0 }} />
        </div>)}
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-600">
        <span>{dayLabel(trend[0].date)}</span><span>{dayLabel(trend.at(-1).date)}</span>
      </div>
      <details className="mt-5 text-sm"><summary className="cursor-pointer font-semibold">Delivery dates and amounts</summary>
        {trend.filter(d => d.paise).map(d => <div key={d.date.getTime()} className="mt-2 flex justify-between">
          {dayLabel(d.date)}<strong>{currency.format(d.paise / 100)}</strong></div>)}
      </details>
    </section>
    <section className="km-panel">
      <h2 className="text-lg font-bold">Crops by weight</h2>
      <p className="mt-1 text-sm text-slate-600">Share of total quantity</p>
      <div className="max-h-64 overflow-auto">
        {crops.map(crop => <div className="mt-5" key={crop.name}>
          <div className="flex justify-between gap-3 text-sm font-semibold"><span className="truncate">{crop.name}</span>
            <span className="shrink-0">{crop.grams / 1000} kg</span></div>
          <div className="mt-2 h-2 rounded-full bg-green-50"><div className="h-full rounded-full bg-emerald-600" style={{ width: crop.grams / (kg * 10) + '%' }} /></div>
        </div>)}
      </div>
    </section>
  </div>
}

function Activity({ rows, analytics, id }) {
  const [days, setDays] = useState(30)
  const report = purchases(rows, days)
  const active = rows.filter(row => !['cancelled', 'delivered'].includes(row.status))
  const metrics = analytics ? [
    ['Delivered value', currency.format(report.value), 'Mandi Prices'],
    ['Deliveries', report.count, 'Orders'],
    ['Quantity', report.kg + ' kg', 'Leaf'],
    ['Farmers', report.farms, 'Marketplace'],
  ] : [
    ['All orders', rows.length, 'Orders', '/orders'],
    ['In progress', active.length, 'Cart', '/orders'],
    ['Saved crops', savedIds(id).length, 'Favorites', '/favorites'],
    ['30-day deliveries', report.count, 'Mandi Prices', '/buyer/analytics'],
  ]
  return <>
    {analytics && <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-bold">Purchase analytics</h1>
      <div className="flex rounded-xl border border-green-900/10 bg-white p-1">
        {[7, 30, 90].map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}
          className="rounded-lg px-3 py-2 text-sm font-semibold aria-pressed:bg-green-800 aria-pressed:text-white">{n} days</button>)}
      </div>
    </div>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {metrics.map(([label, value, icon, path], i) => {
        const Tile = path ? Link : 'div'
        return <Tile key={label} {...(path && { to: path })} className="km-panel group relative p-4 transition-colors [&[href]]:hover:border-green-500">
          <div className={'mb-4 grid size-10 place-items-center rounded-xl ' + ['bg-green-100 text-green-800', 'bg-amber-100 text-amber-900', 'bg-rose-100 text-rose-800', 'bg-sky-100 text-sky-900'][i]}><Icon name={icon} /></div>
          {path && <span className="absolute top-4 right-4 text-green-700 group-hover:text-green-950"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11" /></svg></span>}
          <p className="text-sm font-medium text-slate-600">{label}</p>
          <strong className="mt-1 block text-2xl tracking-tight tabular-nums wrap-anywhere">{value}</strong>
        </Tile>
      })}
    </div>
    {analytics ? <>
      {report.count ? <Breakdown report={report} /> : <div className="km-panel">
        <h2 className="mb-2 text-lg font-bold">No eligible deliveries in the last {days} days</h2>
        <Link to="/orders" className="font-semibold text-green-700">View all orders →</Link>
      </div>}
      <p className="text-sm leading-6 text-slate-600">Order value uses recorded delivery dates and includes crop samples. Test payments and pending, approved or completed returns are excluded. These totals do not confirm payment.</p>
    </> : <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
      <section className="km-panel">
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Recent orders</h2>
          <Link to="/orders" className="text-sm font-semibold text-green-700">View all →</Link></div>
        {!rows.length && <p>Your first order will appear here.</p>}
        {rows.slice(0, 5).map(order => <Link key={order._id} to={'/order-tracking?id=' + order._id}
          className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-4 text-sm hover:bg-green-50">
          <div className="min-w-0 flex-auto basis-32"><strong className="block truncate">{order.items.map(item => item.name).join(', ')}</strong>
            <span className="text-xs text-slate-600">#{order._id.slice(-6).toUpperCase()} {order.sample && '· Sample'} {order.testPaymentId && '· Test payment'}</span></div>
          <span>{currency.format(order.totalAmount)}</span>
          <span className="rounded-full bg-green-50 px-3 py-1 capitalize">{(order.returnStatus || order.status).replaceAll('_', ' ')}</span>
          <span className="font-bold text-green-700">Track →</span></Link>)}
      </section>
      <section className="km-panel">
        <h2 className="mb-4 text-xl font-bold">Buying tools</h2>
        {[['Mandi Prices', 'Compare mandi prices', '/mandi-prices'], ['Leaf', 'Crop samples', '/samples'], ['Dashboard', 'Purchase analytics', '/buyer/analytics']].map(([icon, label, path]) =>
          <Link className="flex items-center gap-3 border-t border-green-900/10 py-4 text-sm font-semibold hover:text-emerald-700" key={path} to={path}>
            <Icon name={icon} />{label}<span className="ml-auto">→</span></Link>)}
      </section>
    </div>}
  </>
}

function Overview({ user, analytics }) {
  const [orders, setOrders] = useState(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    orderApi.mine().then(response => { if (active) setOrders(response.data) })
      .catch(() => { if (active) setOrders(false) })
    return () => { active = false }
  }, [retry, analytics])
  return <div className="grid grid-cols-1 gap-5">
    {!analytics && <section className="km-buyer rounded-3xl p-6 text-white sm:p-9">
      <p className="text-xs font-semibold tracking-widest text-lime-200 uppercase">Buyer dashboard</p>
      <h1 className="mt-3 mb-6 max-w-[75%] text-3xl font-semibold wrap-anywhere sm:text-4xl">Welcome, {user.name}</h1>
      <Link to="/marketplace" className="km-button bg-lime-200 text-green-950 hover:bg-lime-100">Explore marketplace →</Link>
    </section>}
    {orders === false ? <div className="km-panel" role="alert">Could not load orders. <button className="underline" onClick={() => { setOrders(null); setRetry(retry + 1) }}>Retry</button></div>
      : orders ? <Activity rows={orders} analytics={analytics} id={user.id} /> : <p role="status">Loading orders…</p>}
  </div>
}

export default function BuyerHub({ favorites, analytics }) {
  const { user } = useContext(SessionContext)
  return <main className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      {favorites ? <Saved key={user.id} id={user.id} /> : <Overview key={user.id} user={user} analytics={analytics} />}
    </div>
  </main>
}
