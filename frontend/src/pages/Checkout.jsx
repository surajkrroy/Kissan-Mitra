import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { orderApi, SessionContext } from '../services/apiClient'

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

  useEffect(() => {
    function sync(event) {
      if (event.key === key || event.key === null) setCartItems(readCart(key))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key])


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
    setLoading(true)
    try {
      await orderApi.create({ items, deliveryAddress })
      if (JSON.stringify(readCart(key)) === JSON.stringify(cartItems)) {
        localStorage.removeItem(key)
      }
      navigate('/orders', { replace: true })
    } catch (err) {
      setError(
        err?.message ||
          'Unable to place your order. Please check your login and try again.'
      )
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
        {cartItems.length === 0 ? (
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

                  <div className="mt-5 rounded-xl border border-green-600 bg-green-50 p-4">
                    <p className="font-semibold">Cash on Delivery</p>
                    <p className="text-sm text-gray-600">Pay when your order arrives.</p>
                  </div>
                  <p className="mt-3 text-sm text-gray-600">Online payment is currently unavailable.</p>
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
                    {loading ? 'Placing Order...' : 'Place Order'}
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