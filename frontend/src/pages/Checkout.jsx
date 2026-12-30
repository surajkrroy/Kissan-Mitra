import { CheckoutAddresses } from '../components/Addresses'
import { priceCart, lineAmount, linePaise } from '../services/trade'
import { useQuote } from '../services/useQuote'
import {TransportChoice,TripDetails} from '../components/Transport'
import { Destination } from '../components/Delivery'
import { ReviewHeader, OrderReview } from '../components/OrderReview'
import { openTestCheckout } from '../services/razorpayTest'
import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { apiRequest, orderApi, SessionContext } from '../services/apiClient'

const draftKey = 'km_checkout_draft'

function stored(storage, name) {
  try { return JSON.parse(storage.getItem(name)) } catch { return null }
}

function forget(name, id) {
  if (stored(localStorage, name)?.id === id) localStorage.removeItem(name)
  if (stored(sessionStorage, draftKey)?.id === id) sessionStorage.removeItem(draftKey)
}

function finish(key, name, attempt) {
  if (stored(localStorage, name)?.id !== attempt.id) return
  if (JSON.stringify(readCart(key)) === attempt.cart) localStorage.removeItem(key)
  forget(name, attempt.id)
}

function Checkout() {
  const {search}=useLocation()
  const offerId=new URLSearchParams(search).get('offer') || undefined
  return <CheckoutForm key={offerId||'cart'} offerId={offerId}/>
}

