import { useQuote } from '../services/useQuote'
import { Destination } from '../components/Delivery'
import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiRequest, orderApi, productApi, SessionContext } from '../services/apiClient'
import { CropImage } from '../components/CropCard'
import Icon from '../components/Icon'

const panel = 'min-w-0 rounded-2xl border border-green-900/10 bg-white p-5 shadow-xs'
const input = 'mt-2 block w-full rounded-xl border border-slate-200 p-3 font-normal'
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export default function SampleRequest() {
  const [params] = useSearchParams()
  const id = params.get('product') || ''
  return <RequestForm key={id} id={id} />
}

function RequestForm({ id }) {
  const { user } = useContext(SessionContext)
  const navigate = useNavigate()
  const key = 'km_sample_' + user.id + '_' + id
  const [pending, setPending] = useState(() => sessionStorage.getItem(key))
  const [product, setProduct] = useState(null)
  const [kg, setKg] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    window.scrollTo(0, 0)
    if (pending) return
    let active = true
    Promise.all([productApi.get(id), apiRequest('/orders/payment-options')]).then(([{ data }, options]) => {
      if (active) setProduct(options.prepaymentRequired ? 'prepaid' : data || false)
    }).catch(() => { if (active) setProduct(false) })
    return () => { active = false }
  }, [id, pending, retry])

  function finish(orderId) {
    sessionStorage.removeItem(key)
    navigate('/order-tracking?id=' + orderId, { replace: true })
  }

  // Close an unresolved attempt before allowing a new one. A delayed POST
  // cannot then reserve stock after the buyer starts again.
  async function recover() {
    setBusy(true)
    setError('')
    try {
      const result = await orderApi.attempt(pending)
      if (result.state === 'placed') return finish(result.orderIds[0])
      const closed = await orderApi.attempt(pending, true)
      if (closed.state !== 'closed') throw Error('Check My samples for the latest status.')
      sessionStorage.removeItem(key)
      setProduct(null)
      setPending(null)
      setError('No order was placed. The previous attempt is closed.')
    } catch (err) {
      setError(err.message || 'Could not check the request. Please retry.')
    } finally { setBusy(false) }
  }


  const {area,setArea,rows,error:quoteError}=useQuote(product?._id?[id]:[],undefined,true)
  const row=rows?.[0]
  const max=Math.min(row?.maximumKg ?? 10,Math.floor(row?.stock ?? product?.quantityKg ?? 0))
  const price=row?.samplePrice
  const free=price===0
  const valid = row && !row.issue && row.payment!=='online' && kg>=row.minimumKg && Number.isInteger(Number(kg)) && kg >= 1 && kg <= max
  const total = valid ? money.format(Math.round(price * kg * 100) / 100) : '—'

  async function submit(event) {
    event.preventDefault()
    if (busy || pending || !valid) return
    const values = new FormData(event.currentTarget)
    const address = values.get('address').trim()
    if (address.length < 8) return setError('Enter a complete delivery address.')
    setBusy(true)
    setError('')
    try {
      const attempt = sessionStorage.getItem(key) || crypto.randomUUID()
      sessionStorage.setItem(key, attempt)
      const result = await orderApi.create({
        sample: true, center:product.delivery ? area?.center : undefined, sampleNote: values.get('note').trim(), paymentMethod: 'cod',
        deliveryAddress: address,
        items: [{ productId: id, quantityKg: Number(kg), expectedPricePerKg: price }],
      }, attempt)
      if (!result.data?._id) throw Error('Sample not confirmed.')
      finish(result.data._id)
    } catch (err) {
      setPending(sessionStorage.getItem(key))
      setError(err.status === 409 ? 'Price or stock changed. Check the previous attempt before retrying.' :
        err.message || 'Could not confirm your sample.')
    } finally { setBusy(false) }
  }

  return <main className="min-h-screen bg-[#f5f9f7] text-green-950">
    <div className="km-container py-7">
      <Link className="text-sm font-semibold text-green-700" to="/marketplace">← Marketplace</Link>
      <h1 className="mt-4 text-3xl font-bold">Request a sample</h1>
      <p className="mt-2 mb-6 text-sm text-slate-600">Order a small quantity to check quality before a larger purchase.</p>
      {error && <p role="alert" className="mb-4 rounded-xl bg-amber-50 p-4 text-amber-900">{error}</p>}
      {pending ? <section className={panel}>
        <h2 className="font-bold">Check your previous request</h2>
        <p className="my-3">We’ll find the order or close the unfinished attempt before you try again.</p>
        <button onClick={recover} disabled={busy} className="km-button">Check request</button>
        <Link to="/samples" className="ml-4 underline">My samples</Link>
      </section> : product === 'prepaid' ?
        <p className={panel}>Sample requests are unavailable while this store requires prepayment.</p>
        : product === null ? <p>Loading crop…</p> : !product ?
        <p>Listing unavailable. <button className="underline" onClick={() => { setProduct(null); setRetry(retry + 1) }}>Retry</button></p> :
        <form onSubmit={submit} className="grid items-start gap-5 lg:grid-cols-[1.65fr_1fr]">
          <div className="grid min-w-0 gap-5">
            <div className={panel}>
              <strong>Sample delivery</strong>
              {product.delivery && <Destination area={area} setArea={setArea} disabled={busy}/>}
              <p className="mt-2 text-amber-900">{quoteError || row?.issue || (row?.payment==='online'?'This farm does not accept COD samples.':'')}</p>
            </div>
            <section className={panel + ' flex flex-wrap items-center gap-5'}>
              <CropImage product={product} className="aspect-video w-full rounded-xl object-cover sm:w-48" />
              <div className="min-w-0 flex-1 wrap-anywhere">
                <Link to={'/product/' + id} className="text-xl font-bold hover:underline">{product.name}</Link>
                <p className="mt-2 text-lg font-bold text-green-700">{free?'Free sample':price!=null?money.format(price)+' / kg':'Checking price…'}</p>
                <p className="mt-1 text-sm">{product.quantityKg} kg available</p>
                <p className="mt-2 text-sm text-slate-600">{product.farmer?.name || 'Farmer'} · {product.location}</p>
              </div>
            </section>
            <section className={panel}>
              <h2 className="flex items-center gap-2 font-bold"><Icon name="Leaf" />Sample details</h2>
              <label className="mt-5 block text-sm font-semibold" htmlFor="sample-kg">Sample quantity (kg)</label>
              <div className="mt-2 flex w-fit overflow-hidden rounded-xl border border-slate-200">
                <button type="button" aria-label="Decrease sample" className="size-11 bg-green-50" disabled={kg <= 1} onClick={() => setKg(Math.max(1, Number(kg) - 1))}>−</button>
                <input id="sample-kg" className="w-20 text-center" required type="number" min="1" step="1" max={max} value={kg} onChange={e => setKg(e.target.value)} />
                <button type="button" aria-label="Increase sample" className="size-11 bg-green-50" disabled={kg >= max} onClick={() => setKg(Math.min(max, Number(kg) + 1))}>+</button>
              </div>
              <p className="mt-2 text-xs text-slate-600">{max ? 'Choose 1–' + max + ' whole kg.' : 'Not enough stock for a sample.'}</p>
              <label className="mt-5 block text-sm font-semibold">Delivery address
                <textarea required minLength={8} maxLength={500} name="address" className={input} placeholder="Name, street, city, PIN and phone" />
              </label>
              <label className="mt-4 block text-sm font-semibold">Note to farmer (optional)
                <textarea name="note" maxLength={300} className={input} placeholder="Any quality or packaging preferences?" />
              </label>
            </section>
          </div>
          <aside className={panel}>
            <h2 className="text-lg font-bold">Sample summary</h2>
            <p className="my-4 text-sm">{valid ? kg + ' kg × ' + money.format(price) : 'Check quantity'}</p>
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 py-5 font-bold">{free?'Amount due':'Total on delivery'} <output className="text-xl text-green-700">{total}</output></div>
            <p className="rounded-xl bg-green-50 p-4 text-sm">{free?'No payment due.':'Cash on delivery.'} Submitting reserves stock. The farmer can accept or decline. Your cart stays unchanged.</p>
            <button disabled={!valid || busy} className="km-button mt-5 w-full disabled:opacity-50">{busy ? 'Submitting…' : 'Request sample'}</button>
            <Link className="mt-4 block text-center text-sm font-semibold text-green-700" to={'/product/' + id}>Back to crop</Link>
          </aside>
        </form>}
    </div>
  </main>
}
