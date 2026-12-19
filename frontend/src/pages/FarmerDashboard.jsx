
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { orderApi, productApi } from '../services/apiClient'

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

const nextAction = {
  placed: ['accepted', 'Accept order'],
  accepted: ['packed', 'Mark packed'],
  packed: ['shipped', 'Mark shipped'],
  shipped: ['delivered', 'Mark delivered'],
}

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

function FarmerOrders({ onStockChange }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [view, setView] = useState('All')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    orderApi.mine()
      .then(({ data }) => { if (active) setOrders(data) })
      .catch(err => { if (active) setError(err.message || 'Orders load nahi ho paaye.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reload])

  function refresh() {
    setLoading(true)
    setError('')
    setMessage('')
    setReload(value => value + 1)
  }

  async function update(order, status) {
    const id = order._id
    const label = '#' + id.slice(-6)
    if (status === 'cancelled' &&
        !window.confirm('Cancel order ' + label + '? Stock will be restored.')) return

    setBusy(id)
    setError('')
    setMessage('')
    try {
      const { data } = await orderApi.updateStatus(id, status)
      setOrders(current => current.map(row => row._id === id
        ? { ...row, status: data.status, statusHistory: data.statusHistory }
        : row))
      setMessage('Order ' + label + ' ' + data.status + '.')
      if (data.status === 'cancelled') await onStockChange()
    } catch (err) {
      if (err.status === 409) {
        refresh()
        setError('Order update nahi hua. Latest status check karein.')
        await onStockChange()
      } else {
        setError(err.message || 'Order update nahi hua. Refresh karke dekhein.')
      }
    } finally {
      setBusy('')
    }
  }

  const open = orders.filter(order => nextAction[order.status])
  const visible = view === 'Open' ? open : view === 'Closed'
    ? orders.filter(order => !nextAction[order.status]) : orders

  return (
    <section className="mt-6" aria-label="Farm orders">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Customer orders</h2>
        <button onClick={refresh} disabled={loading || !!busy}
          className="rounded-lg border border-green-700 px-4 py-2 text-sm font-semibold text-green-800 disabled:opacity-50">
          Refresh
        </button>
      </div>
      <div className="my-4 flex gap-2">
        {['All', 'Open', 'Closed'].map((name, i) => (
          <button key={name} aria-pressed={view === name} onClick={() => setView(name)}
            className="rounded-full border border-gray-200 bg-white px-3 py-2 text-sm font-medium aria-pressed:border-green-800 aria-pressed:bg-green-800 aria-pressed:text-white">
            {name} {[orders.length, open.length, orders.length - open.length][i]}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {message && <p role="status" className="mb-3 text-green-800">{message}</p>}
      {loading ? <p role="status">Loading orders…</p> : !visible.length && !error
        ? <p className="rounded-xl bg-white p-6">No orders in this view.</p>
        : visible.map(order => {
          const action = nextAction[order.status]
          const readOnly = order.canUpdateStatus === false
          return (
            <article key={order._id} className="mb-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">Order #{order._id.slice(-6)}</h3>
                <span className={'rounded-full px-3 py-1 text-sm font-semibold capitalize ' +
                  (order.status === 'cancelled' ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800')}>
                  {order.status}
                </span>
              </div>
              <p className="mt-1 text-sm text-gray-600">
                {order.buyer?.name || 'Buyer'} · {new Date(order.createdAt).toLocaleString('en-IN')}
              </p>
              <ul className="my-4 space-y-2 border-y border-gray-100 py-3">
                {order.items.map(item => (
                  <li key={item.product} className="flex justify-between gap-3">
                    <span>{item.name} · {item.quantityKg} kg × {money.format(item.pricePerKg)}</span>
                    <span>{money.format(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <p className="font-bold">{readOnly ? 'Your subtotal' : 'Total'} {money.format(order.totalAmount)}</p>
              <p className="mt-2 text-sm text-gray-700">Delivery · {order.deliveryAddress}</p>
              {readOnly ? <p className="mt-3 text-sm text-amber-900">Mixed order · Only an admin can change its status.</p>
                : action && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button disabled={!!busy} onClick={() => update(order, action[0])}
                      className="rounded-lg bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800 disabled:opacity-50">
                      {busy === order._id ? 'Updating…' : action[1]}
                    </button>
                    {['placed', 'accepted'].includes(order.status) && (
                      <button disabled={!!busy} onClick={() => update(order, 'cancelled')}
                        className="rounded-lg border border-red-200 px-4 py-2 font-semibold text-red-700 disabled:opacity-50">
                        Cancel order
                      </button>
                    )}
                  </div>
                )}
            </article>
          )
        })}
    </section>
  )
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

  let user = null
  try {
    user = JSON.parse(localStorage.getItem('km_user') || 'null')
  } catch {
    user = null
  }

  async function loadProducts() {
    setLoading(true)
    setError('')

    try {
      const result = await productApi.mine({ limit: 50 })
      setProducts(result.data || [])
    } catch (err) {
      setError(err.message || 'Products load nahi ho paaye.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProducts()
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
        harvestDate: form.harvestDate || undefined,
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

  if (!user || user.role !== 'farmer') {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <main className="mx-auto max-w-3xl px-6 py-16">
          <h1 className="text-2xl font-bold text-red-700">
            Farmer account required
          </h1>
          <p className="mt-3 text-gray-600">
            Product manage karne ke liye Farmer account se login karein.
          </p>
          <Link
            to="/login"
            className="mt-5 inline-block rounded-lg bg-green-700 px-5 py-3 text-white"
          >
            Login
          </Link>
        </main>
      </div>
    )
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
        {showOrders && <FarmerOrders onStockChange={loadProducts} />}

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
