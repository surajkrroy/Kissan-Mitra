import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SessionContext, productApi } from '../services/apiClient'
import { savedIds, toggleSaved } from '../services/favorites'
import Icon from '../components/Icon'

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

export default function BuyerHub() {
  const { user } = useContext(SessionContext)
  return <main className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      <Saved key={user.id} id={user.id} />
    </div>
  </main>
}
