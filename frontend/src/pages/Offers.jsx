import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiRequest, productApi, SessionContext } from '../services/apiClient'
import { perKg } from '../services/trade'
import { currency } from '../services/purchases'
import { CropImage } from '../components/CropCard'

const endpoint='/orders/offers'
const input='mt-1 w-full min-w-0 rounded-xl border border-green-950/20 bg-white p-3 text-base font-normal'
const stamp=date=>new Date(date).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
const rate=o=>o.kg+' kg × ₹'+(o.paise/100).toFixed(2)+'/kg'
const verbs={offer:'proposed',counter:'countered',accept:'accepted',decline:'declined',message:'wrote'}
const details=id=>'/offers?id='+encodeURIComponent(id)
const note='Keep phone numbers, email and links out of chat.'
const labels={pending:'In discussion',accepted:'Agreed',held:'Stock held',expired:'Expired',ordered:'Ordered',declined:'Declined'}

function Amounts({initialKg,initialPrice,min=5,max=5000,send,first=false}) {
  const [kg,setKg]=useState(initialKg)
  const [price,setPrice]=useState(initialPrice)
  return <form className="space-y-4 text-sm font-semibold" onSubmit={e=>{
    e.preventDefault()
    send(first?'offer':'counter',{kg:Number(kg),price:Number(price),text:e.currentTarget.elements.note?.value})
  }}>
    <div className="grid grid-cols-2 gap-3">
      <label>Quantity (kg)<input className={input} type="number" min={min} max={max} step="5" required value={kg} onChange={e=>setKg(e.target.value)}/></label>
      <label>Price (₹/kg)<input className={input} type="number" min="0.01" step="0.01" required value={price} onChange={e=>setPrice(e.target.value)}/></label>
    </div>
    {first && <label className="block">Note to farmer (optional)<textarea name="note" maxLength={300} className={input} placeholder="Ask about quality, packing or pickup"/><span className="font-normal text-slate-600">{note}</span></label>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <output className="text-xl font-bold">{currency.format(kg*price)}</output>
      <button className="km-button">{first?'Send offer':'Send counteroffer'}</button>
    </div>
  </form>
}

function NewOffer({p,quantity,send}) {
  const t=p.trade
  const min=t && Math.ceil(Math.max(t.minimum,t.threshold)/5)*5
  const max=t && Math.floor(Math.min(p.quantityKg,t.maximum)/5)*5
  if (!t || p.paymentMode==='cod' || min>max) return <p>Wholesale unavailable. <Link className="underline" to={'/product/'+p._id}>Review crop</Link></p>
  const price=perKg(t.wholesale,t.unitKg)
  return <div className="grid gap-6 md:grid-cols-2">
    <section className="km-panel">
      <CropImage product={p} className="h-44 w-full rounded-xl object-cover"/>
      <h2 className="mt-4 text-2xl font-bold">{p.name}</h2>
      <p>{t.variety} · {t.grade} · {p.farmer?.name}</p>
      <p className="my-4 rounded-xl bg-green-50 p-4 font-semibold">Listed wholesale · ₹{price}/kg</p>
      <p>{min}–{max} kg in 5 kg steps. Delivery limits apply at checkout.</p>
    </section>
    <section className="km-panel space-y-4">
      <h2 className="text-xl font-bold">Make a wholesale offer</h2>
      <p className="text-sm text-slate-600">The farmer has 24 hours to respond. Once you agree, start online checkout to hold this batch for 15 minutes.</p>
      <Amounts first initialKg={Math.min(max,Math.max(min,Math.ceil((Number(quantity)||0)/5)*5))}
        initialPrice={Number(price.toFixed(2))} min={min} max={max} send={send}/>
    </section>
  </div>
}

function Discussion({o,role,send}) {
  const [hours,setHours]=useState(4)
  const [text,setText]=useState('')
  const buyer=role==='buyer'
  const reply=role!==o.by
  const ending=o.state==='held'?o.holdUntil:o.expires
  return <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
    <section className="km-panel space-y-4">
      <h2 className="text-xl font-bold">{o.name} · {o.variety} · {o.grade}</h2>
      <ol aria-label="Discussion" className="flex max-h-96 flex-col-reverse gap-3 overflow-y-auto text-sm">
        {[...o.events].reverse().map((event,i)=><li key={o.events.length-i}
          className={'w-fit max-w-[90%] rounded-2xl px-4 py-3 '+(event.by===role?'self-end bg-green-100':'bg-slate-100')}>
          <p className="text-xs text-slate-600">{event.by===role?'You':buyer?'Farmer':'Buyer'} {verbs[event.action]} · {stamp(event.at)}</p>
          {event.kg && <p className="mt-1 font-semibold">{rate(event)}</p>}
          {event.text && <p className="mt-1 whitespace-pre-wrap">{event.text}</p>}
        </li>)}
      </ol>
      {o.state==='pending' && <form onSubmit={async e=>{
        e.preventDefault()
        if (await send('message',{text})) setText('')
      }}>
        <label className="text-sm font-semibold">Message {buyer?'farmer':'buyer'}
          <textarea className={input} maxLength={300} required value={text} onChange={e=>setText(e.target.value)}/>
        </label>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <small className="text-slate-600">{note}</small>
          <button className="km-button km-outline" disabled={!text.trim()}>Send message</button>
        </div>
      </form>}
    </section>
    <aside className="km-panel space-y-4">
      <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold">{labels[o.state]}</span>
      <div><p className="font-semibold">{rate(o)}</p>
        <p className="text-3xl font-bold">{currency.format(o.kg*o.paise/100)}</p>
        {['pending','accepted','held'].includes(o.state) && <p className="mt-1 text-sm text-slate-600">{o.state==='held'?'Held until':'Expires'} · {stamp(ending)}</p>}
      </div>
      {o.state==='pending' && <>
        {!reply ? <p>Waiting for the {buyer?'farmer':'buyer'} to respond.</p> : <>
          {!buyer && <label className="block text-sm font-semibold">Valid for (hours)
            <input type="number" min="1" max="24" className={input} value={hours} onChange={e=>setHours(e.target.value)}/>
          </label>}
          <button className="km-button w-full" onClick={()=>send('accept',{hours:Number(hours)})}>Accept {rate(o)}</button>
          <details key={o.by+o.kg+'-'+o.paise}>
            <summary className="mb-3 cursor-pointer font-semibold text-green-800">Make a counteroffer</summary>
            <Amounts initialKg={o.kg} initialPrice={o.paise/100} send={(action,data)=>send(action,{...data,hours:Number(hours)})}/>
          </details>
        </>}
        <button className="text-sm font-semibold text-red-800 underline" onClick={()=>send('decline')}>{reply?'Decline offer':'Withdraw offer'}</button>
      </>}
      {o.state==='accepted' && <p className="text-sm">Stock is reserved only when the buyer starts checkout.</p>}
      {buyer && ['accepted','held'].includes(o.state) && <button className="km-button w-full" onClick={()=>send('start')}>{o.state==='held'?'Resume checkout':'Start 15-minute checkout'}</button>}
      {buyer && o.state==='ordered' && <Link className="km-button w-full" to="/orders">Order history</Link>}
      {buyer && ['declined','expired'].includes(o.state) && <Link className="km-button w-full" to={'/offers?product='+o.product}>Make a new offer</Link>}
      <Link className="block text-sm font-semibold underline" to={'/product/'+o.product}>Review current listing</Link>
    </aside>
  </div>
}

function Inbox({rows,page,more,role}) {
  return <section className="km-panel">
    {!rows.length && <div className="py-8 text-center">
      <h2 className="mb-2 text-xl font-bold">No offers here yet</h2>
      <p>{role==='buyer'?'Open a crop with wholesale pricing and choose “Negotiate wholesale price”.':'Buyers can send offers on crops with wholesale pricing and online payment.'}</p>
      <Link className="km-button mt-5" to={role==='buyer'?'/marketplace':'/farmer/dashboard?view=listings'}>{role==='buyer'?'Browse crops':'My listings'}</Link>
    </div>}
    <ul className="divide-y divide-slate-100">{rows.map(o=><li key={o.id}>
      <Link className="flex flex-wrap items-center justify-between gap-3 rounded-xl p-3 hover:bg-green-50" to={details(o.id)}>
        <div><strong>{o.name} · {o.variety} · {o.grade}</strong><p className="text-sm text-slate-600">{rate(o)} · #{o.id.slice(-6)}</p></div>
        <span className="rounded-full bg-green-50 px-3 py-2 text-sm font-semibold">{o.state==='pending' && o.by!==role?'Your turn':labels[o.state]} →</span>
      </Link>
    </li>)}</ul>
    <div className="flex gap-4 font-semibold">{page>1 && <Link to={'/offers?page='+(page-1)}>Previous</Link>}
      {more && <Link to={'/offers?page='+(page+1)}>Next</Link>}</div>
  </section>
}

function Screen({id,product,quantity,page}) {
  const {user}=useContext(SessionContext)
  const navigate=useNavigate()
  const [result,setResult]=useState()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [refresh,setRefresh]=useState(0)
  const url=endpoint+(id?'/'+encodeURIComponent(id):'?page='+page)
  useEffect(()=>{
    if (busy) return
    let active=true
    let timer
    async function load() {
      try {
        const next=await (product?productApi.get(product):apiRequest(url))
        if (active) setResult(next)
      } catch (err) { if (active) setError(err.message) }
      if (active && !product) timer=setTimeout(load,10000)
    }
    load()
    return ()=>{active=false;clearTimeout(timer)}
  },[url,product,refresh,busy])
  async function send(action,values={}) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const path=product?endpoint:url+(action==='start'?'/start':'')
      const {data}=await apiRequest(path,{method:'POST',body:JSON.stringify({action,product,revision:result.data.revision,...values})})
      if (action==='start') {
        localStorage.setItem('km_deal_'+user.id+'_'+id,JSON.stringify([data]))
        navigate('/checkout?offer='+encodeURIComponent(id))
      } else if (product) navigate(details(data.id),{replace:true})
      else setResult({data})
      return true
    } catch (err) {setError(err.message)}
    finally {setBusy(false)}
  }
  return <main className="km-container min-h-screen space-y-5 py-7 text-green-950 wrap-anywhere">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>{(id||product) && <Link to="/offers" className="text-sm font-semibold text-green-800">← All offers</Link>}
        <h1 className="mt-1 text-3xl font-bold">Offers &amp; chat</h1></div>
      {!product && <button className="km-button km-outline" disabled={busy} onClick={()=>{setError('');setRefresh(n=>n+1)}}>Refresh</button>}
    </header>
    {error && <p className="rounded-xl bg-amber-50 p-4 text-amber-950" role="alert">{error}</p>}
    {!result && !error && <p role="status">Loading…</p>}
    {result && <fieldset className="min-w-0" disabled={busy}>
      {product ? <NewOffer p={result.data} quantity={quantity} send={send}/> :
        id ? <Discussion o={result.data} role={user.role} send={send}/> :
        <Inbox rows={result.data} more={result.more} role={user.role} page={page}/>}
    </fieldset>}
  </main>
}
export default function Offers() {
  const [params]=useSearchParams()
  const id=params.get('id')
  const product=id?null:params.get('product')
  return <Screen key={params.toString()} id={id} product={product} quantity={params.get('kg')} page={Number(params.get('page')||1)}/>
}
