import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../services/apiClient'
import CropCard from './CropCard'
import Icon from './Icon'

export function TopProducts({ products }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hover, setHover] = useState(false)
  const count = products.length
  useEffect(() => {
    if (paused || hover || count < 2) return
    const timer = setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % count)
    }, 5500)
    return () => clearInterval(timer)
  }, [count, paused, hover])
  function move(step) {
    setPaused(true)
    setIndex(i => (i + count + step) % count)
  }
  const visible = products.slice(index).concat(products.slice(0, index)).slice(0, 5)
  return <section aria-label="Top products" aria-roledescription="carousel" className="my-7"
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onFocus={e => { if (e.target.matches(':focus-visible')) setPaused(true) }}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight"><Icon name="Leaf" />Top products <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium tracking-normal text-green-800">By available stock</span></h2>
      <div className="flex items-center gap-2">
        {count > 1 && <>
          <button className="km-control" aria-label="Previous slide" onClick={() => move(-1)}>←</button>
          <button className="km-control text-xs" aria-label={paused ? 'Play slides' : 'Pause slides'} onClick={() => { setHover(false); setPaused(!paused) }}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d={paused?'M3 1L15 8L3 15Z':'M3 2H6V14H3ZM10 2H13V14H10Z'}/></svg></button>
          <button className="km-control" aria-label="Next slide" onClick={() => move(1)}>→</button>
        </>}
        <Link className="ml-2 text-sm font-semibold text-green-700" to="/marketplace?sort=stock">View all →</Link>
      </div>
    </div>
    <div className="km-shelf" onTouchStart={()=>setPaused(true)} key={index}>{visible.map(product => <CropCard key={product._id} product={product} />)}</div>
  </section>
}

const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

export function MandiBoard() {
  const [perKg,setPerKg] = useState(false)
  const [report, setReport] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    apiRequest('/mandi-prices?page=1', { signal }).then(data => {
      if (!signal.aborted) setReport(Array.isArray(data.rows) ? data : false)
    }).catch(() => { if (!signal.aborted) setReport(false) })
    return () => controller.abort()
  }, [attempt])
  const rows = report?.rows || []
  const first = rows.filter((r, i) => rows.findIndex(x => x.commodity === r.commodity) === i)
  const preview = [...first, ...rows.filter(r => !first.includes(r))].slice(0, 5)
  return <section className="relative min-w-0 rounded-3xl border border-green-900/10 bg-[#e3f4eb] p-4 sm:px-5">
    <div className="flex flex-wrap items-center gap-3 pr-20">
      <h2 className="flex items-center gap-2 text-2xl font-bold text-green-950"><Icon name="Mandi Prices" />Mandi prices</h2>
      <span className="rounded-lg bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">मंडी भाव</span>
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-slate-700">Modal price per {perKg?'kg':'quintal (100 kg)'} · data.gov.in</p>
      <div role="group" aria-label="Mandi price unit" className="flex rounded-xl bg-white p-1">
        {['₹/quintal','₹/kg'].map((unit,i)=><button key={unit} aria-pressed={perKg===Boolean(i)}
          onClick={()=>setPerKg(Boolean(i))} className="min-h-10 rounded-lg px-4 text-sm font-semibold aria-pressed:bg-green-800 aria-pressed:text-white">{unit}</button>)}
      </div>
    </div>
    {report?.stale && <p role="status" className="mt-2 text-sm text-amber-800">Saved prices · feed unavailable</p>}
    {preview.length ? <ul className="mt-3 grid grid-flow-col auto-cols-[minmax(210px,1fr)] gap-3 overflow-x-auto pb-1">
      {preview.map((row, i) => <li key={i} className="flex items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-xs">
        <div className="min-w-0">
          <p className="truncate font-semibold">{row.commodity}</p>
          <p className="truncate text-xs text-slate-600" title={row.market}>{row.market}, {row.state}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-bold text-green-700">₹{(Number(row.modal)/(perKg?100:1)).toLocaleString('en-IN',{maximumFractionDigits:2,minimumFractionDigits:perKg?2:0})}</p>
          <p className="text-xs text-slate-600">{date.format(new Date(row.date))}</p>
        </div>
      </li>)}
    </ul> : <div role="status" className="my-5 flex flex-1 flex-col items-start justify-center rounded-xl bg-green-50 p-5 text-sm">
      {report === null ? 'Loading mandi prices…' : report ? 'No market reports available.' : 'Mandi prices are currently unavailable.'}
      {report === false && <button className="mt-3 font-semibold text-green-800 underline" onClick={() => { setReport(null); setAttempt(n => n + 1) }}>Retry</button>}
    </div>}
    <Link to="/mandi-prices" className="absolute top-5 right-5 text-sm font-bold text-green-700">View all <span aria-hidden="true">→</span></Link>
  </section>
}
