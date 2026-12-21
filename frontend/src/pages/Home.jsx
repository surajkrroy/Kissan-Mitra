import { Link } from 'react-router-dom'
import { useContext, useEffect, useState } from 'react'
import { apiRequest, SessionContext } from '../services/apiClient'
import { categories } from '../services/categories'
import CropCard from '../components/CropCard'
import { TopProducts, MandiBoard } from '../components/MarketHighlights'

export default function Home() {
  const { user } = useContext(SessionContext)
  const [listings, setListings] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    apiRequest('/products?sort=stock&limit=8', { signal }).then(result => {
      if (!signal.aborted) setListings(Array.isArray(result.data) ? result.data : false)
    }).catch(() => { if (!signal.aborted) setListings(false) })
    return () => controller.abort()
  }, [attempt])

  return <div className="bg-[#f6f8f5] text-[#172d25]">
    <main className="km-container pb-14">
      <div className="flex flex-wrap items-center justify-between gap-4 pt-6">
        <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">Farm marketplace</h1>
        <form role="search" action="/marketplace" className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pl-4 shadow-xs md:w-1/2">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
          <input name="q" aria-label="Search crops or locations" type="search" maxLength={100} placeholder="Search crops or locations" className="min-w-0 flex-1 py-2 text-sm" />
          <button className="km-button min-h-10 rounded-lg px-4 py-2">Search</button>
        </form>
        {(!user || user.role === 'farmer') && <Link className="km-button km-outline hidden lg:inline-flex" to={user ? '/farmer/dashboard' : '/register?role=farmer'}>＋ Sell Your Crops</Link>}
      </div>
      <nav className="my-5 flex gap-2 overflow-x-auto py-1.5" aria-label="Crop categories">
        <Link to="/marketplace" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-green-800 px-5 text-sm font-semibold text-white">
          <svg viewBox="0 0 16 16" fill="currentColor" className="size-4" aria-hidden="true"><path d="M1 1h6v6H1zm8 0h6v6H9zM1 9h6v6H1zm8 0h6v6H9z" /></svg>All crops
        </Link>
        {categories.map(name => <Link key={name} to={'/marketplace?category=' + name} className="flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pr-4 pl-2 text-sm font-semibold hover:border-green-600">
          <img alt="" src={'/crops/' + name.toLowerCase() + '.webp'} className="size-7 rounded-full object-cover" />{name}
        </Link>)}
      </nav>
      <div className="grid gap-5 lg:grid-cols-[1.9fr_1fr]">
        {listings === null ? <p role="status" className="grid min-h-96 place-items-center rounded-3xl bg-green-950 text-white">Loading top products…</p>
          : <TopProducts products={listings ? listings.slice(0, 5) : []} />}
        <MandiBoard />
      </div>
      <section className="mt-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold">Available crops</h2>
          <Link to="/marketplace" className="text-sm font-bold text-green-700 hover:underline">View marketplace →</Link>
        </div>
        {listings?.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {listings.map(product => <CropCard key={product._id} product={product} />)}
        </div> : <div className="rounded-2xl border border-slate-200 bg-white p-6">
          {listings === null ? 'Loading crops…' : listings === false ? <>Could not load listings. <button className="font-bold text-green-800 underline" onClick={() => { setListings(null); setAttempt(n => n + 1) }}>Try again</button></> : 'No crops in stock right now.'}
        </div>}
        <p className="mt-4 text-xs text-slate-600">Illustrative photos appear where a farmer photo is unavailable.</p>
      </section>
    </main>
    <footer className="bg-green-950 text-white">
      <div className="km-container flex flex-wrap items-center justify-between gap-5 py-9">
        <p className="font-bold">Kissan Mitra <span className="ml-2 text-sm font-normal text-green-100">© 2026 · Academic project</span></p>
        <div className="flex flex-wrap gap-5 text-sm">
          {(!user || user.role === 'farmer') && <Link to={user ? '/farmer/dashboard' : '/register?role=farmer'}>Sell Your Crops</Link>}
          <Link to="/about">About</Link>
          <Link to="/marketplace">Marketplace</Link>
          <Link to="/mandi-prices">Mandi Prices</Link>
        </div>
      </div>
    </footer>
  </div>
}
