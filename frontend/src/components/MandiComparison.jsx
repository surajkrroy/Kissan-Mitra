import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../services/apiClient'
import { validMandiName } from '../../../backend/src/modules/catalogue/trade.mjs'
import { compareMandi, matchesCrop, marketOf, marketLabel } from '../services/mandi.mjs'
import Icon from './Icon'

const money = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:4})
const date = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'})
const button = 'min-h-11 rounded-xl border border-green-900/20 bg-white px-4 py-2 font-semibold text-green-800 hover:bg-green-50 disabled:opacity-50'
const marketFields = ['state','district','market']
function useReports(query) {
  const [result,setResult] = useState(null)
  const [retry,setRetry] = useState(0)
  const url = query && '/mandi-prices?' + new URLSearchParams(query)
  useEffect(()=>{
    if (!url) return
    const controller = new AbortController()
    const {signal} = controller
    apiRequest(url,{signal}).then(data=>{
      if (!signal.aborted) setResult({url,retry,data})
    }).catch(()=>{
      if (!signal.aborted) setResult({url,retry,error:true})
    })
    return ()=>controller.abort()
  },[url,retry])
  return { ...(url && result?.url===url && result.retry===retry ? result : {}), refresh:()=>setRetry(n=>n+1) }
}

function ReportPicker({product,choose,farmer=false}) {
  const commodity = product.name.trim()
  const [filters,setFilters] = useState({})
  const [query,setQuery] = useState({commodity,page:1})
  const {data,error,refresh} = useReports(validMandiName(commodity) ? query : null)
  if (!validMandiName(commodity)) return <p>Enter the commodity name as shown on the mandi board.</p>
  function search() {
    const params={commodity,page:1}
    for(const field of marketFields) if(filters[field]?.trim()) params[field]=filters[field].trim()
    setQuery(params)
  }
  const rows = data?.rows || []
  const hasGrade = Boolean(product.trade?.grade && product.trade?.variety)
  return <div className="mt-3 space-y-3 text-sm font-normal">
    <p>Reports for <strong>{commodity}</strong> · Use exact market names. Leave filters blank to browse.</p>
    <div className="grid min-w-0 items-end gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {marketFields.map(field=><label className="min-w-0 font-semibold capitalize" key={field}>{field}
        <input className="mt-1 block w-full min-w-0 rounded-xl border border-green-900/20 bg-white p-3 text-base font-normal"
          value={filters[field] || ''} maxLength={80} onChange={e=>setFilters({...filters,[field]:e.target.value})}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search()}}}/>
      </label>)}
      <button type="button" className={button} onClick={search}>Find markets</button>
    </div>
    {error ? <p role="status">Reports unavailable. <button type="button" className="underline" onClick={refresh}>Retry</button></p> :
      !data ? <p role="status">Checking mandi reports…</p> : <>
        {data.stale && <p className="text-amber-900">Saved reports · feed unavailable</p>}
        {!rows.length && <p role="status">No reports found. Check spelling or try fewer filters.</p>}
        <ul className="max-h-80 divide-y divide-green-900/10 overflow-y-auto rounded-xl bg-white">
          {rows.map((row,i)=>{
            const match=matchesCrop(product,row)
            const selectable=marketFields.every(k=>validMandiName(row[k]))
            return <li key={i} className="flex flex-wrap items-center justify-between gap-2 p-3 wrap-anywhere">
              <div className="min-w-0">
                <strong>{marketLabel(row)}</strong>
                <p>{row.commodity} · {row.variety || 'Variety missing'} · {row.grade || 'Grade missing'}</p>
                <p>{date.format(new Date(row.date))} · {money.format(row.modal)}/quintal</p>
                {hasGrade && <span className={match?'text-green-800':'text-slate-600'}>{match?'Variety and grade match':'Different or missing variety or grade'}</span>}
              </div>
              {selectable && (farmer || match) && <button type="button" className={button}
                onClick={()=>choose(marketOf(row))}>{farmer?'Use this market':'Compare here'}</button>}
            </li>
          })}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className={button} disabled={query.page===1} onClick={()=>setQuery({...query,page:query.page-1})}>Previous</button>
          <span>Page {query.page}</span>
          <button type="button" className={button} disabled={!data.next} onClick={()=>setQuery({...query,page:query.page+1})}>Next</button>
        </div>
      </>}
  </div>
}

