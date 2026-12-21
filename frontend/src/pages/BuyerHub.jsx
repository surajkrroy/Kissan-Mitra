import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SessionContext, orderApi, productApi } from '../services/apiClient'
import { savedIds, toggleSaved } from '../services/favorites'
import CropCard from '../components/CropCard'

function Saved({ id }) {
  const [ids, setIds] = useState(() => savedIds(id))
  const [items, setItems] = useState({})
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
      catch { return [key, null] }
    })).then(rows => { if (active) setItems(prev => ({ ...prev, ...Object.fromEntries(rows) })) })
    return () => { active = false }
  }, [ids, items, limit])
  return <>
    <h1 className="text-3xl font-bold">My favorites</h1>
    <p className="mt-2 text-slate-600">{ids.length} crops saved on this browser. Prices and stock refresh when you open this page.</p>
    <div className="my-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {ids.slice(0, limit).map(key => items[key] ? <CropCard key={key} product={items[key]} /> :
        <div key={key} className="rounded-xl bg-white p-5">{key in items ? <>Listing unavailable. <button onClick={() => toggleSaved(id, key)} className="underline">Remove</button></> : 'Checking listing…'}</div>)}
    </div>
    {ids.length > limit && <button onClick={() => setLimit(limit + 8)} className="mr-3 underline">Show more</button>}
    <Link to="/marketplace" className="km-button">Browse marketplace →</Link>
  </>
}

export default function BuyerHub({ favorites }) {
  const { user } = useContext(SessionContext)
  const [orders, setOrders] = useState(null)
  useEffect(() => {
    if (favorites) return
    let active = true
    orderApi.mine().then(response => { if (active) setOrders(response.data) })
      .catch(() => { if (active) setOrders(false) })
    return () => { active = false }
  }, [favorites])
  const rows = orders || []
  const active = rows.filter(row => !['cancelled', 'delivered'].includes(row.status))
  return <main className="km-container min-h-screen bg-green-50/50 py-8 text-green-950">
    {favorites ? <Saved id={user.id} /> : <>
      <section className="km-welcome rounded-2xl p-7">
        <p className="text-sm font-semibold">Buyer dashboard</p>
        <h1 className="my-3 max-w-[70%] text-3xl font-bold wrap-anywhere">Welcome, {user.name}</h1>
        <Link to="/marketplace" className="km-button">Explore marketplace →</Link>
      </section>
      <div className="my-6 grid gap-4 sm:grid-cols-3">
        {[['My orders', orders ? rows.length : '—', '/orders'], ['In progress', orders ? active.length : '—', '/orders'], ['Saved crops', savedIds(user.id).length, '/favorites']].map(([label, value, path]) =>
          <Link key={label} to={path} className="rounded-2xl border border-green-900/10 bg-white p-5 text-sm shadow-xs">{label}<strong className="mt-2 block text-3xl">{value}</strong></Link>)}
      </div>
      <section className="rounded-2xl border border-green-900/10 bg-white p-5">
        <h2 className="mb-4 text-xl font-bold">Recent orders</h2>
        {rows.length ? rows.slice(0, 5).map(order => <Link key={order._id} to={'/order-tracking?id=' + order._id}
          className="flex flex-wrap items-center gap-4 border-t border-slate-100 py-4 text-sm">
          <strong className="min-w-0 flex-1 truncate">{order.sample && 'Sample · '}{order.items.map(item => item.name).join(', ')}</strong>
          <span>₹{order.totalAmount}</span><span className="rounded-full bg-green-50 px-3 py-1 capitalize">{(order.returnStatus || order.status).replaceAll('_', ' ')}</span>
          <span className="font-bold text-green-700">Track →</span></Link>) : orders === false ? 'Could not load orders.' : orders ? 'Your first order will appear here.' : 'Loading orders…'}
      </section>
    </>}
  </main>
}
