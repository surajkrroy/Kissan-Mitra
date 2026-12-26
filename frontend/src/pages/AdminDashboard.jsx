import { ReviewQueue } from '../components/FarmerReview'
import { SessionContext } from '../services/apiClient'
import { useContext, useEffect, useState } from 'react'
import Support, { BuyerProfile, Results } from './Support'
import { apiRequest } from '../services/apiClient'

const metrics = [
  ['openOrders', 'Open orders'],
  ['listings', 'Active listings'],
  ['farmers', 'Farmers'],
  ['buyers', 'Buyers'],
]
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

function Directory(){
  const [query,setQuery]=useState('')
  const [role,setRole]=useState('buyer')
  const [person,setPerson]=useState(null)
  if(person)return <BuyerProfile person={person} back={()=>setPerson(null)} />
  const path='/admin/accounts?'+new URLSearchParams({q:query,filter:role})
  return <section className="km-panel mt-5">
    <div className="flex flex-wrap gap-3">
      <input className="min-w-0 grow rounded-xl border border-gray-200 p-3" type="search" aria-label="Find by name" placeholder="Find by name" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)} />
      <select className={button} aria-label="Account type" value={role} onChange={e=>setRole(e.target.value)}><option value="buyer">Buyers</option><option value="farmer">Farmers</option></select>
    </div>
    <Results key={path} path={path}>{rows=>rows.map(row=><button key={row._id} onClick={()=>setPerson(row)} className="flex flex-wrap justify-between gap-2 border-b border-gray-100 py-3 text-left">
      <strong>{row.name} · #{row._id.slice(-6)}</strong><span className="text-green-800">View profile →</span>
    </button>)}</Results>
  </section>
}

export default function AdminDashboard() {
  const { user } = useContext(SessionContext)
  const tabs = ['Open requests', 'Closed requests', 'Profiles', 'Reports']
  if (user.farmerVerification) tabs.push('Farmer reviews')
  const [tab, setTab] = useState('Open requests')
  const [revision, setRevision] = useState(0)
  const [reload, setReload] = useState(0)
  const update = () => setRevision(value => value + 1)
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-8 text-gray-900">
      <div className="mx-auto max-w-5xl">
        <header className="rounded-2xl bg-green-950 p-5 text-white sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold sm:text-3xl">Support desk</h1>
            <button className={button} onClick={() => { update(); setReload(value => value + 1) }}>Refresh</button>
          </div>
          {tab === 'Reports' && <Overview revision={revision} />}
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
          {tab === 'Farmer reviews' ? <ReviewQueue onUpdate={update} /> : tab === 'Profiles' ? <Directory/> :
            tab !== 'Reports' && <Support key={tab} admin closed={tab === 'Closed requests'} />}
        </div>
      </div>
    </main>
  )
}