export function FarmerMandi({name,trade,update}) {
  const [open,setOpen] = useState(false)
  return <div className="col-span-full min-w-0 rounded-xl border border-green-900/10 bg-green-50/60 p-3 text-sm">
    <strong>Local mandi · optional</strong>
    <p className="my-2">Choose the nearest market you use. Only the market is saved. Check that your crop variety and grade are accurate.</p>
    {trade.mandi && <p className="mb-2 font-semibold wrap-anywhere">{marketLabel(trade.mandi)}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close reports':trade.mandi?'Change market':'Choose market'}</button>
      {trade.mandi && <button type="button" className={button} onClick={()=>update({mandi:null})}>Clear market</button>}
    </div>
    {open && <ReportPicker farmer product={{name,trade}} choose={mandi=>{update({mandi});setOpen(false)}}/>}
  </div>
}

export function MandiComparison({ product, price, tier }) {
  const [chosen,setChosen]=useState(null)
  const [open,setOpen]=useState(false)
  const market=chosen || product.trade?.mandi
  const commodity=product.name.trim()
  const query=market && validMandiName(commodity) ? {commodity,...marketOf(market)} : null
  const {data,error,refresh}=useReports(query)
  const match=compareMandi(product,market,data,price)
  const trade=product.trade
  const why=!trade?.variety || !trade.grade ? 'The listing needs a variety and grade for comparison.' :
    !market ? 'Choose a market with the same crop, variety and grade.' :
    !query ? 'Check the listing name against the mandi board.' :
    error ? 'The live feed could not be reached.' :
    data?.stale ? 'Only a cached fallback report is available.' :
    !price ? 'Select a valid order quantity to compare prices.' :
    data?.next || data?.skipped ? 'This market returned an incomplete report.' :
    'No unambiguous report for this crop, variety and grade in the selected market.'
  return <section id="mandi-comparison" aria-label="Mandi comparison" className="km-panel mt-6 scroll-mt-28 space-y-4 text-sm wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="Mandi Prices"/>Mandi comparison</h2>
      <div className="flex flex-wrap gap-2">
        {chosen && trade?.mandi && <button type="button" className={button} onClick={()=>{setChosen(null);setOpen(false)}}>Use farmer’s market</button>}
        <button type="button" className={button} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close reports':market?'Change market':trade?'Choose market':'Browse reports'}</button>
      </div>
    </div>
    {market && <p className="font-semibold">{chosen?'Selected market':'Farmer’s reference market'} · {marketLabel(market)}</p>}
    <div aria-live="polite">
      {match ? <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[[tier==='wholesale'?'Farmer wholesale':'Farmer retail',price],['Mandi modal',match.perKg],
            [match.difference===0?'Same rate':match.difference>0?'Above mandi':'Below mandi',Math.abs(match.difference)]].map(([label,rate])=>
            <div key={label} className="rounded-2xl bg-green-50 p-4 last:bg-green-950 last:text-white">
              <p>{label}</p><strong className="text-2xl">{money.format(rate)}</strong> / kg
            </div>)}
        </div>
        <p className="mt-3">{match.row.commodity} · {match.row.variety} · {match.row.grade} · Arrival {date.format(new Date(match.row.date))}</p>
        <p className="mt-1 text-slate-600">Wholesale modal {money.format(match.row.modal)} per quintal (100 kg). Delivery and other charges excluded.</p>
      </> : query && !data && !error ? <p>Checking market reports…</p> :
        <p className="rounded-xl bg-slate-50 p-4"><strong>Comparable rate unavailable</strong> · {why}
          {(error || data?.stale) && <button type="button" className="ml-2 underline" onClick={refresh}>Retry</button>}
        </p>}
    </div>
    {open && <ReportPicker product={product} choose={value=>{setChosen(value);setOpen(false)}}/>}
    <Link className="inline-block font-semibold text-green-800 underline" to={'/mandi-prices?'+new URLSearchParams(query || (validMandiName(commodity)?{commodity}:{}))}>View mandi board · data.gov.in →</Link>
  </section>
}
