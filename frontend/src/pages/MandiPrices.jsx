import { useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Navbar from '../components/Navbar'
import { apiRequest } from '../services/apiClient'

const filters = { State: 'Maharashtra', District: 'Pune', Market: 'Pune', Commodity: 'Tomato' }
const prices = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 })
const dates = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })
const checked = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
const button = 'rounded-xl border border-green-800 px-4 py-2 font-semibold text-green-900 hover:bg-green-50 disabled:opacity-40'

export default function MandiPrices() {
  const [params,setParams]=useSearchParams()
  const encoded=params.toString()
  const query=Object.fromEntries(params)
  const page=Number(query.page || 1)
  const [perKg,setPerKg]=useState(false)
  const amount=value=>prices.format(perKg ? value/100 : value)
  const [response,setResponse]=useState(null)
  const [attempt,retry]=useState(0)
  const {result,error}=response?.encoded===encoded && response?.attempt===attempt ? response : {}

  function search(params) {
    setParams(params)
    retry(n=>n+1)
  }

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    apiRequest('/mandi-prices?' + encoded, { signal })
      .then(data => { if (!signal.aborted) setResponse({encoded,attempt,result:data}) })
      .catch(err => { if (!signal.aborted) setResponse({encoded,attempt,error:err.message || 'Could not load prices.'}) })
    return () => controller.abort()
  }, [encoded,attempt])

  function submit(event) {
    event.preventDefault()
    const params = { page: 1 }
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (value.trim()) params[name] = value.trim()
    }
    search(params)
  }

  return <div className="min-h-screen bg-green-50">
    <Navbar />
    <main className="mx-auto max-w-7xl px-5 py-10 text-gray-900">
      <p className="font-semibold text-green-800">मंडी भाव · Daily wholesale reports</p>
      <h1 className="mt-2 text-4xl font-bold">Mandi Prices</h1>
      <p className="mt-3 text-gray-700">1 quintal = 100 kg · Modal is the most common price. Check each arrival date before comparing.</p>
      <p className="mt-2 text-sm">Source · Ministry of Agriculture &amp; Farmers Welfare via <a href="https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi" className="text-green-800 underline">data.gov.in</a></p>
      <form key={encoded} onSubmit={submit} className="my-7 rounded-2xl bg-white p-5 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(filters).map(([name, example]) => <label key={name} className="font-medium">{name}
            <input name={name.toLowerCase()} defaultValue={query[name.toLowerCase()] || ''} maxLength={80} placeholder={'e.g. ' + example} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2 font-normal" />
          </label>)}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button className="rounded-xl bg-green-800 px-6 py-2 font-semibold text-white hover:bg-green-900">Search</button>
          <button type="button" onClick={e=>{e.currentTarget.form.reset();search({page:1})}} className={button}>Reset</button>
          <span className="text-sm text-gray-600">Use exact names from the report. Leave blank for all markets.</span>
        </div>
      </form>
      <div role="group" aria-label="Price unit" className="mb-4 flex flex-wrap gap-2">
        {['₹ per quintal','₹ per kg'].map((label,i)=><button key={label} className={button+' aria-pressed:bg-green-900 aria-pressed:text-white'} aria-pressed={perKg===!!i} onClick={()=>setPerKg(!!i)}>{label}</button>)}
      </div>
      {error ? <div role="alert" className="rounded-xl bg-amber-50 p-5">{error}
        <button className="ml-3 underline" onClick={() => search({ ...query })}>Retry</button>
      </div> : !result ? <p role="status">Loading mandi reports…</p> : <>
        {result.stale && <p role="alert" className="mb-3 rounded-xl bg-amber-100 p-3">Feed unavailable. Showing previously saved prices.</p>}
        <p className="mb-3 text-sm text-gray-700">Fetched {checked.format(result.fetchedAt)} IST · Refreshes on request after 15 minutes
          {result.skipped > 0 && ' · Incomplete or inconsistent reports omitted'}
        </p>
        {!result.rows.length ? <p role="status">No reports found. Try fewer filters.</p> :
          <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-green-900 text-white"><tr>
                {['Arrival date', 'Market', 'Crop', ...['Min','Modal','Max'].map(label=>label+(perKg?' ₹/kg':' ₹/q'))].map((name, i) =>
                  <th key={name} className={'p-4 ' + (i >= 3 ? 'text-right' : '')}>{name}</th>)}
              </tr></thead>
              <tbody>{result.rows.map((row, i) => <tr key={i} className="border-b border-green-100">
                <td className="p-4">{dates.format(new Date(row.date))}</td>
                <td className="p-4 font-semibold">{row.market}<div className="font-normal text-gray-600">{row.district}, {row.state}</div></td>
                <td className="p-4 font-semibold">{row.commodity}<div className="font-normal text-gray-600">{[row.variety, row.grade].filter(Boolean).join(' · ')}</div></td>
                <td className="p-4 text-right">{amount(row.min)}</td>
                <td className="bg-green-50 p-4 text-right font-bold text-green-900">{amount(row.modal)}</td>
                <td className="p-4 text-right">{amount(row.max)}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        <div className="mt-5 flex items-center justify-between">
          <button className={button} disabled={page <= 1} onClick={() => search({ ...query, page: page - 1 })}>Previous</button>
          <span>Page {page}</span>
          <button className={button} disabled={!result.next} onClick={() => search({ ...query, page: page + 1 })}>Next</button>
        </div>
      </>}
    </main>
  </div>
}
