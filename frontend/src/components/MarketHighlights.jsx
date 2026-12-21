import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../services/apiClient'
import { CropImage } from './CropCard'

const collections = ['Vegetables', 'Grains', 'Fruits'].map(category => ({ category }))

export function TopProducts({ products }) {
  const slides = products.length > 1 ? products : [...products, ...collections.filter(row => row.category !== products[0]?.category)]
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [hover, setHover] = useState(false)
  const count = slides.length
  useEffect(() => {
    if (paused || hover) return
    const timer = setInterval(() => {
      if (!document.hidden) setIndex(i => (i + 1) % count)
    }, 5500)
    return () => clearInterval(timer)
  }, [count, paused, hover])

  function move(delta) {
    setPaused(true)
    setIndex(i => (i + count + delta) % count)
  }

  const item = slides[index % count]
  const product = Boolean(item._id)
  return <section aria-label="Featured crops" aria-roledescription="carousel"
    onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
    onFocus={e => { if (e.target.matches(':focus-visible')) setPaused(true) }}
    className="relative isolate flex min-h-96 min-w-0 flex-col justify-between overflow-hidden rounded-3xl bg-green-950 p-6 text-white sm:p-9">
    <CropImage key={item._id || item.category} product={item} className="km-slide absolute inset-0 -z-20 size-full object-cover" />
    <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(3,30,22,.96),rgba(4,31,23,.73)_42%,rgba(4,31,23,.05)_95%)]" />
    <div aria-live={paused ? 'polite' : 'off'}>
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-200">
        <span className="size-2 rounded-full bg-amber-300" />{product ? 'Top products · By stock' : 'Explore categories'}
      </p>
      <h2 className="mt-5 line-clamp-2 max-w-lg text-4xl font-bold tracking-tight wrap-anywhere sm:text-5xl">{item.name || item.category}</h2>
      {product ? <>
        <p className="mt-2 max-w-md truncate">{item.location} · {item.quantityKg} kg available</p>
        <p className="mt-3 text-3xl font-bold">₹{item.pricePerKg} <span className="text-base font-medium">/ kg</span></p>
      </> : <p className="mt-3 max-w-xs">Find farmer listings and compare prices per kg.</p>}
      <Link className="mt-6 inline-flex min-h-11 items-center gap-5 rounded-xl bg-amber-300 px-5 text-sm font-bold text-green-950 hover:bg-amber-200"
        to={product ? '/product/' + item._id : '/marketplace?category=' + item.category}>
        {product ? 'View product' : 'Browse ' + item.category.toLowerCase()} <span aria-hidden="true">→</span>
      </Link>
    </div>
    <div className="mt-6 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2" aria-hidden="true">
        {slides.map((row, i) => <span key={row._id || row.category} className={'h-1.5 rounded-full ' + (index % count === i ? 'w-6 bg-amber-300' : 'w-1.5 bg-white/70')} />)}
      </div>
      <div className="flex gap-2">
        <button className="km-control" aria-label="Previous slide" onClick={() => move(-1)}>←</button>
        <button className="km-control text-xs" aria-label={paused ? 'Play slides' : 'Pause slides'} onClick={() => { setHover(false); setPaused(!paused) }}>{paused ? '▶' : 'Ⅱ'}</button>
        <button className="km-control" aria-label="Next slide" onClick={() => move(1)}>→</button>
      </div>
    </div>
  </section>
}

const date = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

export function MandiBoard() {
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
  const preview = [...first, ...rows.filter(r => !first.includes(r))].slice(0, 4)
  return <section className="flex min-w-0 flex-col rounded-3xl border border-green-900/15 bg-white px-5 py-5 sm:px-6">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h2 className="text-xl font-bold text-green-950">Mandi prices</h2>
      <span className="rounded-lg bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">मंडी भाव</span>
    </div>
    <p className="mt-1 text-xs text-slate-600">Modal price per quintal (100 kg) · data.gov.in</p>
    {report?.stale && <p role="status" className="mt-2 text-sm text-amber-800">Saved prices · feed unavailable</p>}
    {preview.length ? <ul className="mt-2 flex-1 divide-y divide-slate-100">
      {preview.map((row, i) => <li key={i} className="flex items-center justify-between gap-3 py-2.5">
        <div className="min-w-0">
          <p className="truncate font-semibold">{row.commodity}</p>
          <p className="truncate text-xs text-slate-600" title={row.market}>{row.market}, {row.state}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-bold text-green-700">₹{Number(row.modal).toLocaleString('en-IN')}</p>
          <p className="text-xs text-slate-600">{date.format(new Date(row.date))}</p>
        </div>
      </li>)}
    </ul> : <div role="status" className="my-5 flex flex-1 flex-col items-start justify-center rounded-xl bg-green-50 p-5 text-sm">
      {report === null ? 'Loading mandi prices…' : report ? 'No market reports available.' : 'Mandi prices are currently unavailable.'}
      {report === false && <button className="mt-3 font-semibold text-green-800 underline" onClick={() => { setReport(null); setAttempt(n => n + 1) }}>Retry</button>}
    </div>}
    <Link to="/mandi-prices" className="flex justify-between border-t border-green-900/10 pt-3 text-sm font-bold text-green-700">View all mandi prices <span aria-hidden="true">→</span></Link>
  </section>
}
