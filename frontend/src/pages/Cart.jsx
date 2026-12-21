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

  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) setCartItems(readCart(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])


  const saveCart = (updatedCart) => {
    setCartItems(updatedCart)
    localStorage.setItem(key, JSON.stringify(updatedCart))
  }

  const updateQuantity = (id, change) => {
    const updatedCart = cartItems
      .map((item) => {
        if (String(item.id) !== String(id)) return item

        const nextQuantity = Number(item.quantity) + change
        const maxStock = Number(item.stock ?? item.quantityKg ?? Infinity)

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

  const total = cartItems.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  )

  return <main className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      <ReviewHeader />
      {!cartItems.length ? <section className="km-panel text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-green-100"><Icon name="Cart"/></span>
        <h2 className="my-5 text-2xl font-bold">Your cart is empty</h2>
        <Link to="/marketplace" className="km-button">Explore Marketplace →</Link>
      </section> : <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        <section className="km-panel">
          <h2 className="text-xl font-bold">Selected crops ({cartItems.length})</h2>
          <ul className="mt-4 divide-y divide-green-900/10 border-y border-green-900/10">
            {cartItems.map(item => {
              const stock = Number(item.stock ?? item.quantityKg ?? Infinity)
              return <li key={item.id} className="flex gap-3 py-5 wrap-anywhere sm:gap-5">
                <CropImage product={item} className="size-14 shrink-0 rounded-xl object-cover sm:size-24" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link className="text-lg font-bold hover:underline" to={'/product/' + encodeURIComponent(item.id)}>{item.name}</Link>
                      <p className="mt-1 text-sm text-slate-600">{[item.farmer, item.location].filter(Boolean).join(' · ')}</p>
                      <p className="mt-1 text-sm font-medium text-green-700">{currency.format(item.price)} / kg</p>
                    </div>
                    <strong className="text-lg tabular-nums">{currency.format(item.price * item.quantity)}</strong>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-xl border border-green-900/20 text-sm font-semibold">
                      <button aria-label={'Decrease ' + item.name} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.id, -1)}
                        className="size-10 rounded-xl text-lg hover:bg-green-50 disabled:opacity-30">−</button>
                      <span className="min-w-14 text-center tabular-nums">{item.quantity} kg</span>
                      <button aria-label={'Increase ' + item.name} disabled={item.quantity + 1 > stock} onClick={() => updateQuantity(item.id, 1)}
                        className="size-10 rounded-xl text-lg hover:bg-green-50 disabled:opacity-30">+</button>
                    </div>
                    <button className="py-2 text-sm font-medium text-red-700 hover:underline" onClick={() => removeItem(item.id)}
                      aria-label={'Remove ' + item.name}>Remove</button>
                  </div>
                </div>
              </li>
            })}
          </ul>
          <p className="mt-4 text-sm text-slate-600">Prices and stock are checked again when you place your order.</p>
        </section>
        <OrderReview items={cartItems} total={total}>
          <Link to="/checkout" className="km-button mt-5 w-full">Proceed to Checkout →</Link>
          <Link to="/marketplace" className="km-button km-outline mt-3 w-full">Continue Shopping</Link>
        </OrderReview>
      </div>}
    </div>
  </main>
}

export default Cart
