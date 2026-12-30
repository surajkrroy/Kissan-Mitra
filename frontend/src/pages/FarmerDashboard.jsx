import { validMandiName } from '../../../backend/src/modules/catalogue/trade.mjs'
import TradeEditor from '../components/TradeEditor'
import { floorFor, perKg, validateTrade } from '../services/trade'
import { newRates } from '../services/trade'
import { FarmerReview } from '../components/FarmerReview'
import { DeliveryEditor } from '../components/Delivery'
import AreaPicker from '../components/AreaPicker'
import { categories } from '../services/categories'
import { useContext, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import OrderManager from '../components/OrderManager'
import FarmOverview from '../components/FarmOverview'
import { CropImage } from '../components/CropCard'
import { SessionContext, productApi } from '../services/apiClient'

const initialForm = {
  name: '',
  description: '',
  category: 'Grains',
  samples:{mode:'off',maxKg:1}, pricePerKg: '', trade:newRates('Grains'),
  quantityKg: '',
  location: '',
  farmArea: null,
  paymentMode: 'both', delivery: null,
  harvestDate: '',
  imageUrl: '',
}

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
  const [params] = useSearchParams()
  const view = params.get('view')
  if (view === 'orders') return <div className="min-h-screen bg-[#f4f8f6]">
    <Navbar />
    <main className="km-container py-5"><OrderManager key={params.get('order')} initialSearch={params.get('order') || ''} /></main>
  </div>
  return <FarmWorkspace key={view === 'edit' ? 'listings' : view || 'overview'} />
}

