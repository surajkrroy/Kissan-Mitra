
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import CropCard from '../components/CropCard'
import { productApi } from '../services/apiClient'
import { categories } from '../services/categories'

function Marketplace() {
  const [products, setProducts] = useState([])
  const [params, setParams] = useSearchParams()
  const search = params.get('q') || ''
  const location = params.get('location') || ''
  const sort = params.get('sort') || ''
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
    setPage(1)
  }
  const selected = params.get('category')
  const category = categories.includes(selected) ? selected : 'All'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ pages: 0, total: 0 })

  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const result = await productApi.list({
          page, location, sort, q: search.trim(), ...(category === 'All' ? {} : { category }),
        })
        if (!active) return
        if (!Array.isArray(result?.data) || !Number.isInteger(result?.pagination?.pages)) {
          throw new Error("Unable to load listings. Please try again.")
        }
        setProducts(result.data)
        setPagination(result.pagination)
        if (page > 1 && page > result.pagination.pages) setPage(1)
      } catch (err) {
        if (active) setError(err.message || 'Products load nahi ho sake.')
      } finally {
        if (active) setLoading(false)
      }
    }, search ? 250 : 0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [page, category, search, location, sort])

  return (
    <div className="min-h-screen bg-gray-50">
      <section className="bg-green-50 text-green-950">
        <div className="mx-auto max-w-7xl px-6 py-8">
          <h1 className="text-3xl font-bold md:text-4xl">Marketplace</h1>
          <p className="mt-3 text-base text-green-800">
            Buy fresh crops directly from farmers.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-4 rounded-2xl bg-white p-6 shadow-sm md:grid-cols-4">
          <div>
            <label htmlFor="search" className="mb-2 block text-sm font-semibold">
              Search Crops
            </label>
            <input id="search"
              type="search" maxLength={100}
              placeholder="Search rice, wheat, potato..."
              value={search}
              onChange={(e) => { change('q', e.target.value) }}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>

          <label className="font-semibold">Farm location
            <input value={location} type="search" maxLength={80} placeholder="City or village" onChange={e => change('location', e.target.value)}
              className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-3 font-normal" />
          </label>
          <div>
            <label htmlFor="category" className="mb-2 block text-sm font-semibold">
              Category
            </label>
            <select id="category"
              value={category}
              onChange={(e) => { change('category', e.target.value === 'All' ? '' : e.target.value) }}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            >
              <option value="All">All Categories</option>
              {categories.map(name => <option key={name}>{name}</option>)}
            </select>
          </div>
          <label className="font-semibold">Sort by
            <select value={sort} onChange={e => change('sort', e.target.value)}
              className="mt-2 block w-full rounded-lg border border-gray-300 px-4 py-3 font-normal">
              <option value="">Newest first</option>
              <option value="stock">Most stock</option>
              <option value="price-low">Price · low to high</option>
              <option value="price-high">Price · high to low</option>
            </select>
          </label>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-16">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">Available Crops</h2>
          <p className="mt-1 text-gray-500">
            {pagination.total} crops available
          </p>
        </div>

        {loading ? (
          <p className="py-10 text-center">Products load ho rahe hain...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center">
            <p className="text-red-600">{error}</p>
          </div>
        ) : products.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map(product => <CropCard key={product._id} product={product} />)}
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-12 text-center">
            <h3 className="text-2xl font-bold">No crops found</h3>
            <p className="mt-2 text-gray-500">
              Active products nahi mile. Search ya category filter check karo.
            </p>
          </div>
        )}
        {!error && pagination.pages > 1 && (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <button disabled={loading || page === 1} onClick={() => setPage(page - 1)}
              className="rounded-lg border px-4 py-2 text-green-800 disabled:opacity-40">Previous</button>
            <span aria-live="polite">Page {page} of {pagination.pages}</span>
            <button disabled={loading || page >= pagination.pages} onClick={() => setPage(page + 1)}
              className="rounded-lg border px-4 py-2 text-green-800 disabled:opacity-40">Next</button>
          </div>
        )}
      </section>

      <footer className="bg-gray-900 py-8 text-white">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <h2 className="text-xl font-bold text-green-400">Kissan Mitra</h2>
          <p className="mt-2 text-gray-400">
            Connecting farmers directly with buyers.
          </p>
          <p className="mt-5 text-sm text-gray-500">
            © 2026 Kissan Mitra. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default Marketplace
