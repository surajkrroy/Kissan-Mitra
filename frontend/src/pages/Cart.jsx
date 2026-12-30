import { priceCart, stepBy, lineAmount } from '../services/trade'
import { useQuote } from '../services/useQuote'
import {TransportChoice,TripDetails} from '../components/Transport'
import { Destination } from '../components/Delivery'
import { ReviewHeader, OrderReview } from "../components/OrderReview"
import Icon from "../components/Icon"
import { currency } from "../services/purchases"
import { CropImage } from '../components/CropCard'
import { SessionContext } from '../services/apiClient'
import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

function Cart() {
  const { user } = useContext(SessionContext)
  const key = cartKey(user)
  const [cartItems, setCartItems] = useState(() => readCart(key))

  const priced = priceCart(cartItems)
  const [pickup,setPickup]=useState(()=>new URLSearchParams(window.location.search).get('receive')==='pickup')
  const { area,setArea,rows,error:quoteError } = useQuote(user?.role==='buyer' ? cartItems.map(item=>item.id) : [],cartItems.map(i=>i.quantity),false,pickup)
  const [error,setError] = useState('')
  const limited = !pickup && rows?.some(row=>row.rangeKm)
  const incompatible = rows?.some(row=>row.payment==='online') && rows.some(row=>row.payment==='cod')
  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) setCartItems(readCart(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])


  const saveCart = (updatedCart) => {
    try {
      localStorage.setItem(key, JSON.stringify(updatedCart))
      setCartItems(updatedCart)
      setError('')
    } catch { setError('Unable to save changes. Check browser storage.') }
  }

  const updateQuantity = (id, change) => {
    const updatedCart = cartItems
      .map((item) => {
        if (String(item.id) !== String(id)) return item

        const nextQuantity = Number(item.quantity) + change
        const maxStock = Number(rows?.find(q=>q.id===item.id)?.stock ?? item.stock ?? item.quantityKg ?? Infinity)

        if (change > 0 && nextQuantity > maxStock) {
          return item
        }

        return {
          ...item,
          quantity: nextQuantity,
        }
      })
      .filter((item) => item.quantity > 0)

    saveCart(updatedCart)
  }

  const removeItem = (id) => {
    saveCart(cartItems.filter((item) => String(item.id) !== String(id)))
  }

  const total = priced.reduce(
    (sum, item) => sum + lineAmount(item),
    0
  )

  return <main className="min-h-screen bg-[#f7f9f6] py-7 text-green-950">
    <div className="km-container">
      <ReviewHeader />
      {!cartItems.length ? <section className="km-panel text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-green-100"><Icon name="Cart"/></span>
        <h2 className="my-5 text-2xl font-bold">Your cart is empty</h2>
        <Link to="/marketplace" className="km-button">Explore Marketplace →</Link>
      </section> : <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="km-panel">
          <h2 className="flex items-center gap-3 text-xl font-bold"><Icon name="Leaf"/>Selected crops <span className="rounded-full bg-green-50 px-3 py-1 text-sm">{cartItems.length}</span></h2>
          <TransportChoice rows={rows} pickup={pickup} setPickup={setPickup}/>
          {limited && <div className="mt-4"><Destination area={area} setArea={setArea}/></div>}
          {(error || quoteError || incompatible) && <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{error || quoteError || 'These farmers accept different payment methods. Order online-only and COD-only crops separately.'}</p>}
          <ul className="mt-4 divide-y divide-green-900/10 border-y border-green-900/10">
            {priced.map(item => {
              const row = rows?.find(q=>q.id===item.id)
              const minimum = row?.minimumKg || Math.max(item.delivery?.minimumKg || 1,item.rate?.minimumKg || 1)
              const mode = row?.payment || item.paymentMode
              const stock = row?.maximumKg ?? Math.min(item.rate?.maximumKg ?? Infinity,Number(row?.stock ?? item.stock ?? item.quantityKg ?? Infinity))
              return <li key={item.id} className="flex gap-3 py-5 wrap-anywhere sm:gap-5">
                <CropImage product={item} className="size-14 shrink-0 rounded-xl object-cover sm:size-28" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link className="text-lg font-bold hover:underline" to={'/product/' + encodeURIComponent(item.id)}>{item.name}</Link>
                      <p className="mt-1 text-sm text-slate-600">{[item.farmer, item.location].filter(Boolean).join(' · ')}</p>
                      <p className="mt-1 text-sm font-medium text-green-700">{item.rate ? "₹"+item.price : currency.format(item.price)} / kg</p>
                    </div>
                    <strong className="text-lg tabular-nums">{currency.format(lineAmount(item))}</strong>
                  </div>
                  <div className="mt-2 space-y-1 text-sm">
                    {item.rate && <p className="font-semibold capitalize text-green-800">{item.rate.tier} · {item.rate.groupKg} kg · {item.trade.variety} · {item.trade.grade}</p>}
                    {item.rate?.issue && <p className="text-amber-900">{item.rate.issue}</p>}
                    {mode && <p className="text-slate-600">{mode==='cod'?'COD only':mode==='online'?'Online only':'COD or online'}</p>}
                    <TripDetails row={row}/>
                    {row?.rangeKm && <p>Up to {row.rangeKm} km{row.distanceKm!=null && ' · About '+row.distanceKm+' km away'}</p>}
                    {row?.possible && <p>Allowed for this batch · {minimum}–{stock} kg</p>}
                    {row?.suggestedKg && row.issue && <p className="text-amber-900">{row.issue}</p>}
                    {row?.suggestedKg ? <button className="km-button km-outline mt-2"
                      onClick={()=>updateQuantity(item.id,row.suggestedKg-item.quantity)}>Set {row.suggestedKg} kg and recalculate</button> :
                      row?.issue ? <p className="text-amber-900">{row.issue}</p> :
                      stock<minimum || stock<item.quantity ? <p className="text-amber-900">Only {stock} kg available · {minimum} kg minimum</p> :
                      item.quantity<minimum ? <button className="km-button km-outline mt-2" onClick={()=>updateQuantity(item.id,minimum-item.quantity)}>Set minimum · {minimum} kg</button> :
                      minimum>1 && !row?.possible && <p className="font-semibold text-green-800">Minimum {minimum} kg</p>}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-xl border border-green-900/20 text-sm font-semibold">
                      <button aria-label={'Decrease ' + item.name} disabled={item.quantity + stepBy(item,-1) < (row?.possible ? minimum : 1)} onClick={() => updateQuantity(item.id, stepBy(item,-1))}
                        className="size-11 rounded-xl text-lg hover:bg-green-50 disabled:opacity-30">−</button>
                      <span className="min-w-14 text-center tabular-nums">{item.quantity} kg</span>
                      <button aria-label={'Increase ' + item.name} disabled={item.quantity + stepBy(item,1) > stock} onClick={() => updateQuantity(item.id, stepBy(item,1))}
                        className="size-11 rounded-xl text-lg hover:bg-green-50 disabled:opacity-30">+</button>
                    </div>
                    <button className="py-2 text-sm font-medium text-red-700 hover:underline" onClick={() => removeItem(item.id)}
                      aria-label={'Remove ' + item.name}>Remove</button>
                  </div>
                </div>
              </li>
            })}
          </ul>
          <p className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-900">Prices and stock are checked again when you place your order.</p>
        </section>
        <OrderReview items={priced} total={total}>
          <Link to={pickup?'/checkout?receive=pickup':'/checkout'} className="km-button mt-5 w-full">Proceed to Checkout →</Link>
          <Link to="/marketplace" className="km-button km-outline mt-3 w-full">Continue Shopping</Link>
        </OrderReview>
      </div>}
    </div>
  </main>
}

export default Cart
