
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { productApi } from '../services/apiClient'

function Marketplace() {
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    productApi
      .list()
      .then((response) => {
        if (active) setProducts(response.data || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Products load nahi ho sake.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const filteredCrops = products.filter((product) => {
    const matchesSearch =
      product.name?.toLowerCase().includes(search.toLowerCase()) ||
      product.location?.toLowerCase().includes(search.toLowerCase())

    const matchesCategory =
      category === 'All' || product.category === category

    return matchesSearch && matchesCategory
  })

  return (
    <div className="min-h-screen bg-gray-50">
      <section className="bg-green-700 text-white">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <h1 className="text-4xl font-bold md:text-5xl">Marketplace</h1>
          <p className="mt-3 text-lg text-green-100">
            Buy fresh crops directly from farmers.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-4 rounded-2xl bg-white p-6 shadow-sm md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-2 block text-sm font-semibold">
              Search Crops
            </label>
            <input
              type="text"
              placeholder="Search rice, wheat, potato..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:ring-2 focus:ring-green-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3"
            >
              <option value="All">All Categories</option>
              <option value="Grains">Grains</option>
              <option value="Vegetables">Vegetables</option>
              <option value="Fruits">Fruits</option>
              <option value="Pulses">Pulses</option>
              <option value="Spices">Spices</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-16">
        <div className="mb-6">
          <h2 className="text-2xl font-bold">Available Crops</h2>
          <p className="mt-1 text-gray-500">
            {filteredCrops.length} crops available
          </p>
        </div>

        {loading ? (
          <p className="py-10 text-center">Products load ho rahe hain...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center">
            <p className="text-red-600">{error}</p>
          </div>
        ) : filteredCrops.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredCrops.map((product) => (
              <article
                key={product._id}
                className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-lg"
              >
                <div className="flex h-44 items-center justify-center bg-green-50">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-7xl">🌾</span>
                  )}
                </div>

                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xl font-bold">{product.name}</h3>
                    <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-700">
                      {product.category}
                    </span>
                  </div>

                  <p className="mt-4 text-2xl font-bold text-green-700">
                    ₹{Number(product.pricePerKg).toFixed(2)} / kg
                  </p>

                  <div className="mt-3 flex justify-between text-sm">
                    <span className="text-gray-500">Available</span>
                    <span className="font-semibold">
                      {product.quantityKg} kg
                    </span>
                  </div>

                  <div className="mt-4 border-t border-gray-100 pt-4">
                    <p className="font-semibold text-gray-800">
                      Farmer: {product.farmer?.name || 'Registered Farmer'}
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                      Location: {product.location}
                    </p>
                  </div>

                  <div className="mt-5">
                    <Link
                      to={`/product/${product._id}`}
                      className="block rounded-lg border border-green-600 px-3 py-2 text-center font-semibold text-green-700 hover:bg-green-50"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-12 text-center">
            <h3 className="text-2xl font-bold">No crops found</h3>
            <p className="mt-2 text-gray-500">
              Active products nahi mile. Search ya category filter check karo.
            </p>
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
