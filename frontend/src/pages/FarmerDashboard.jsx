
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import OrderManager from '../components/OrderManager'
import { productApi } from '../services/apiClient'

const initialForm = {
  name: '',
  description: '',
  category: 'Grains',
  pricePerKg: '',
  quantityKg: '',
  location: '',
  harvestDate: '',
  imageUrl: '',
}

const categories = [
  'Grains',
  'Vegetables',
  'Fruits',
  'Pulses',
  'Spices',
  'Other',
]

async function fetchListings() {
  const first = await productApi.mine({ limit: 50 })
  const listings = [...first.data]
  for (let page = 2; page <= first.pagination.pages; page += 1) {
    const response = await productApi.mine({ page, limit: 50 })
    listings.push(...response.data)
  }
  return listings
}

export default function FarmerDashboard() {
  const [showOrders, setShowOrders] = useState(false)
  const [form, setForm] = useState(initialForm)
  const [products, setProducts] = useState([])
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [actionId, setActionId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function loadProducts() {
    setLoading(true)
    setError('')

    try {
      setProducts(await fetchListings())
    } catch (err) {
      setError(err.message || 'Products load nahi ho paaye.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchListings()
      .then(data => { if (active) setProducts(data) })
      .catch(err => { if (active) setError(err.message || 'Products load nahi ho paaye.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function handleChange(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }))
  }

  function startEdit(product) {
    setEditingId(product._id)
    setError('')
    setMessage('')

    setForm({
      expectedUpdatedAt: product.updatedAt,
      name: product.name || '',
      description: product.description || '',
      category: product.category || 'Other',
      pricePerKg: String(product.pricePerKg ?? ''),
      quantityKg: String(product.quantityKg ?? ''),
      location: product.location || '',
      harvestDate: product.harvestDate
        ? String(product.harvestDate).slice(0, 10)
        : '',
      imageUrl: product.imageUrl || '',
    })

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(initialForm)
    setError('')
    setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setSaving(true)

    try {
      const payload = {
        ...form,
        pricePerKg: Number(form.pricePerKg),
        quantityKg: Number(form.quantityKg),
        harvestDate: form.harvestDate || (editingId ? null : undefined),
      }

      const result = editingId
        ? await productApi.update(editingId, payload)
        : await productApi.create(payload)

      setMessage(
        result.message ||
          (editingId ? 'Product updated successfully.' : 'Product listed successfully.')
      )

      setEditingId(null)
      setForm(initialForm)
      await loadProducts()
    } catch (err) {
      if (err.status === 409) {
        cancelEdit()
        await loadProducts()
      }
      setError(err.message || 'Product save nahi ho paaya.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleVisibility(product) {
    const nextStatus = product.status === 'hidden' ? 'active' : 'hidden'
    const action = nextStatus === 'hidden' ? 'hide' : 'reactivate'

    if (!window.confirm(`Kya aap is product ko ${action} karna chahte hain?`)) {
      return
    }

    setActionId(product._id)
    setError('')
    setMessage('')

    try {
      const result = await productApi.update(product._id, {
        status: nextStatus,
      })

      setMessage(
        result.message ||
          (nextStatus === 'hidden'
            ? 'Product hidden successfully.'
            : 'Product reactivated successfully.')
      )

      await loadProducts()
    } catch (err) {
      setError(err.message || 'Product status update nahi ho paaya.')
    } finally {
      setActionId(null)
    }
  }

  async function deleteProduct(product) {
    const confirmed = window.confirm(
      `Kya aap "${product.name}" ko permanently delete karna chahte hain?`
    )

    if (!confirmed) return

    setActionId(product._id)
    setError('')
    setMessage('')

    try {
      const result = await productApi.remove(product._id)

      if (editingId === product._id) {
        cancelEdit()
      }

      setMessage(result.message || 'Product deleted successfully.')
      await loadProducts()
    } catch (err) {
      setError(err.message || 'Product delete nahi ho paaya.')
    } finally {
      setActionId(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-bold text-green-800">
          Farmer Dashboard
        </h1>
        <p className="mt-2 text-gray-600">
          Apni fasal ki listings aur orders manage karein.
        </p>

        <div className="mt-6 flex gap-6 border-b border-gray-200">
          {['Products', 'Orders'].map(name => (
            <button key={name} aria-pressed={showOrders === (name === 'Orders')}
              onClick={() => setShowOrders(name === 'Orders')}
              className="border-b-2 border-transparent px-1 pb-3 font-semibold text-gray-600 aria-pressed:border-green-700 aria-pressed:text-green-800">
              {name}
            </button>
          ))}
        </div>
        {showOrders && <OrderManager onStockChange={loadProducts} />}

        <div hidden={showOrders}>
        <form
          onSubmit={handleSubmit}
          className="mt-8 grid gap-4 rounded-2xl bg-white p-6 shadow-sm sm:grid-cols-2"
        >
          <h2 className="text-xl font-bold sm:col-span-2">
            {editingId ? 'Edit Product' : 'List New Product'}
          </h2>

          <label className="text-sm font-medium">
            Crop name *
            <input
              required
              minLength={2}
              maxLength={100}
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Wheat"
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Category *
            <select
              required
              name="category"
              value={form.category}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border p-3"
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium">
            Price per kg (₹) *
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              name="pricePerKg"
              value={form.pricePerKg}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Available quantity (kg) *
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              name="quantityKg"
              value={form.quantityKg}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium sm:col-span-2">
            Farm location / city *
            <input
              required
              maxLength={160}
              name="location"
              value={form.location}
              onChange={handleChange}
              placeholder="e.g. Giridih, Jharkhand"
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium sm:col-span-2">
            Description
            <textarea
              maxLength={2000}
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Harvest date (optional)
            <input
              type="date"
              name="harvestDate"
              value={form.harvestDate}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Image URL (optional)
            <input
              type="url"
              name="imageUrl"
              value={form.imageUrl}
              onChange={handleChange}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border p-3"
            />
          </label>

          {error && (
            <p role="alert" className="text-sm text-red-700 sm:col-span-2">
              {error}
            </p>
          )}

          {message && (
            <p role="status" className="text-sm text-green-700 sm:col-span-2">
              {message}
            </p>
          )}

          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-green-700 px-5 py-3 font-semibold text-white disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Save Changes'
                  : 'List Product'}
            </button>

            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="rounded-lg border px-5 py-3 font-semibold"
              >
                Cancel
              </button>
            )}
          </div>
        </form>

        <section className="mt-10">
          <h2 className="text-2xl font-bold text-gray-900">
            My Product Listings
          </h2>
          <p className="mt-1 text-gray-600">
            Total listings: {products.length}
          </p>

          {loading ? (
            <p className="mt-4 text-gray-600">Loading products...</p>
          ) : products.length === 0 ? (
            <p className="mt-4 rounded-xl bg-white p-6 text-gray-600">
              Abhi koi product listed nahi hai.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product._id}
                  className="rounded-xl bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-bold">{product.name}</h3>
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        product.status === 'hidden'
                          ? 'bg-gray-200 text-gray-700'
                          : product.status === 'sold_out'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {product.status || 'active'}
                    </span>
                  </div>

                  <p className="mt-1 text-sm text-gray-600">
                    {product.category} · {product.location}
                  </p>
                  <p className="mt-3 font-semibold text-green-700">
                    ₹{product.pricePerKg}/kg
                  </p>
                  <p className="text-sm text-gray-600">
                    Available: {product.quantityKg} kg
                  </p>

                  {product.description && (
                    <p className="mt-2 line-clamp-3 text-sm text-gray-600">
                      {product.description}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(product)}
                      disabled={actionId !== null || saving}
                      className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleVisibility(product)}
                      disabled={actionId !== null || saving}
                      className="rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50"
                    >
                      {actionId === product._id
                        ? 'Please wait...'
                        : product.status === 'hidden'
                          ? 'Reactivate'
                          : 'Hide'}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteProduct(product)}
                      disabled={actionId !== null || saving}
                      className="rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <Link
            to="/marketplace"
            className="mt-6 inline-block font-semibold text-green-700 underline"
          >
            View public marketplace
          </Link>
        </section>
        </div>
      </main>
    </div>
  )
}
