import { Link } from 'react-router-dom'
import { useContext } from 'react'
import { SessionContext } from '../services/apiClient'
import { categories } from '../services/categories'

const icons = {
  Grains: 'M5 26 22 9M20 11Q18 4 27 3Q28 11 20 11M15 16Q10 13 13 6Q18 10 15 16M15 16Q20 14 25 18Q19 22 15 16M10 21Q3 18 7 11Q12 16 10 21M10 21Q15 20 19 24Q12 28 10 21',
  Vegetables: 'M4 27Q8 8 15 9Q23 10 22 16Q21 22 4 27ZM19 10L21 4M21 11L27 5M22 13L29 12M10 13L14 17M8 19L10 21',
  Fruits: 'M16 10C3 3 1 22 11 27Q13 28 16 26Q20 29 23 26C32 16 25 5 16 10ZM16 10Q14 3 11 3M17 8Q18 2 25 3Q23 9 17 8M10 14Q8 15 9 18',
  Pulses: 'M4 22Q5 6 24 6L28 3Q27 24 7 25L3 28ZM10 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M17 13a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  Spices: 'M3 26Q13 22 15 12Q19 6 25 12Q29 24 3 26ZM16 12Q19 17 25 15M22 10Q23 4 28 4',
  Other: 'M4 13H28L25 26H7ZM8 13L14 5M24 13L18 5M12 17L13 22M20 17L19 22',
}

function Home() {
  const { user } = useContext(SessionContext)
  const sellerPath = user ? '/farmer/dashboard' : '/register?role=farmer'
  const canSell = !user || user.role === 'farmer'
  return (
    <>
      <main>
        <section className="bg-cream">
          <div className="km-container grid items-center gap-8 py-10 md:grid-cols-2 lg:gap-16 lg:py-16">
            <div>
              <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[.16em] text-green-700">
                <span className="h-0.5 w-8 bg-amber-500" /> Farmer marketplace
              </p>
              <h1 className="km-heading mt-5 text-[clamp(2.6rem,5.7vw,5.25rem)] leading-[1.04]">
                Fresh crops.<br /><em className="text-green-700">Direct from<br />the farm.</em>
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-gray-700 lg:text-lg">
                Browse crops listed by farmers, compare prices per kg and order directly from the grower.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/marketplace" className="km-button">Explore Marketplace <span aria-hidden="true">→</span></Link>
                {canSell && <Link to={sellerPath} className="km-button km-outline">Sell Your Crops</Link>}
              </div>
            </div>
            <img src="/fields.svg" width="640" height="470" className="w-full" alt="" />
          </div>
        </section>
        <section className="km-container py-10 sm:py-14">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="km-heading text-3xl sm:text-4xl">Shop by category</h2>
            <Link to="/marketplace" className="text-sm font-semibold text-green-700 hover:underline">View all crops →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {categories.map(name => (
              <Link key={name} to={'/marketplace?category=' + name}
                className="flex flex-col items-center gap-3 rounded-2xl border border-green-900/15 py-5 font-semibold text-green-900 transition-colors hover:border-green-700 hover:bg-green-50">
                <svg aria-hidden="true" viewBox="0 0 32 32" className="size-9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icons[name]} />
                </svg>
                {name}
              </Link>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-green-100 p-6 sm:p-9">
            <div>
              <h2 className="km-heading text-3xl">Mandi prices · मंडी भाव</h2>
              <p className="mt-2 text-green-900">Compare wholesale prices by market, crop and arrival date.</p>
            </div>
            <Link className="km-button" to="/mandi-prices">Check mandi prices →</Link>
          </div>
        </section>
      </main>
      <footer className="bg-green-950 text-white">
        <div className="km-container flex flex-wrap items-center justify-between gap-5 py-9">
          <p className="font-bold">Kissan Mitra <span className="ml-2 text-sm font-normal text-green-100">© 2026 · Academic project</span></p>
          <div className="flex flex-wrap gap-5 text-sm">
            <Link to="/about">About</Link>
            <Link to="/marketplace">Marketplace</Link>
            <Link to="/mandi-prices">Mandi Prices</Link>
          </div>
        </div>
      </footer>
    </>
  )
}

export default Home
