import { Link, useNavigate } from 'react-router-dom'
import { useContext, useEffect, useState } from 'react'
import { apiRequest, SessionContext } from '../services/apiClient'
import { categories } from '../services/categories'
import Icon from '../components/Icon'
import { TopProducts, MandiBoard } from '../components/MarketHighlights'

export default function Home() {
  const { user, openSetup } = useContext(SessionContext)
  const navigate = useNavigate()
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
    <main>
      <section className="km-hero">
        <div className="km-container py-10 lg:py-12">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.15em] text-green-700"><Icon name="Leaf" />Direct from Indian farms</p>
          <h1 className="mt-4 text-4xl leading-[1.08] font-bold tracking-tight text-green-950 sm:text-5xl lg:text-6xl">Fresh crops, <br /><span className="text-green-700">straight from farmers.</span></h1>
          <p className="mt-4 max-w-md text-sm text-green-950 sm:text-base">Compare mandi prices and buy directly from growers.</p>
          <form role="search" className="km-search" onSubmit={e => {
            e.preventDefault()
            navigate('/marketplace?' + new URLSearchParams(new FormData(e.currentTarget)))
          }}>
            <label><Icon name="Search" /><input name="q" aria-label="Search crops" type="search" maxLength={100} placeholder="Search rice, tomato, wheat…" /></label>
            <label><Icon name="Location" /><input name="location" maxLength={80} aria-label="Farm location" placeholder="Farm location" /></label>
            <button className="km-button">Search</button>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold text-green-900">
            <Link to="/marketplace" className="km-button">Browse crops →</Link>
            <Link to="/marketplace#nearby" className="km-button km-outline bg-white/80"><Icon name="Location" />Nearby crops</Link>
            {(!user || user.role === 'buyer') && <button onClick={openSetup} className="flex min-h-11 items-center gap-2 underline underline-offset-4"><Icon name="Mobile"/>Mobile &amp; location</button>}
            {(!user || user.role === 'farmer') && <Link to={user ? '/farmer/dashboard' : '/register?role=farmer'} className="km-button km-outline bg-white/80">Sell Your Crops</Link>}
          </div>
        </div>
      </section>
      <div className="km-container pt-5 pb-10">
        <MandiBoard />
        {listings?.length ? <TopProducts products={listings} /> : <div className="my-6 rounded-xl border border-green-900/10 bg-white p-5">
          {listings === null ? 'Loading crops…' : listings === false ? <>Could not load listings. <button className="font-bold text-green-800 underline" onClick={() => { setListings(null); setAttempt(n => n + 1) }}>Try again</button></> : 'No crops in stock right now.'}
        </div>}
        <h2 className="mb-4 text-xl font-bold">Browse by category</h2>
        <nav className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label="Crop categories">
          {categories.map(name => <Link key={name} to={'/marketplace?category=' + name} className="flex items-center gap-2 rounded-xl border border-green-900/10 bg-white p-2 text-sm font-semibold hover:border-green-600">
            <img alt="" src={'/crops/' + name.toLowerCase() + '.webp'} className="size-9 rounded-lg object-cover" />{name}
          </Link>)}
        </nav>
        <section className="mt-9 rounded-2xl bg-white p-6 text-center">
          <h2 className="text-xl font-bold">How Kissan Mitra works</h2>
          <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {[['Leaf', 'Farmers list crops'], ['Search', 'Compare prices'], ['Cart', 'Place your order'], ['Orders', 'Track delivery']].map(([icon, label]) =>
              <div key={icon} className="text-sm font-semibold"><span className="mx-auto mb-2 grid size-11 place-items-center rounded-full bg-green-100 text-green-800"><Icon name={icon} /></span>{label}</div>)}
          </div>
        </section>
      </div>
    </main>
    <footer className="bg-green-950 text-white">
      <div className="km-container flex flex-wrap items-center justify-between gap-5 py-9">
        <p className="font-bold">Kissan Mitra <span className="ml-2 text-sm font-normal text-green-100">Farmers directly to buyers</span></p>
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
