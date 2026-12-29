import { Link, useLocation } from 'react-router-dom'
import { adminPath, currentSection } from '../services/adminSections'
import Icon from '../components/Icon'
import {PartnerQueue} from '../components/Partner'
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

function Data({path,children}) {
  const [result,setResult]=useState(null)
  useEffect(()=>{
    const controller=new AbortController()
    apiRequest('/admin/'+path,{signal:controller.signal}).then(setResult)
      .catch(err=>{if(!controller.signal.aborted)setResult({error:err.message})})
    return ()=>controller.abort()
  },[path])
  if(!result)return <p className="py-5" role="status">Loading…</p>
  if(result.error)return <p className="py-5 text-red-800" role="alert">{result.error}</p>
  return children(result.data)
}

function Overview(){
  return <>
    <Data path="overview">{counts=><dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {metrics.map(([key,label])=><div className="km-panel" key={key}>
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className="mt-2 text-3xl font-bold tabular-nums">{counts[key].toLocaleString('en-IN')}</dd>
      </div>)}
    </dl>}</Data>
    <h2 className="mb-3 mt-7 text-xl font-bold">Work queue</h2>
    <Data path="workload">{counts=><div className="km-panel divide-y divide-green-900/10 py-1 sm:py-2">
      {[['complaints','Notifications','Open complaints & reports'],['support','Profile','Help requests'],['verification','Leaf','Pending verification reviews']].map(([key,icon,label])=>
        <Link key={key} to={adminPath(key)} className="flex items-center gap-3 py-5 font-semibold hover:text-green-600">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-green-50 text-green-700"><Icon name={icon}/></span>
          {label}<span className="ml-auto">{counts[key]}</span> →
        </Link>)}
    </div>}</Data>
  </>
}

function Requests({help}){
  const [filter,setFilter]=useState('Open')
  return <>
    <div className="flex flex-wrap gap-2">
      {(help?['Open','Closed','Profiles']:['Open','Closed']).map(label=><button key={label}
        className="km-button km-outline bg-white aria-pressed:bg-green-800 aria-pressed:text-white"
        aria-pressed={filter===label} onClick={()=>setFilter(label)}>{label}</button>)}
    </div>
    {filter==='Profiles'?<Directory/>:<Support key={filter} admin group={help?'help':'complaints'} closed={filter==='Closed'}/>}
  </>
}

const rupees = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'})
function SettlementSummary({buckets}){
  const labels = {pending:'Awaiting delivery record',held:'Within 48 hours',disputed:'Complaint or return open',eligible:'Eligible after 48 hours',excluded:'Excluded'}
  return <div className="mt-5 rounded-xl bg-slate-50 p-4">
    <h3 className="font-bold">Farmer settlement · Test only</h3>
    <p className="mt-1 text-sm text-slate-600">The 48-hour wait starts at delivery. Open complaints and returns block eligibility. No money moves.</p>
    <dl className="mt-3 divide-y divide-slate-200 text-sm">
      {Object.entries(labels).map(([key,label])=><div key={key} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <dt>{label}</dt>
        <dd className="tabular-nums">{buckets[key].orders} {buckets[key].orders===1?'order':'orders'} · <strong>{rupees.format(buckets[key].value/100)}</strong></dd>
      </div>)}
    </dl>
  </div>
}

function Payments(){
  return <Data path="payments">{rows=><div className="space-y-5">
    <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">All-time order values include cancellations. COD collections are unverified. Online amounts are tests. A return does not confirm a refund.</p>
    {!rows.length && <p className="km-panel">No orders recorded.</p>}
    {rows.map(row=><section key={row._id} className="km-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <h2 className="text-lg font-bold">{row._id} · {row.orders} {row.orders===1?'order':'orders'}</h2>
        <strong className="text-xl tabular-nums">{rupees.format(row.value/100)}</strong>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {['Delivered','Cancelled','Open returns','Returned'].map((label,i)=><div key={label}>
          <dt className="text-sm text-slate-600">{label}</dt><dd className="text-xl font-semibold">{[row.delivered,row.cancelled,row.openReturns,row.returned][i]}</dd>
        </div>)}
      </dl>
      <p className="mt-4 text-sm text-slate-600">{row._id==='UPI Lab'?
        'Demo refunds · Pending '+rupees.format(row.pending/100)+' · Confirmed '+rupees.format(row.confirmed/100):
        'Refund confirmations are unavailable for this method.'}</p>
      {row.settlements && <SettlementSummary buckets={row.settlements}/>}
    </section>)}
  </div>}</Data>
}

function Activity(){
  return <div className="km-panel">
    <p className="text-sm text-slate-600">Recorded support replies and verification decisions · India time</p>
    <Results path="/admin/activity?view=recent">{rows=>rows.map(row=>
      <article key={row.at+row.ref+row.action} className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 py-4">
        <div><h2 className="font-semibold">{row.action}</h2>
          <p className="mt-1 text-xs text-slate-600">Request #{row.ref} · Admin #{row.actor}</p></div>
        <time className="text-sm text-slate-600" dateTime={row.at}>{new Date(row.at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})}</time>
      </article>)}</Results>
  </div>
}

export default function AdminDashboard(){
  const {user}=useContext(SessionContext)
  const [section,label]=currentSection(useLocation().search)
  const [revision,setRevision]=useState(0)
  return <main className="min-h-screen bg-[#f5f9f7] px-4 py-7 text-green-950 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-green-950 p-6 text-white">
        <h1 className="text-2xl font-bold sm:text-3xl">{label}</h1>
        <button className={button+' min-h-10'} onClick={()=>setRevision(n=>n+1)}>Refresh</button>
      </header>
      <div key={section+revision}>
        {section==='overview' && <Overview enabled={user.farmerVerification}/>}
        {section==='complaints' && <Requests help={false}/>}
        {section==='support' && <Requests help/>}
        {section==='verification' && <PartnerQueue/>}
        {section==='verification' && (user.farmerVerification?<ReviewQueue onUpdate={()=>setRevision(n=>n+1)}/>:<p className="km-panel">Farmer verification is disabled in this environment.</p>)}
        {section==='payments' && <Payments/>}
        {section==='activity' && <Activity/>}
      </div>
    </div>
  </main>
}
