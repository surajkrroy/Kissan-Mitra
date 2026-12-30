import { MandiComparison } from '../components/MandiComparison'
import { quantityWindow, capacity } from '../../../backend/src/modules/catalogue/load.mjs'
import { TransportChoice } from '../components/Transport'
import { perKg, priceCart, stepBy, linePaise } from '../services/trade'
import { useQuote } from '../services/useQuote'
import { Terms, Destination } from '../components/Delivery'
import { CustomerReviews } from '../components/CustomerReviews'
import CropCard, { CropImage, SaveCrop } from '../components/CropCard'
import Icon from '../components/Icon'
import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom'
import { productApi, SessionContext } from '../services/apiClient'

function ProductDetails() {
  const { id } = useParams()
  return <ProductView key={id} id={id} />
}

function ProductView({ id }) {
  const { user } = useContext(SessionContext)
  const key = cartKey(user)
  const navigate = useNavigate()
  const { state } = useLocation()
  const market = typeof state?.market === "string" && state.market.startsWith("?") ? state.market : ""
  const [product, setProduct] = useState(null)
  const [related, setRelated] = useState([])
  useEffect(() => {
    if (!product?.category) return
    let active = true
    productApi.list({ category: product.category, limit: 5 }).then(({ data }) => {
      if (active) setRelated(data.filter(row => row._id !== product._id).slice(0, 4))
    }).catch(() => { if (active) setRelated([]) })
    return () => { active = false }
  }, [product])

  const [chosen, setQuantity] = useState(null)
  const [pickup,setPickup]=useState(false)
  const {area,setArea,rows,error:quoteError} = useQuote(!pickup && user?.role==='buyer' && product?.delivery ? [id] : [])
  const delivery = rows?.[0]
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    productApi
      .get(id)
      .then((response) => {
        if (active) {
          setProduct(response.data)
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Product load nahi hua.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  function addToCart(goToCheckout = false) {
    if (!product || !valid) return

    setError('')

    const stock = Number(product.quantityKg)
    const selectedQuantity = Number(quantity)

    if (product.status !== 'active' || stock < 1) {
      setError('Ye product abhi available nahi hai.')
      return
    }

    if (
      !Number.isFinite(selectedQuantity) ||
      selectedQuantity < 1 ||
      !Number.isInteger(selectedQuantity)
    ) {
      setError('Valid quantity select karo.')
      return
    }

    try {
      const existingCart = readCart(key)

      const existingItem = existingCart.find(
        (item) => String(item.id) === String(product._id)
      )

      const newQuantity =
        Number(existingItem?.quantity || 0) + selectedQuantity

      if (newQuantity > stock) {
        setError(`Is product ka available stock ${stock} kg hai.`)
        return
      }

      const cartItem = {
        id: String(product._id),
        name: product.name,
        trade: product.trade,
        price: Number(product.pricePerKg),
        quantity: newQuantity,
        stock,
        quantityKg: stock,
        farmerId: product.farmer?._id,
        farmer: product.farmer?.name || 'Registered Farmer',
        location: product.location,
        category: product.category,
        paymentMode: product.paymentMode,
        delivery: product.delivery,
        imageUrl: product.imageUrl || '',
      }

      const updatedCart = existingItem
        ? existingCart.map((item) =>
            String(item.id) === String(product._id)
              ? cartItem
              : item
          )
        : [...existingCart, cartItem]

      localStorage.setItem(key, JSON.stringify(updatedCart))

      if (goToCheckout) {
        navigate(pickup?'/checkout?receive=pickup':'/checkout')
      } else {
        navigate(pickup?'/cart?receive=pickup':'/cart')
      }
    } catch (err) {
      setError(err.message || 'Cart update nahi ho paya.')
    }
  }

  if (loading) {
    return (
      <main className="p-10 text-center">
        Product load ho raha hai...
      </main>
    )
  }

  if (error && !product) {
    return (
      <main className="p-10 text-center">
        <p className="text-red-600">{error}</p>
        <Link
          to="/marketplace"
          className="mt-4 inline-block text-green-700 underline"
        >
          Back to Marketplace
        </Link>
      </main>
    )
  }

  if (!product) return null

  const stock = Number(product.quantityKg) || 0
  const price = Number(product.pricePerKg) || 0
  const cart = readCart(key)
  const inCart = cart.find(row => row.id === id)?.quantity || 0
  const t=product.trade
  const preview = n => priceCart([...cart.filter(i=>i.id!==id),{
    id,farmerId:product.farmer?._id,category:product.category,name:product.name,paymentMode:product.paymentMode,trade:t,quantity:inCart+n,price
  }]).at(-1)
  const batch = t ? preview(1).rate : null
  const otherKg = batch ? batch.groupKg-inCart-1 : 0
  const offset=otherKg+inCart
  const vehicle=pickup ? undefined : product.delivery?.vehicle
  const deliveryMin=pickup ? product.pickupKg : delivery?.minimumKg || product.delivery?.bands?.[0] || product.delivery?.minimumKg || 1
  const bounds=quantityWindow({
    stock, minimum:Math.max(inCart+1,deliveryMin,batch?.minimumKg || 1),
    maximum:batch?.maximumKg ?? (vehicle || pickup ? 5000 : Infinity),
    threshold:batch?.threshold, otherKg, cashOnly:batch?.cashOnly, vehicle,
  })
  const available=bounds.possible && !batch?.conflict ? bounds.maximumKg-inCart : 0
  const minimum=bounds.minimumKg-inCart
  const quantity = chosen ?? minimum
  const selected=preview(Number(quantity))
  const rate=selected.rate
  const bulk=rate?.tier==='wholesale'
  const blocked=bulk && batch.cashOnly
  const next=n=>change(Math.min(available,Math.max(minimum,Math.floor(Number(quantity))+stepBy(selected,n))))
  const valid = !(area && !pickup && product.delivery && user && (!delivery || delivery.issue)) && !rate?.issue && !blocked && product.status === 'active' && Number.isInteger(Number(quantity)) &&
    Number(quantity) >= minimum && Number(quantity) <= available
  const buyer = !user || user.role === 'buyer'
  const total = linePaise(selected.price,Number(quantity))/100
  const categoryPath = '/marketplace?category=' + encodeURIComponent(product.category)

  function change(value) {
    setQuantity(value)
    setError('')
  }

  return <main className="min-h-screen bg-[#f7f9f6] text-green-950">
    <div className="km-container py-7">
      <nav className="mb-5 flex flex-wrap gap-3 text-sm font-semibold text-green-700" aria-label="Breadcrumb">
        <Link to={'/marketplace' + market}>← Back to Marketplace</Link>
        <span aria-hidden="true">/</span><Link to={categoryPath}>{product.category}</Link>
      </nav>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="km-panel grid gap-5 md:grid-cols-2">
          <div className="relative min-w-0">
            <SaveCrop product={product} />
            <CropImage product={product} className="aspect-[5/4] w-full rounded-2xl md:aspect-square object-cover" />
          </div>
          <div className="min-w-0 wrap-anywhere">
            <span className="inline-block rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">{product.category}</span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{product.name}</h1>
            <p className="my-4 text-3xl font-bold text-green-700">₹{selected.price} <span className="text-base font-normal">/ kg</span></p>
            <dl className="grid grid-cols-2 gap-4 border-y border-slate-100 py-4 text-sm">
              <div><dt className="text-slate-600">Available stock</dt><dd className="mt-1 font-bold">{stock} kg</dd></div>
              <div><dt className="text-slate-600">Harvest date</dt><dd className="mt-1 font-bold">{product.harvestDate ?
                new Date(product.harvestDate).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }) : 'Not listed'}</dd></div>
            </dl>
            {t && <div className="mt-3 space-y-1 rounded-xl bg-green-950 p-4 text-sm text-white">
              <strong>{t.variety} · Grade {t.grade}</strong>
              <p>Retail ₹{price}/kg · {t.minimum} kg minimum</p>
              {product.paymentMode!=='cod' && t.maximum>=t.threshold ?
                <p>Wholesale ₹{perKg(t.wholesale,t.unitKg)}/kg from {t.threshold} kg · 5 kg steps · Online only</p> :
                <p>Retail only</p>}
              <p>Farmer limit · {t.maximum} kg per crop</p>
            </div>}
            <Terms product={product}/>
            <h2 className="mt-4 font-bold">About this crop</h2>
            <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-slate-600">{product.description || 'No description supplied.'}</p>
          </div>
          <section className="flex flex-wrap items-center gap-3 rounded-xl bg-green-50 p-4 md:col-span-2">
            <span className="grid size-11 place-items-center rounded-full bg-green-800 text-white"><Icon name="Leaf" /></span>
            <div className="min-w-0 flex-1 wrap-anywhere">
              <p className="text-xs text-slate-600">Listed by</p>
              <h2 className="font-bold">{product.farmer?.name || 'Farmer'}</h2>
              <p className="text-sm">{product.location}</p>
            </div>
            <Link className="text-sm font-semibold text-green-700" to={'/marketplace?location=' + encodeURIComponent(product.location)}>More from this area →</Link>
          </section>
        </div>
        <aside className="km-panel overflow-hidden p-0 sm:p-0">
          <h2 className="flex items-center gap-3 bg-green-950 px-5 py-4 text-lg font-semibold text-white"><Icon name="Cart"/>Order options</h2>
          <div className="p-5">
          {buyer ? <>
            <TransportChoice rows={[product]} pickup={pickup} setPickup={value=>{setPickup(value);change(null)}}/>
            {!pickup && product.delivery && user && <div className="mb-4 space-y-2 text-sm">
              {area ? <details className="rounded-xl border border-green-900/10 px-3 py-2">
                <summary className="cursor-pointer py-1 font-semibold text-green-800">Change delivery area</summary>
                <Destination area={area} setArea={setArea}/>
              </details> : <Destination area={area} setArea={setArea}/>}
              <p role="status" className="font-medium">{quoteError || delivery?.issue || (delivery?.distanceKm!=null ? 'About '+delivery.distanceKm+' km away · Minimum '+delivery.minimumKg+' kg' : delivery ? 'Review delivery at checkout.' : 'Checking delivery…')}</p>
            </div>}
            {vehicle && capacity(vehicle)>0 && <p className="mb-3 rounded-xl bg-green-50 p-3 text-sm">
              {capacity(vehicle)} kg per trip · Up to {vehicle.maxTrips} trips
              {valid && ' · '+Math.ceil((inCart+Number(quantity))/capacity(vehicle))+' needed for this batch'}
            </p>}
            <label htmlFor="kg" className="font-bold">Quantity (kg)</label>
            <div className="my-3 flex items-center overflow-hidden rounded-xl border border-slate-200">
              <button className="size-12 bg-green-50 text-xl disabled:opacity-40" aria-label="Decrease quantity"
                disabled={!available || quantity <= minimum} onClick={() => next(-1)}>−</button>
              <input id="kg" className="min-w-0 flex-1 text-center font-bold" type="number" min={minimum} step="1"
                max={available} value={quantity} disabled={!available} onChange={e => change(e.target.value)} />
              <button className="size-12 bg-green-50 text-xl disabled:opacity-40" aria-label="Increase quantity"
                disabled={!available || quantity >= available} onClick={() => next(1)}>+</button>
            </div>
            <div className="mb-3 flex flex-wrap gap-2">
              {[...new Set([minimum,5,10,25,...(t?[t.threshold-offset]:[])])].filter(n=>n>=minimum && n<=available && !preview(n).rate?.issue).map(n=>
                <button key={n} aria-pressed={Number(quantity)===n} onClick={()=>change(n)}
                  className="min-h-11 rounded-xl border border-green-900/15 px-3 text-sm font-semibold aria-pressed:border-green-700 aria-pressed:bg-green-50">{n} kg</button>)}
            </div>
            <p className="text-sm text-slate-600">{inCart} kg in cart · {available} kg can be added</p>
            {inCart > 0 && <Link to="/cart" className="text-sm font-semibold underline">Review cart</Link>}
            {t && <p className="mt-2 text-sm text-green-800" aria-live="polite">{bulk?'Wholesale':'Retail'} · {rate.groupKg} kg across matching batches</p>}
            {blocked || rate?.issue ? <p className="mt-2 text-sm text-amber-900">{blocked?'A matching batch only accepts COD. Wholesale requires online payment.':rate.issue}</p> : !valid && !delivery?.issue && !quoteError && <p className="mt-2 text-sm text-amber-800">{available >= minimum ? 'Choose '+minimum+'–'+available+' kg in whole kilograms.' : 'No additional quantity fits. Review stock, cart and delivery limits.'}</p>}
            <div className="my-5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-green-50 p-4">
              <span>{inCart ? 'Added quantity' : 'Subtotal'}</span><output aria-live="polite" className="text-2xl font-bold text-green-800">{valid ? '₹' + total.toFixed(2) : '—'}</output>
            </div>
            {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
            <button className="km-button w-full disabled:opacity-50" onClick={() => addToCart(false)} disabled={!valid}><Icon name="Cart" />Add to Cart</button>
            <button className="km-button km-outline mt-3 w-full disabled:opacity-50" onClick={() => addToCart(true)} disabled={!valid}>{cart.length ? 'Add & review checkout' : 'Buy now'} →</button>
            {user?.role==='buyer' && t && product.paymentMode!=='cod' &&
              Math.ceil(Math.max(t.threshold,t.minimum)/5)*5<=Math.min(t.maximum,stock) &&
              <Link className="km-button km-outline mt-3 w-full" to={'/offers?product='+id+'&kg='+quantity}>Negotiate wholesale price</Link>}
            {stock >= 1 && product.samples?.mode!=='off' && (product.samples?.mode==='free' || product.paymentMode !== 'online') && <Link className="km-button mt-3 w-full bg-green-50 text-green-900 hover:bg-green-100"
              to={'/request-sample?product=' + id}><Icon name="Leaf" />{product.samples?.mode==='free'?'Request free sample':'Request sample'}</Link>}
          </> : <p>Only buyers can place an order.</p>}
          <a className="mt-5 flex items-center gap-2 text-sm font-semibold text-green-700" href="#mandi-comparison"><Icon name="Mandi Prices" />Compare mandi prices ↓</a>
          </div>
        </aside>
      </div>
      <MandiComparison product={product} price={valid ? selected.price : null} tier={rate?.tier}/>
      <CustomerReviews id={id} />
      {related.length > 0 && <section className="mt-8">
        <div className="mb-4 flex justify-between gap-2"><h2 className="text-xl font-bold">Related crops</h2>
          <Link className="font-semibold text-green-700" to={categoryPath}>View all →</Link></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {related.map(row => <CropCard key={row._id} product={row} />)}
        </div>
      </section>}
    </div>
  </main>
}

export default ProductDetails