function CheckoutForm({offerId}) {
  const { user, contact } = useContext(SessionContext)
  const key = offerId ? 'km_deal_'+user.id+'_'+offerId : cartKey(user)
  const [cartItems, setCartItems] = useState(() => readCart(key))
  const [form, setForm] = useState({
    fullName: user.name || '',
    mobile: contact?.phone || (/^[6-9]\d{9}$/.test(user.phone) ? user.phone : ''),
    address: '',
    city: '',
    pinCode: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const [lab, setLab] = useState(false)
  const [razorpay, setRazorpay] = useState(false)
  const [simulator, setSimulator] = useState(false)
  const [choice, setMethod] = useState('')
  const [policy, setPolicy] = useState('loading')
  const pendingKey = 'km_pending_' + key
  const [pending, setPending] = useState(() => stored(localStorage, pendingKey))
  const [check, setCheck] = useState(0)
  const draft = pending && stored(sessionStorage, draftKey)
  const retryable = draft?.id === pending?.id && draft?.owner === key

  useEffect(() => {
    if (!pending) return
    let active = true
    orderApi.attempt(pending.id).then(result => {
      if (!active) return
      if (result.state === 'placed') {
        finish(key, pendingKey, pending)
        navigate('/orders', { replace: true })
      } else if (result.state === 'closed') {
        forget(pendingKey, pending.id)
        setPending(null)
      }
    }).catch(() => {
      if (active) setError('Unable to check this attempt. Reconnect and check again.')
    })
    return () => { active = false }
  }, [pending, check, key, pendingKey, navigate])

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/orders/payment-options', { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return
        setSimulator(data.simulator === true)
        setLab(data.upiLab === true)
        setRazorpay(data.razorpayTest === true)
        setPolicy(data.prepaymentRequired ? 'prepaid' : 'standard')

      })
      .catch(() => { if (!controller.signal.aborted) setPolicy('error') })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    function sync(event) {
      if (event.key === pendingKey || event.key === null) setPending(stored(localStorage, pendingKey))
      if (event.key === key || event.key === null) setCartItems(readCart(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, pendingKey])


  const priced=offerId ? cartItems.map(item=>({...item,rate:{price:item.price,tier:'wholesale',
    linePaise:linePaise(item.price,item.quantity)}})) : priceCart(cartItems)
  const [now,setNow]=useState(()=>Date.now())
  useEffect(()=>{
    if (!offerId) return
    const timer=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[offerId])
  const seconds=Math.ceil((Date.parse(cartItems[0]?.holdUntil)-now)/1000)
  const expired=offerId && !(seconds>0)
  const [pickup,setPickup]=useState(()=>new URLSearchParams(window.location.search).get('receive')==='pickup')
  const { area,setArea,rows,error:quoteError }=useQuote(cartItems.map(item=>item.id),cartItems.map(item=>item.quantity),false,pickup,offerId)
  const limited= !pickup && rows?.some(row=>row.rangeKm)
  const cod=policy==='standard' && rows?.every(row=>row.payment!=='online')
  const online=rows?.every(row=>row.payment!=='cod')
  const methods=[...(cod?['cod']:[]),...(online && razorpay?['razorpay-test']:[]),
    ...(online && lab?['upi-lab']:[]),...(online && simulator?['approve','decline','cancel']:[])]
  const method=methods.includes(choice)?choice:methods[0]
  const checks=priced.map(item=>{
    const row=rows?.find(q=>q.id===item.id)
    if(!row)return {item,issue:'Checking availability…'}
    const changed=row.trade?.price!==item.rate?.price || row.trade?.tier!==item.rate?.tier
    const issue=row.issue || (changed?'Pricing changed. Remove this crop and add it again.':'') || row.trade?.issue || (Math.max(item.quantity,row.minimumKg)>row.stock?'Insufficient stock for this delivery.':
      item.quantity<row.minimumKg?'Increase to '+row.minimumKg+' kg to continue.':'')
    const correction=row.suggestedKg ?? (!row.issue && item.quantity<row.minimumKg && row.stock>=row.minimumKg ? row.minimumKg : null)
    return {item,row,issue,correction:changed || offerId ? null : correction}
  })
  const blocked=expired || !rows || checks.some(c=>c.issue)
  function increase(item,quantity){
    const current=readCart(key)
    if(JSON.stringify(current)!==JSON.stringify(cartItems)){
      setCartItems(current)
      setError('Cart changed. Review it again.')
      return
    }
    const updated=cartItems.map(i=>i.id===item.id?{...i,quantity}:i)
    try{
      localStorage.setItem(key,JSON.stringify(updated))
      setCartItems(updated)
      setError('')
    }catch{setError('Unable to update the cart. Check browser storage.')}
  }
  const total = priced.reduce(
    (sum, item) =>
      sum + lineAmount(item),
    0
  )

  const formatPrice = (amount) =>
    Number(amount).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })

  const handleChange = (e) => {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }))
  }

  const placeOrder = async (e) => {
    e.preventDefault()
    if (loading || !method || blocked) return
    setError('')

    if (cartItems.length === 0) {
      setError('Your cart is empty.')
      return
    }

    if (
      !form.fullName.trim() ||
      !form.mobile.trim() ||
      (!pickup && (!form.address.trim() ||
      !form.city.trim() ||
      !form.pinCode.trim()))
    ) {
      setError('Please fill in all delivery address fields.')
      return
    }

    if (!/^[6-9]\d{9}$/.test(form.mobile.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.')
      return
    }

    if (!pickup && !/^\d{6}$/.test(form.pinCode.trim())) {
      setError('Enter a valid 6-digit PIN code.')
      return
    }

    if (JSON.stringify(readCart(key)) !== JSON.stringify(cartItems)) {
      setCartItems(readCart(key))
      setError('Cart changed. Please review the updated items.')
      return
    }

    if (cartItems.length > 30) {
      setError('One checkout supports up to 30 products. Please reduce your cart.')
      return
    }

    const items = priced.map((item) => ({
      ...(offerId && {offerId}),
      productId: String(item.id || ''),
      quantityKg: Number(item.quantity),
      expectedPricePerKg: Number(item.price),
    }))

    if (
      items.some(
        (item) =>
          !/^[a-fA-F0-9]{24}$/.test(item.productId) ||
          !Number.isInteger(item.quantityKg) ||
          item.quantityKg < 1
      )
    ) {
      setError(
        'Cart item is invalid. Remove it and add the product again from Marketplace.'
      )
      return
    }


    const deliveryAddress = pickup ? `Pickup · ${form.fullName.trim()}, Mobile: ${form.mobile.trim()}` : [
      form.fullName.trim(),
      form.address.trim(),
      form.city.trim(),
      `PIN: ${form.pinCode.trim()}`,
      `Mobile: ${form.mobile.trim()}`,
    ].join(', ')

    if (deliveryAddress.length > 500) {
      setError('Delivery details are too long. Please shorten the address.')
      return
    }
    const payment = ['cod', 'upi-lab', 'razorpay-test'].includes(method)
      ? { paymentMethod: method } : { paymentMethod: 'simulator', scenario: method }
    const data = { items, pickup, deliveryAddress, ...payment, ...(limited && {center:area?.center}) }
    if (contact?.contact && form.mobile.trim() === contact.phone) data.contact = contact.contact
    setLoading(true)
    try {
      const reserve = () => {
        const existing = stored(localStorage, pendingKey)
        if (existing) {
          setPending(existing)
          return null
        }
        const cart = JSON.stringify(cartItems)
        if (JSON.stringify(readCart(key)) !== cart) throw Error('Cart changed. Review it before submitting.')
        const attempt = { id: crypto.randomUUID(), cart, method, total }
        // Keep the address in this tab only. Other tabs can check the receipt.
        sessionStorage.setItem(draftKey, JSON.stringify({ id: attempt.id, owner: key, data }))
        localStorage.setItem(pendingKey, JSON.stringify(attempt))
        return attempt
      }
      const attempt = navigator.locks ? await navigator.locks.request(pendingKey, reserve) : reserve()
      if (attempt) await send(attempt, data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function send(attempt, data) {
    try {
      let result = await orderApi.create(data, attempt.id)
      if (attempt.method === 'razorpay-test' && result.checkout) {
        const proof = await openTestCheckout(result.checkout, attempt.total)
        if (stored(localStorage, pendingKey)?.id !== attempt.id) throw Error('Checkout changed. Check My Orders.')
        result = await orderApi.create({ ...data, proof }, attempt.id)
      }
      if (!result.success || !result.data) throw Error('Unconfirmed checkout')
      finish(key, pendingKey, attempt)
      navigate('/orders', { replace: true })
    } catch (err) {
      if ([400, 422].includes(err.status) && !pending) {
        forget(pendingKey, attempt.id)
        setError(err.message)
      } else {
        setPending(attempt)
        setCheck(n => n + 1)
        setError(err.status || attempt.method === 'razorpay-test' ? err.message : 'Response interrupted. Check the order before retrying.')
      }
    }
  }

  async function recover(close) {
    setLoading(true)
    setError('')
    try {
      if (close) {
        const result = await orderApi.attempt(pending.id, true)
        if (result.state !== 'closed') throw Error('Check order status again.')
        forget(pendingKey, pending.id)
        setPending(null)
      } else if (retryable) {
        await send(pending, draft.data)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f9f6] py-7 text-green-950">
      <section className="km-container">
        {offerId ? <header className="mb-6">
          <Link to={'/offers?id='+offerId} className="font-semibold text-green-800">← Offers &amp; chat</Link>
          <h1 className="my-2 text-3xl font-bold">Wholesale checkout</h1>
          <p className="rounded-xl bg-green-100 p-4 font-medium tabular-nums">{expired ?
            'Stock hold ended. Review the crop or make a new offer.' :
            'Agreed rate · Stock held for '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' · Your regular cart stays separate.'}</p>
        </header> : <ReviewHeader checkout />}
        {pending ? (
          <div className="mx-auto max-w-2xl rounded-2xl bg-white p-8 shadow-sm">
            <h2 className="text-xl font-bold">Check your previous checkout</h2>
            <p className="mt-3">₹{formatPrice(pending.total)} · {pending.method === 'cod' ? 'Cash on delivery' : 'Test payment'}</p>
            <p className="my-3 text-gray-600">We check for an existing order before starting another checkout. Closing an attempt blocks late submissions and keeps your cart.</p>
            {pending.method === 'razorpay-test' && <p>Retry the same checkout to verify a missed payment before closing. Closing does not refund a test payment.</p>}
            {pending.method === 'upi-lab' && <p>Closing requests a demo refund check for any unmatched debit. Keep UPI Lab running and verify the ledger.</p>}
            {error && <p role="alert" className="my-3 text-red-700">{error}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <button disabled={loading} className="rounded-lg bg-green-700 px-4 py-2 text-white" onClick={() => { setError(''); setCheck(n => n + 1) }}>Check status</button>
              {retryable && JSON.stringify(cartItems) === pending.cart &&
                <button disabled={loading} className="font-semibold text-green-800" onClick={() => recover(false)}>Retry same checkout</button>}
              <button disabled={loading} className="underline" onClick={() => recover(true)}>Close attempt</button>
              <Link to="/orders" className="underline">My Orders</Link>
            </div>
          </div>
        ) : cartItems.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-sm p-8 text-center">
            <h2 className="text-2xl font-bold text-gray-900">
              Your cart is empty
            </h2>
            <Link
              to="/marketplace"
              className="inline-block mt-5 px-6 py-3 bg-green-600 text-white rounded-lg font-semibold"
            >
              Explore Marketplace
            </Link>
          </div>
        ) : (
          <form onSubmit={placeOrder}>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0 space-y-5">
                <TransportChoice rows={rows} pickup={pickup} setPickup={setPickup} disabled={loading}/>
                <div className="km-panel">
                  <h2 className="flex items-center gap-3 text-xl font-bold">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-green-800 text-sm text-white">1</span> {pickup?'Pickup contact':'Delivery address'}
                  </h2>

                  {!pickup && <CheckoutAddresses disabled={loading} choose={entry=>{setForm(entry);setArea(null);setError("")}}/>}
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="fullName" className="block text-sm font-semibold text-gray-700 mb-2">
                        Full Name
                      </label>
                      <input
                        id="fullName"
                        name="fullName"
                        value={form.fullName}
                        onChange={handleChange}
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={100}
                        placeholder="Enter your name"
                        className="w-full min-w-0 px-4 py-3 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="mobile" className="block text-sm font-semibold text-gray-700 mb-2">
                        Mobile Number {contact?.contact && contact.phone === form.mobile && <span className="text-green-700"> · OTP confirmed</span>}
                      </label>
                      <input
                        id="mobile"
                        name="mobile"
                        value={form.mobile}
                        onChange={handleChange}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        required
                        maxLength={10}
                        placeholder="10-digit mobile number"
                        className="w-full min-w-0 px-4 py-3 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    {!pickup && <>
                    <div className="md:col-span-2">
                      <label htmlFor="address" className="block text-sm font-semibold text-gray-700 mb-2">
                        Address
                      </label>
                      <textarea
                        id="address"
                        name="address"
                        value={form.address}
                        onChange={handleChange}
                        rows={3}
                        autoComplete="street-address"
                        required
                        maxLength={300}
                        placeholder="House no, street, village/city..."
                        className="w-full min-w-0 px-4 py-3 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="city" className="block text-sm font-semibold text-gray-700 mb-2">
                        City
                      </label>
                      <input
                        id="city"
                        name="city"
                        value={form.city}
                        onChange={handleChange}
                        type="text"
                        autoComplete="address-level2"
                        required
                        maxLength={100}
                        placeholder="Enter city"
                        className="w-full min-w-0 px-4 py-3 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="pinCode" className="block text-sm font-semibold text-gray-700 mb-2">
                        PIN Code
                      </label>
                      <input
                        id="pinCode"
                        name="pinCode"
                        value={form.pinCode}
                        onChange={handleChange}
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        required
                        maxLength={6}
                        placeholder="6-digit PIN code"
                        className="w-full min-w-0 px-4 py-3 border border-slate-200 bg-slate-50 rounded-xl focus:bg-white outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div></>}
                  </div>
                </div>

                <section className="km-panel grid grid-cols-1 gap-4">
                  <h2 className="flex items-center gap-3 text-xl font-bold"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-green-800 text-sm text-white">2</span> {pickup?'Pickup details':'Delivery requirements'}</h2>
                  {limited && <Destination area={area} setArea={setArea} disabled={loading}/>}
                  {quoteError ? <p role="alert">{quoteError} <Link to="/cart" className="underline">Review cart</Link></p> :
                    !rows ? <p role="status">Checking farm limits…</p> :
                    checks.map(({item,row,issue,correction})=><div key={item.id} className={"rounded-xl border p-4 text-sm wrap-anywhere "+(issue?"border-amber-200 bg-amber-50":"border-green-900/10 bg-green-50")}>
                      <strong>{item.name} · {item.quantity} kg {item.rate && "· "+item.rate.tier}</strong>
                      {row && <p>{row?.payment==='online'?'Online only':row?.payment==='cod'?'COD only':'COD or online'}
                        {row?.rangeKm && ' · '+row.rangeKm+' km limit'}
                        {row?.distanceKm!=null && ' · ~'+row.distanceKm+' km away · '+row.minimumKg+' kg minimum'}</p>}
                      <TripDetails row={row}/>
                      {issue && <p className="mt-2 text-amber-900">{issue}</p>}
                      {row?.possible && <p>Allowed for this batch · {row.minimumKg}–{row.maximumKg} kg</p>}
                      {correction &&
                        <button type="button" className="km-button km-outline mt-3" disabled={loading}
                          onClick={()=>increase(item,correction)}>Set {correction} kg and recalculate</button>}
                    </div>)}
                  <Link to="/about" className="text-sm font-semibold text-green-800 underline">Delivery, return & payment terms</Link>
                </section>
                <div className="km-panel">
                  <h2 className="flex items-center gap-3 text-xl font-bold">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-green-800 text-sm text-white">3</span> Payment method
                  </h2>

                  {rows && !method && policy!=='loading' && <p role="alert" className="my-4 text-amber-900">No common payment option is available. Check the crop terms and order incompatible items separately.</p>}
                  {policy === 'loading' && <p role="status">Checking payment methods…</p>}
                  {policy === 'error' && <p role="alert">Payment options unavailable. Reload before ordering.</p>}
                  {policy === 'prepaid' && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-amber-950">
                    {method ? 'Prepayment required. Orders are placed after the test provider confirms payment.' :
                      'Prepayment required. Checkout is unavailable because no payment provider is connected.'}
                  </p>}
                  {cod && <label className="mt-5 flex items-center gap-3 rounded-xl border border-slate-200 has-checked:border-green-600 has-checked:bg-green-50 has-checked:ring-1 has-checked:ring-green-600 cursor-pointer p-4">
                    <input type="radio" name="method" checked={method === 'cod'} disabled={loading}
                      onChange={() => { setMethod('cod'); setError('') }} />
                    <span><strong>{pickup?'Cash at pickup':'Cash on Delivery'}</strong><br />Pay when you receive your order.</span>
                  </label>}
                  {online && razorpay && (
                    <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 has-checked:border-green-600 has-checked:bg-green-50 has-checked:ring-1 has-checked:ring-green-600 cursor-pointer p-4">
                      <input type="radio" name="method" className="mt-1" checked={method === 'razorpay-test'}
                        disabled={loading} onChange={() => { setMethod('razorpay-test'); setError('') }} />
                      <span><strong>Online payment · Razorpay Test Mode</strong><br />
                        Use test details only. No real money moves. A successful test creates orders and reduces test inventory.
                      </span>
                    </label>
                  )}
                  {cod && !razorpay && !lab && !simulator && (
                    <p className="mt-3 text-sm text-gray-600">Online payment is unavailable here. No advance payment is required.</p>
                  )}
                  {online && lab && (
                    <label className="mt-4 flex items-start gap-3 rounded-xl border border-slate-200 has-checked:border-green-600 has-checked:bg-green-50 has-checked:ring-1 has-checked:ring-green-600 cursor-pointer p-4">
                      <input type="radio" name="method" className="mt-1" checked={method === 'upi-lab'} disabled={loading}
                        onChange={() => { setMethod('upi-lab'); setError('') }} />
                      <span><strong>UPI Lab · Demo checkout</strong><br />
                        Uses a separate test server on this laptop. Only demo funds and local stock change.
                        Use dummy delivery details. Never enter a real PIN.
                      </span>
                    </label>
                  )}
                  {online && simulator && (
                    <fieldset disabled={loading} className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4">
                      <legend className="px-2 font-semibold text-amber-900">Local payment simulator</legend>
                      <p className="text-sm text-amber-950">No money moves. Approval creates local orders and reduces local stock. Use dummy delivery details.</p>
                      <div className="mt-3 flex flex-wrap gap-4">
                        {['approve', 'decline', 'cancel'].map(option => (
                          <label className="flex items-center gap-2 font-medium capitalize" key={option}>
                            <input type="radio" name="method" checked={method === option}
                              onChange={() => { setMethod(option); setError('') }} />
                            {option}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </div>
              </div>

              <OrderReview items={priced} total={total} checkout>
                  {method && <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
                    <span className="text-slate-600">Payment</span><strong>{method==='cod'?(pickup?'Cash at pickup':'Cash on delivery'):method==='razorpay-test'?'Razorpay · Test':method==='upi-lab'?'UPI Lab · Demo':'Simulator'}</strong>
                  </div>}
                  {error && (
                    <p role="alert" className="mt-4 text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={blocked || !method || loading || cartItems.length === 0}
                    className="km-button mt-5 w-full disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Processing…' : expired ? 'Hold ended' : blocked ? 'Check delivery' : !method ? 'Check payment options' : method === 'cod' ? 'Place Order' : method === 'razorpay-test' ? 'Open Razorpay Test Mode' : 'Run test payment'}
                  </button>

                  <Link
                    to={offerId?'/offers?id='+offerId:'/cart'}
                    className="mt-3 block text-center text-green-700 font-semibold hover:text-green-800"
                  >
                    {offerId?'← Back to offer':'← Back to Cart'}
                  </Link>
              </OrderReview>
            </div>
          </form>
        )}
      </section>
    </main>
  )
}

export default Checkout