function FarmWorkspace() {
  const { user } = useContext(SessionContext)
  const [params, setParams] = useSearchParams()
  const view = params.get('view') || 'overview'
  const [query, setQuery] = useState('')
  const [threshold, setThreshold] = useState('10')
  const [status, setStatus] = useState('all')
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

  const needsApproval = user.verification && user.verification.enforced !== false && user.verification.status !== 'approved'
  const adding = view === 'add'
  useEffect(() => {
    if (adding) return
    let active = true
    fetchListings()
      .then(data => { if (active) setProducts(data) })
      .catch(err => { if (active) setError(err.message || 'Products load nahi ho paaye.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [adding])

  function handleChange(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
      ...(event.target.name==='category' && current.trade && {trade:{...current.trade,mandi:null,threshold:floorFor(event.target.value)}}),
      ...(event.target.name==='name' && current.trade?.mandi && {trade:{...current.trade,mandi:null}}),
      ...(event.target.name === 'location' && { farmArea: null }),
    }))
  }

  function startEdit(product) {
    setEditingId(product._id)
    setError('')
    setMessage('')

    setForm({
      samples:product.samples || {mode:'paid',maxKg:10}, trade: product.trade,
      expectedUpdatedAt: product.updatedAt,
      name: product.name || '',
      description: product.description || '',
      category: product.category || 'Other',
      pricePerKg: String(product.pricePerKg ?? ''),
      quantityKg: String(product.quantityKg ?? ''),
      location: product.location || '',
      farmArea: product.farmArea || null,
      pickupKg:product.pickupKg ?? null, delivery:product.delivery || null, paymentMode:product.paymentMode || 'both',
      harvestDate: product.harvestDate
        ? String(product.harvestDate).slice(0, 10)
        : '',
      imageUrl: product.imageUrl || '',
    })

    setParams({ view: 'edit' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setParams({ view: 'listings' }, { replace: true })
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
      const issue=form.trade && validateTrade(form.trade,form.category)
      if(issue) throw new Error(issue)
      const payload = {
        ...form,
        pricePerKg: form.trade ? perKg(form.trade.retail,form.trade.unitKg) : Number(form.pricePerKg),
        quantityKg: Number(form.quantityKg),
        harvestDate: form.harvestDate || (editingId ? null : undefined),
      }

      const result = editingId
        ? await productApi.update(editingId, payload)
        : await productApi.create(payload)

      if (adding) {
        setParams({ view: 'listings' }, { replace: true })
        return
      }

      setMessage(
        result.message ||
          'Product updated successfully.'
      )

      setEditingId(null)
      setForm(initialForm)
      setStatus('all')
      setQuery('')
      setParams({ view: 'listings' }, { replace: true })
      await loadProducts()
    } catch (err) {
      if (editingId && err.status === 409) {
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
        expectedUpdatedAt: product.updatedAt,
      })

      if (adding) {
        setParams({ view: 'listings' }, { replace: true })
        return
      }

      setMessage(
        result.message ||
          (nextStatus === 'hidden'
            ? 'Product hidden successfully.'
            : 'Product reactivated successfully.')
      )

      await loadProducts()
    } catch (err) {
      if (err.status === 409) await loadProducts()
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

  const matches = (row, value) => {
    if (value === 'low stock') return row.status === 'active' && row.quantityKg > 0 && row.quantityKg <= Number(threshold)
    if (value === 'no area') return !row.farmArea
    return value === 'all' || row.status === value
  }
  const rows = products.filter(row => matches(row, status) &&
    [row.name, row.category, row.location].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))
  const showForm = view === 'add' || (view === 'edit' && editingId)
  const preview = { ...form, imageUrl: /^https:\/\//i.test(form.imageUrl) ? form.imageUrl : '' }

  return (
    <div className="min-h-screen bg-[#f4f8f6] text-green-950">
      <Navbar />
      <main className="km-container py-7">
        <FarmerReview />
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
        {message && <p role="status" className="mb-4 rounded-xl bg-green-100 p-4">{message}</p>}
        {showForm && needsApproval ? <Link className="km-button km-outline" to="?view=listings">View my listings</Link> : showForm ? (
          <div className="grid items-start gap-5 xl:grid-cols-[1.8fr_1fr]">
        <form
          onSubmit={handleSubmit}
          className="grid min-w-0 gap-4 rounded-2xl bg-white p-6 shadow-sm sm:grid-cols-2"
        >
          <h2 className="text-xl font-bold sm:col-span-2">
            {editingId ? 'Edit crop' : 'Add new crop'}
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
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Category *
            <select
              required
              name="category"
              value={form.category}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>

          <fieldset className="col-span-full grid gap-4 rounded-2xl border border-green-900/15 p-4 sm:grid-cols-2">
            <legend className="px-2 font-semibold">Crop samples</legend>
            <label>Availability
              <select className="mt-1 block w-full rounded-lg border p-3" value={form.samples.mode}
                onChange={e=>setForm({...form,samples:{...form.samples,mode:e.target.value}})}>
                <option value="off">No samples</option>
                <option value="paid">Retail price · cash on delivery</option>
                <option value="free">Free sample</option>
              </select>
            </label>
            {form.samples.mode!=='off' && <label>Maximum per request (kg)
              <input className="mt-1 block w-full rounded-lg border p-3" type="number" required min="1" max="10" step="1" value={form.samples.maxKg}
                onChange={e=>setForm({...form,samples:{...form.samples,maxKg:e.target.value===''?'':Number(e.target.value)}})}/>
            </label>}
            {form.samples.mode!=='off' && <p className="col-span-full text-sm">Samples start at 1 kg and use your stock and delivery range. Paid samples require COD. Online-only crops cannot accept paid samples. Prepayment-only stores block all samples.</p>}
          </fieldset>
          {form.trade ? <TradeEditor form={form} setForm={setForm}/> : <>
          <button type="button" className="km-button km-outline" onClick={()=>setForm({...form,trade:{...newRates(form.category),retail:Number(form.pricePerKg)}})}>Enable wholesale pricing</button>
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
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </label></>}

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
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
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
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </label>

          <div className="rounded-xl bg-green-50/60 p-4 sm:col-span-2">
            <h3 className="mb-1 font-semibold">Nearby discovery</h3>
            <AreaPicker key={form.location} farm disabled={saving} point={form.farmArea}
              onChange={farmArea => setForm(current => ({ ...current, farmArea }))} />
            <p className="mt-2 text-xs text-slate-600">Changing the city clears the attached area.</p>
          </div>
          <DeliveryEditor form={form} setForm={setForm} />
          <label className="text-sm font-medium sm:col-span-2">
            Description
            <textarea
              maxLength={2000}
              name="description"
              value={form.description}
              onChange={handleChange}
              rows={3}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </label>

          <label className="text-sm font-medium">
            Harvest date (optional)
            <input
              type="date"
              name="harvestDate"
              value={form.harvestDate}
              onChange={handleChange}
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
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
              className="mt-1 w-full rounded-lg border border-slate-300 p-3"
            />
          </label>

          <div className="flex flex-wrap gap-3 sm:col-span-2">
            <button type="submit" disabled={saving} className="km-button">{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Publish crop'}</button>
            <button type="button" onClick={cancelEdit} disabled={saving} className="km-button km-outline">Cancel</button>
          </div>
        </form>
        <aside className="min-w-0 rounded-2xl border border-green-900/10 bg-white p-5 shadow-xs">
          <h2 className="text-lg font-bold">Listing preview</h2>
          <CropImage key={preview.imageUrl} product={preview} className="my-4 aspect-video w-full rounded-xl object-cover" />
          <h3 className="mt-3 text-xl font-bold wrap-anywhere">{form.name || 'Crop name'}</h3>
          <p className="mt-1 text-sm text-slate-600 wrap-anywhere">{form.category} · {form.location || 'Farm location'}</p>
          <p className="mt-4 text-xl font-bold text-green-700">₹{(form.trade ? perKg(form.trade.retail,form.trade.unitKg) : form.pricePerKg) || '—'} / kg</p>
          <p className="mt-2 text-sm">{form.quantityKg || '—'} kg available</p>
          {form.harvestDate && <p className="text-sm">Harvest · {form.harvestDate}</p>}
          <p className="mt-3 text-sm wrap-anywhere">{form.description}</p>
          <Link to={validMandiName(form.name.trim()) ? '/mandi-prices?'+new URLSearchParams({commodity:form.name.trim(),...form.trade?.mandi}) : '/mandi-prices'} target="_blank" rel="noopener" className="mt-5 block text-sm font-semibold text-green-700">Compare mandi prices ↗</Link>
        </aside>
        </div>
        ) : view === 'listings' || view === 'edit' ? (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-3xl font-bold">My listings</h1>
              {!needsApproval && <Link to="?view=add" className="km-button">＋ Add new crop</Link>}
            </div>
            <div className="my-5 flex flex-wrap items-center gap-2">
              {['all', 'active', 'low stock', 'sold_out', 'hidden', 'no area'].map(key =>
                <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)}
                  className="rounded-xl bg-white px-4 py-3 text-sm font-semibold capitalize aria-pressed:bg-green-800 aria-pressed:text-white">
                  {needsApproval && key === 'active' ? 'Awaiting approval' : key.replace('_',' ')} ({products.filter(row => matches(row, key)).length})
                </button>)}
              <input className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-sm sm:ml-auto" type="search"
                aria-label="Search listings" placeholder="Crop, category or location" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            {status === 'low stock' && <label className="mb-5 flex flex-wrap items-center gap-3 text-sm font-semibold">
              {needsApproval ? 'Show listings awaiting approval at or below (kg)' : 'Show active listings at or below (kg)'}
              <input type="number" min="0" step="0.01" value={threshold} onChange={e => setThreshold(e.target.value)}
                className="w-28 rounded-lg border border-slate-200 bg-white p-2" />
            </label>}
            {loading ? <p>Loading listings…</p> : !rows.length ? <p>No matching crops.</p> :
              <div className="grid gap-3">
                {rows.map(product => <article key={product._id} className="flex min-w-0 flex-wrap items-center gap-4 rounded-2xl border border-green-900/10 bg-white p-4">
                  <CropImage product={product} className="size-20 rounded-xl object-cover sm:w-28" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold wrap-anywhere">{product.name}</h3>
                    <p className="text-sm text-slate-600 wrap-anywhere">{product.category} · {product.location}</p>
                    <p className="mt-1 text-sm font-semibold text-green-700">₹{product.pricePerKg}/kg · {product.quantityKg} kg</p>
                    <p className="text-xs capitalize">{needsApproval && product.status === 'active' ? 'Awaiting approval' : product.status.replace('_',' ')} · {product.farmArea ? 'Nearby enabled' : 'No farm area'}</p>
                    {product.harvestDate && <p className="text-xs">Harvest · {String(product.harvestDate).slice(0,10)}</p>}
                    {product.description && <p className="mt-1 line-clamp-2 text-sm wrap-anywhere">{product.description}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(product)}
                      disabled={needsApproval || actionId !== null || saving || loading}
                      className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleVisibility(product)}
                      disabled={(needsApproval && product.status === 'hidden') || actionId !== null || saving || loading}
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
                      disabled={actionId !== null || saving || loading}
                      className="rounded-lg bg-red-100 px-3 py-2 text-sm font-semibold text-red-800 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>)}
              </div>}
          </section>
        ) : loading ? <p>Loading dashboard…</p> : error ? <button onClick={loadProducts} className="km-button">Retry</button> :
          <FarmOverview products={products} name={user.name} needsApproval={needsApproval} />}
      </main>
    </div>
  )
}
