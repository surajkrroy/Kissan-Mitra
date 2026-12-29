import AreaPicker from '../components/AreaPicker'
import { useContext, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CropCard from '../components/CropCard'
import Icon from '../components/Icon'
import { AreaContext, productApi } from '../services/apiClient'
import { categories } from '../services/categories'

const fields = [['minPrice', 'Min ₹/kg'], ['maxPrice', 'Max ₹/kg'], ['minStock', 'Minimum stock (kg)']]
const input = 'mt-2 block min-w-0 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-normal'

export default function Marketplace() {
  const [expanded,setExpanded] = useState(() => window.location.hash === '#nearby')
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    if (window.location.hash === '#nearby') document.getElementById('nearby')?.scrollIntoView()
  }, [])
  const [area, setArea] = useContext(AreaContext)
  const [selectedRadius, setRadius] = useState(10)
  const radius = area?.radiusKm || selectedRadius
  const [reset, setReset] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const list = params.get('view') === 'list'
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1)
  const category = categories.includes(params.get('category')) ? params.get('category') : ''
  const get = key => params.get(key) || ''
  const activeFilters = fields.filter(([key]) => get(key)).length + Number(!!area) + Number(!!get('sort'))
  const applied = fields.filter(([key]) => get(key)).map(([key,label]) => [key,label+' · '+get(key)])
  if (area) applied.unshift(['radius', 'Within '+area.radiusKm+' km'])
  function removeFilter(key) {
    if (key !== 'radius') return change(key,'')
    setNearby(null,10)
    setReset(value=>value+1)
    setRadius(10)
  }
  const query = new URLSearchParams({ page, sort: get('sort'), q: get('q').trim(), location: get('location').trim(), category })
  for (const [key] of fields) if (get(key)) query.set(key, get(key))
  const filters = query.toString()
  const request = filters + JSON.stringify(area)
  function setNearby(center, radiusKm) {
    setArea(center ? { center, radiusKm } : null)
    const next = new URLSearchParams(params)
    next.delete('page')
    if (['nearest', 'newest'].includes(next.get('sort')) && !center) next.delete('sort')
    setParams(next, { replace: true })
  }
  function change(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'view' && key !== 'page') next.delete('page')
    setParams(next, { replace: key !== 'page' })
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timer = setTimeout(async () => {
      try {
        const response = area ? await productApi.nearby(filters, area, controller.signal)
          : await productApi.list(filters, controller.signal)
        if (!active) return
        if (!Array.isArray(response?.data) || !Number.isInteger(response?.pagination?.pages)) {
          throw new Error('Unable to load listings.')
        }
        setError('')
        setResult({ ...response, request })
      } catch (err) {
        if (active) setError({ request, message: err.message || 'Could not load listings.' })
      }
    }, 240)
    return () => { active = false; controller.abort(); clearTimeout(timer) }
  }, [request, attempt, area, filters])

  const current = result?.request === request ? result : null
  const issue = error?.request === request ? error.message : ''
  function clear() {
    setArea(null)
    setReset(value => value + 1)
    setRadius(10)
    setParams(list ? { view: 'list' } : {}, { replace: true })
  }
  return <main className="min-h-screen bg-[#f7f9f6] text-green-950">
    <div className="km-container py-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Fresh produce marketplace</h1>
        <Link to="/mandi-prices" className="km-button km-outline bg-white"><Icon name="Mandi Prices" />Compare mandi prices →</Link>
      </div>
      <div className="mt-6 grid grid-cols-1 items-start gap-3 xl:gap-5 xl:grid-cols-[minmax(0,1fr)_245px] xl:grid-rows-[max-content_1fr]">
        <div className="min-w-0">
          <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
            {[['q','Search crops','Search rice, wheat, tomato…'],['location','Farm location','Village or city']].map(([key,label,placeholder]) =>
              <label key={key} className="flex min-w-0 items-center gap-2 rounded-xl border border-green-950/15 bg-white px-4 py-3.5 shadow-xs focus-within:border-green-600">
                <Icon name={key === 'q' ? 'Search' : 'Location'} />
                <input type="search" aria-label={label} placeholder={placeholder} value={get(key)} maxLength={key === 'q' ? 100 : 80}
                  onChange={event => change(key, event.target.value)} className="min-w-0 flex-1 text-base sm:text-sm" />
              </label>)}
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
            {['', ...categories].map(name => <button key={name} aria-pressed={category === name}
              onClick={() => change('category', name)}
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-green-900/10 bg-white px-3 py-2 text-sm font-semibold aria-pressed:bg-green-800 aria-pressed:text-white">
              {name ? <img className="size-6 rounded-full object-cover" src={'/crops/' + name.toLowerCase() + '.webp'} alt="" /> : <Icon name="Leaf" />}
              {name || 'All crops'}</button>)}
          </div>
        </div>
        <aside className="rounded-2xl border border-green-900/10 bg-white px-4 py-1 shadow-xs xl:py-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="hidden font-bold xl:block">Filters</h2>
            <button className="flex min-h-11 items-center gap-2 text-sm font-semibold xl:hidden"
              aria-controls="market-filters" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
              <Icon name="Location"/>Filters &amp; distance {activeFilters > 0 && '('+activeFilters+')'}
              <span aria-hidden="true">{expanded?'−':'+'}</span>
            </button>
            <button onClick={clear} className="min-h-11 text-sm font-semibold text-green-700">Clear all</button>
          </div>
          <div id="market-filters" className={expanded?'':'hidden xl:block'}>
          <div id="nearby" className="mt-4 scroll-mt-40 rounded-xl border border-green-900/10 bg-green-50/60 p-3">
            <label className="mb-3 block text-sm font-semibold">Distance range
              <select className={input} value={radius} onChange={e => {
                const km = Number(e.target.value)
                setRadius(km)
                if (area) setNearby(area.center, km)
              }}>
                {[5, 10, 20, 25, 50, 100, 200].map(km => <option key={km} value={km}>Within {km} km</option>)}
              </select>
            </label>
            <AreaPicker key={reset} point={area?.center} onChange={point => setNearby(point, radius)} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-2">
            {fields.map(([key,label]) => <label key={key} className={'text-xs font-semibold text-slate-600 ' + (key === 'minStock' ? 'col-span-2 sm:col-span-1 xl:col-span-2' : '')}>{label}
              <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="Any" value={get(key)}
                onChange={e => change(key, e.target.value)} className={input} /></label>)}
          </div>
          <label className="mt-4 block text-xs font-semibold text-slate-600">Sort by
            <select value={get('sort')} onChange={e => change('sort', e.target.value)} className={input}>
              {area && <option value="">Nearest first</option>}
              <option value={area ? 'newest' : ''}>Newest first</option><option value="stock">Most stock</option>
              <option value="price-low">Price · low to high</option><option value="price-high">Price · high to low</option>
            </select>
          </label>
          <button onClick={()=>setExpanded(false)} className="km-button mt-4 w-full xl:hidden">Show listings</button>
          </div>
        </aside>
        <section className="min-w-0">
          {applied.length > 0 && <div role="group" aria-label="Applied filters" className="mb-3 flex flex-wrap gap-2">
            {applied.map(([key,label])=><button key={key} onClick={()=>removeFilter(key)} aria-label={'Remove '+label}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-green-800/15 bg-green-50 px-3 text-sm font-medium text-green-900 hover:bg-green-100">
              <span className="truncate">{label}</span><span aria-hidden="true" className="text-lg">×</span>
            </button>)}
          </div>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 aria-live="polite" className="text-sm font-semibold text-slate-600">{issue ? 'Check listings' : current ? current.pagination.total + (current.pagination.total === 1 ? ' listing' : ' listings') + (area ? ' within ' + area.radiusKm + ' km' : '') : 'Finding crops…'}</h2>
            <div className="flex gap-1 rounded-xl border border-green-900/10 bg-white p-1">{['Grid','List'].map(mode =>
              <button key={mode} aria-pressed={list === (mode === 'List')} onClick={() => change('view', mode === 'Grid' ? '' : 'list')}
                className="min-h-10 rounded-lg bg-white px-3 py-2 text-sm font-semibold aria-pressed:bg-green-800 aria-pressed:text-white">{mode}</button>)}</div>
          </div>
          {issue ? <div role="alert" className="rounded-xl bg-white p-6">{issue} <button className="underline" onClick={() => { setError(''); setAttempt(n => n + 1) }}>Retry</button></div> :
            !current ? <div aria-hidden="true" className={'grid gap-4 ' + (list ? '' : 'sm:grid-cols-2 lg:grid-cols-3')}>
              {[0,1,2].map(i=><div key={i} className="rounded-2xl border border-green-950/10 bg-white p-4 motion-safe:animate-pulse">
                <div className="aspect-[2] rounded-xl bg-slate-100"/><div className="mt-4 h-4 w-2/3 rounded bg-slate-100"/><div className="mt-3 h-3 w-1/2 rounded bg-slate-100"/>
              </div>)}
            </div> : (current.data.length ? <>
              <div className={'grid gap-4 ' + (list ? '' : 'sm:grid-cols-2 lg:grid-cols-3')}>
                {current.data.map(product => <CropCard key={product._id} product={product} list={list} />)}
              </div>
              {current.pagination.pages > 1 && <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
                <button disabled={page === 1} onClick={() => change('page', page - 1)} className="km-button disabled:opacity-50">Previous</button>
                Page {page} of {current.pagination.pages}
                <button disabled={page >= current.pagination.pages} onClick={() => change('page', page + 1)} className="km-button disabled:opacity-50">Next</button>
              </div>}
            </> : <div className="rounded-xl bg-white p-8 text-center">{area ? 'No matching crops with a farm area in this range. Try a wider range or clear location.' : 'No matching crops.'} <button className="underline" onClick={clear}>Reset filters</button></div>)}
        </section>
      </div>
    </div>
  </main>
}
