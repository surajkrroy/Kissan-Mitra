import { ReviewQueue } from '../components/FarmerReview'
import { SessionContext } from '../services/apiClient'
import { useContext, useEffect, useState } from 'react'
import OrderManager from '../components/OrderManager'
import { apiRequest, productApi } from '../services/apiClient'

const metrics = [
  ['openOrders', 'Open orders'],
  ['listings', 'Active listings'],
  ['farmers', 'Farmers'],
  ['buyers', 'Buyers'],
]
const filters = {
  accounts: ['buyer', 'farmer', 'admin'],
  listings: ['active', 'hidden', 'sold_out'],
}
const button = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-green-800 hover:bg-green-50 disabled:opacity-40'

function Overview({ revision }) {
  const [counts, setCounts] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/admin/overview', { signal: controller.signal })
      .then(({ data }) => {
        setCounts(data)
        setFailed(false)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [revision])

  if (failed) return <p role="alert" className="mt-5">Totals unavailable. Refresh to retry.</p>
  return (
    <dl className="mt-6 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
      {metrics.map(([key, label]) => (
        <div key={key} className="border-l border-green-700 pl-4 first:border-0 first:pl-0 max-sm:odd:border-0 max-sm:odd:pl-0">
          <dt className="text-sm text-green-100">{label}</dt>
          <dd className="mt-1 text-3xl font-bold tabular-nums">{counts?.[key]?.toLocaleString('en-IN') ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

function Directory({ type, onUpdate }) {
  const listings = type === 'listings'
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const params = new URLSearchParams({ q: search.trim(), page, filter }).toString()

  useEffect(() => {
    const controller = new AbortController()
    if (busy) return
    const timer = setTimeout(async () => {
      try {
        const response = await apiRequest('/admin/' + type + '?' + params, { signal: controller.signal })
        if (controller.signal.aborted) return
        if (page > 1 && page > response.pagination.pages) {
          setPage(page - 1)
          return
        }
        setResult(response)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message || 'Unable to load records.')
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [params, page, type, busy])

  function reset() {
    setResult(null)
    setError('')
    setMessage('')
  }

  async function toggle(row) {
    const hide = row.status !== 'hidden'
    if (!window.confirm((hide ? 'Hide ' : 'Restore ') + row.name + ' by ' +
      (row.farmer?.name || 'this farmer') + '?')) return
    setBusy(row._id)
    setMessage('')
    setError('')
    try {
      const { data } = await productApi.update(row._id, {
        status: hide ? 'hidden' : 'active',
        expectedUpdatedAt: row.updatedAt,
      })
      setMessage(row.name + ' is now ' + data.status.replace('_', ' ') + '.')
      onUpdate()
    } catch (err) {
      setError(err.message || 'Unable to update listing.')
    } finally {
      setResult(null)
      setBusy('')
    }
  }

  return (
    <section className="mt-6" aria-label={listings ? 'Product listings' : 'Account directory'}>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Search directory" maxLength={80} value={search}
          placeholder={listings ? 'Search crop or location' : 'Search by name'}
          className="min-w-0 flex-1 basis-56 rounded-lg border border-gray-300 bg-white px-4 py-2"
          onChange={event => { reset(); setSearch(event.target.value); setPage(1) }} />
        <select aria-label={listings ? 'Listing status' : 'Account role'} value={filter}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 capitalize"
          onChange={event => { reset(); setFilter(event.target.value); setPage(1) }}>
          <option value="">{listings ? 'All statuses' : 'All roles'}</option>
          {filters[type].map(value => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}
        </select>
      </div>
      {message && <p role="status" className="mt-3 text-green-800">{message}</p>}
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
      {!result && !error && <p role="status" className="mt-4">Loading…</p>}
      {result && <>
        <p className="my-4 text-sm text-gray-600">{result.pagination.total} {type} · {listings ? 'Visibility controls' : 'Read only'}</p>
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {!result.data.length && <li className="p-6 text-gray-600">No matches. Try another filter.</li>}
          {result.data.map(row => (
            <li key={row._id} className="flex flex-wrap items-center gap-4 p-4 sm:px-6">
              <div className="min-w-0 flex-1 basis-44 [overflow-wrap:anywhere]">
                <p className="font-semibold">{row.name}</p>
                <p className="text-sm text-gray-600">{listings
                  ? (row.farmer?.name || 'Unknown farmer') + ' · ' + row.location
                  : row.role + ' · #' + row._id.slice(-6)}</p>
              </div>
              {listings && <div className="text-sm sm:text-right">
                <p className="font-medium">₹{row.pricePerKg.toFixed(2)}/kg</p>
                <p className="text-gray-600">{row.quantityKg} kg</p>
              </div>}
              <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold capitalize">
                {listings ? row.status.replace('_', ' ') : row.isActive ? 'Active' : 'Inactive'}
              </span>
              {listings && <button className={button + ' min-w-20'} disabled={!!busy} onClick={() => toggle(row)}>
                {busy === row._id ? 'Saving…' : row.status === 'hidden' ? 'Restore' : 'Hide'}
              </button>}
            </li>
          ))}
        </ul>
        {result.pagination.pages > 1 && <div className="mt-5 flex items-center justify-center gap-3 text-sm">
          <button className={button} disabled={page <= 1 || !!busy} onClick={() => { reset(); setPage(page - 1) }}>Previous</button>
          <span>Page {page} of {result.pagination.pages}</span>
          <button className={button} disabled={page >= result.pagination.pages || !!busy} onClick={() => { reset(); setPage(page + 1) }}>Next</button>
        </div>}
      </>}
    </section>
  )
}

export default function AdminDashboard() {
  const { user } = useContext(SessionContext)
  const tabs = ['Orders', 'Listings', 'Accounts']
  if (user.farmerVerification) tabs.push('Farmer reviews')
  const [tab, setTab] = useState('Orders')
  const [revision, setRevision] = useState(0)
  const [reload, setReload] = useState(0)
  const update = () => setRevision(value => value + 1)
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-2xl bg-green-950 p-5 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold sm:text-3xl">Admin dashboard</h1>
            <button className={button} onClick={() => { update(); setReload(value => value + 1) }}>Refresh dashboard</button>
          </div>
          <Overview revision={revision} />
        </header>
        <div className="mt-6 flex flex-wrap gap-5 border-b border-gray-200">
          {tabs.map(name => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}
              className="border-b-2 border-transparent pb-3 font-semibold text-gray-600 aria-pressed:border-green-700 aria-pressed:text-green-800">
              {name}
            </button>
          ))}
        </div>
        <div key={reload}>
          {tab === 'Farmer reviews' ? <ReviewQueue onUpdate={update} /> : tab === 'Orders' ? <OrderManager admin onUpdate={update} /> :
            <Directory key={tab} type={tab.toLowerCase()} onUpdate={update} />}
        </div>
      </div>
    </main>
  )
}
