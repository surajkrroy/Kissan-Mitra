import { openTestCheckout } from '../services/razorpayTest'
import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
  const { user } = useContext(SessionContext)
  const key = cartKey(user)
  const [cartItems, setCartItems] = useState(() => readCart(key))
  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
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
  const [method, setMethod] = useState('cod')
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
      .then(data => { setSimulator(data.simulator === true); setLab(data.upiLab === true); setRazorpay(data.razorpayTest === true) })
      .catch(() => setSimulator(false))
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


  const total = cartItems.reduce(
    (sum, item) =>
      sum + Number(item.price || 0) * Number(item.quantity || 0),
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
    if (loading) return
    setError('')

    if (cartItems.length === 0) {
      setError('Your cart is empty.')
      return
    }

    if (
      !form.fullName.trim() ||
      !form.mobile.trim() ||
      !form.address.trim() ||
      !form.city.trim() ||
      !form.pinCode.trim()
    ) {
      setError('Please fill in all delivery address fields.')
      return
    }

    if (!/^[6-9]\d{9}$/.test(form.mobile.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.')
      return
    }

    if (!/^\d{6}$/.test(form.pinCode.trim())) {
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

    const items = cartItems.map((item) => ({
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


    const deliveryAddress = [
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
    const data = { items, deliveryAddress, ...payment }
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
    <div className="min-h-screen bg-gray-50">
      <section className="bg-green-700 text-white">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <h1 className="text-4xl font-bold">Checkout</h1>
          <p className="mt-2 text-green-100">
            Complete your order securely.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 py-10">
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
            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2 space-y-6">
                <div className="bg-white rounded-2xl shadow-sm p-6">
                  <h2 className="text-xl font-bold text-gray-900">
                    1. Delivery Address
                  </h2>

                  <div className="mt-6 grid md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Full Name
                      </label>
                      <input
                        name="fullName"
                        value={form.fullName}
                        onChange={handleChange}
                        type="text"
                        autoComplete="name"
                        required
                        maxLength={100}
                        placeholder="Enter your name"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Mobile Number
                      </label>
                      <input
                        name="mobile"
                        value={form.mobile}
                        onChange={handleChange}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        required
                        maxLength={10}
                        placeholder="10-digit mobile number"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Address
                      </label>
                      <textarea
                        name="address"
                        value={form.address}
                        onChange={handleChange}
                        rows={3}
                        autoComplete="street-address"
                        required
                        maxLength={300}
                        placeholder="House no, street, village/city..."
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        City
                      </label>
                      <input
                        name="city"
                        value={form.city}
                        onChange={handleChange}
                        type="text"
                        autoComplete="address-level2"
                        required
                        maxLength={100}
                        placeholder="Enter city"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        PIN Code
                      </label>
                      <input
                        name="pinCode"
                        value={form.pinCode}
                        onChange={handleChange}
                        type="text"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        required
                        maxLength={6}
                        placeholder="6-digit PIN code"
                        className="w-full px-4 py-3 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm p-6">
                  <h2 className="text-xl font-bold text-gray-900">
                    2. Payment Method
                  </h2>

                  <label className="mt-5 flex items-center gap-3 rounded-xl border border-green-600 bg-green-50 p-4">
                    <input type="radio" name="method" checked={method === 'cod'} disabled={loading}
                      onChange={() => { setMethod('cod'); setError('') }} />
                    <span><strong>Cash on Delivery</strong><br />Pay when your order arrives.</span>
                  </label>
                  {razorpay && (
                    <label className="mt-4 flex items-start gap-3 rounded-xl border border-blue-300 bg-blue-50 p-4">
                      <input type="radio" name="method" className="mt-1" checked={method === 'razorpay-test'}
                        disabled={loading} onChange={() => { setMethod('razorpay-test'); setError('') }} />
                      <span><strong>Online payment · Razorpay Test Mode</strong><br />
                        Use test details only. No real money moves. A successful test creates orders and reduces development stock.
                      </span>
                    </label>
                  )}
                  {!razorpay && !lab && !simulator && (
                    <p className="mt-3 text-sm text-gray-600">Online payment is unavailable here. No advance payment is required.</p>
                  )}
                  {lab && (
                    <label className="mt-4 flex items-start gap-3 rounded-xl border border-indigo-300 bg-indigo-50 p-4">
                      <input type="radio" name="method" className="mt-1" checked={method === 'upi-lab'} disabled={loading}
                        onChange={() => { setMethod('upi-lab'); setError('') }} />
                      <span><strong>UPI Lab · Demo checkout</strong><br />
                        Uses a separate test server on this laptop. Only demo funds and local stock change.
                        Use dummy delivery details. Never enter a real PIN.
                      </span>
                    </label>
                  )}
                  {simulator && (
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

              <div>
                <div className="bg-white rounded-2xl shadow-sm p-6 sticky top-24">
                  <h2 className="text-xl font-bold text-gray-900">
                    Order Summary
                  </h2>

                  <div className="mt-6 space-y-5">
                    {cartItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-4"
                      >
                        <div className="w-16 h-16 bg-green-50 rounded-lg flex items-center justify-center overflow-hidden">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-3xl">
                              {item.emoji || '🌾'}
                            </span>
                          )}
                        </div>

                        <div className="flex-1">
                          <h3 className="font-semibold text-gray-900">
                            {item.name}
                          </h3>
                          <p className="text-sm text-gray-500">
                            {item.quantity} kg × ₹{formatPrice(item.price)}
                          </p>
                        </div>

                        <p className="font-semibold">
                          ₹{formatPrice(item.price * item.quantity)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 pt-5 border-t border-gray-200 space-y-4">
                    <div className="flex justify-between text-gray-600">
                      <span>Subtotal</span>
                      <span>₹{formatPrice(total)}</span>
                    </div>

                    <div className="flex justify-between text-gray-600">
                      <span>Delivery</span>
                      <span className="text-green-600 font-semibold">
                        Free
                      </span>
                    </div>

                    <div className="pt-4 border-t border-gray-200 flex justify-between">
                      <span className="font-bold text-gray-900">Total</span>
                      <span className="text-2xl font-bold text-green-700">
                        ₹{formatPrice(total)}
                      </span>
                    </div>
                  </div>

                  {new Set(cartItems.map(item => item.farmerId).filter(Boolean)).size > 1 && (
                    <p className="mt-3 text-sm text-green-800">Each farmer will receive a separate order.</p>
                  )}

                  {error && (
                    <p role="alert" className="mt-4 text-sm text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || cartItems.length === 0}
                    className="mt-6 w-full px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Processing…' : method === 'cod' ? 'Place Order' : method === 'razorpay-test' ? 'Open Razorpay Test Mode' : 'Run test payment'}
                  </button>

                  <Link
                    to="/cart"
                    className="mt-3 block text-center text-green-700 font-semibold hover:text-green-800"
                  >
                    ← Back to Cart
                  </Link>
                </div>
              </div>
            </div>
          </form>
        )}
      </section>

      <footer className="bg-gray-900 text-white py-8">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <h2 className="text-xl font-bold text-green-400">Kissan Mitra</h2>
          <p className="mt-2 text-gray-400">
            Connecting farmers directly with buyers.
          </p>
          <p className="mt-5 text-gray-500 text-sm">
            © 2026 Kissan Mitra. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default Checkout