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

  return <div className="bg-[#f7f9f6] text-[#172d25]">
    <main>
      <div className="km-container pt-4 sm:pt-6">
      <section className="km-hero">
        <div className="relative px-5 py-7 sm:px-9 sm:py-10 lg:px-12 lg:py-12">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.15em] text-lime-200"><Icon name="Leaf" />Indian farm marketplace</p>
          <h1 className="mt-4 max-w-2xl text-[clamp(2rem,5vw,4.25rem)] leading-[1.04] font-semibold tracking-[-.045em] text-white">Fresh crops.<br /><span className="font-display font-normal italic text-lime-200">Direct from farms.</span></h1>
          <p className="mt-4 max-w-sm text-sm text-green-50 sm:text-base">Find nearby growers and compare their prices with mandi rates.</p>
          <form role="search" className="km-search" onSubmit={e => {
            e.preventDefault()
            navigate('/marketplace?' + new URLSearchParams(new FormData(e.currentTarget)))
          }}>
            <label><Icon name="Search" /><input name="q" aria-label="Search crops" type="search" maxLength={100} placeholder="Search rice, tomato, wheat…" /></label>
            <label><Icon name="Location" /><input name="location" maxLength={80} aria-label="Farm location" placeholder="Farm location" /></label>
            <button className="km-button">Find crops →</button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-semibold text-white">

            <Link to="/marketplace#nearby" className="km-hero-link"><Icon name="Location" />Nearby crops</Link>
            {(!user || user.role === 'buyer') && <button onClick={openSetup} className="km-hero-link"><Icon name="Mobile"/>Mobile &amp; location</button>}
            {(!user || user.role === 'farmer') && <Link to={user ? '/farmer/dashboard' : '/register?role=farmer'} className="km-hero-link">Sell your crops</Link>}
          </div>
        </div>
      </section>
      </div>
      <div className="km-container pb-10">
        <h2 className="sr-only">Browse by category</h2>
        <nav className="mt-5 flex gap-3 overflow-x-auto pb-2 lg:grid lg:grid-cols-6" aria-label="Crop categories">
          {categories.map(name => <Link key={name} to={'/marketplace?category=' + name} className="flex shrink-0 items-center gap-2 rounded-full border border-green-900/10 bg-white p-1.5 pr-4 text-sm font-semibold transition hover:border-green-600 hover:bg-green-50">
            <img alt="" src={'/crops/' + name.toLowerCase() + '.webp'} className="size-9 rounded-full object-cover" />{name}
          </Link>)}
        </nav>
        {listings?.length ? <TopProducts products={listings} /> : <div className="my-6 rounded-xl border border-green-900/10 bg-white p-5">
          {listings === null ? 'Loading crops…' : listings === false ? <>Could not load listings. <button className="font-bold text-green-800 underline" onClick={() => { setListings(null); setAttempt(n => n + 1) }}>Try again</button></> : 'No crops in stock right now.'}
        </div>}
        <div className="mb-7"><MandiBoard /></div>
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
          {(!user || user.role === 'farmer') && <Link to={user ? '/farmer/dashboard' : '/register?role=farmer'}>Sell your crops</Link>}
          <Link to="/about">About</Link>
          <Link to="/marketplace">Marketplace</Link>
          <Link to="/mandi-prices">Mandi Prices</Link>
        </div>
      </div>
    </footer>
  </div>
}
