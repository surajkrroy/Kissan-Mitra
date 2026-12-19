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

  const formatPrice = (amount) =>
    Number(amount).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })

  return (
    <div className="min-h-screen bg-gray-50">
      <section className="bg-green-700 text-white">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <h1 className="text-4xl font-bold">Shopping Cart</h1>
          <p className="mt-2 text-green-100">
            Review your selected crops before checkout.
          </p>
        </div>
      </section>

      {cartItems.length === 0 ? (
        <section className="max-w-4xl mx-auto px-6 py-20 text-center">
          <div className="text-7xl">🛒</div>
          <h2 className="mt-6 text-3xl font-bold text-gray-900">
            Your cart is empty
          </h2>
          <p className="mt-3 text-gray-500">
            Explore the marketplace and add some fresh crops.
          </p>
          <Link
            to="/marketplace"
            className="inline-block mt-6 px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700"
          >
            Explore Marketplace
          </Link>
        </section>
      ) : (
        <section className="max-w-7xl mx-auto px-6 py-10">
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-5">
              {cartItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl shadow-sm p-6"
                >
                  <div className="flex flex-col sm:flex-row gap-5">
                    <div className="w-full sm:w-32 h-32 bg-green-50 rounded-xl flex items-center justify-center overflow-hidden">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-6xl">
                          {item.emoji || '🌾'}
                        </span>
                      )}
                    </div>

                    <div className="flex-1">
                      <div className="flex justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-bold text-gray-900">
                            {item.name}
                          </h2>
                          <p className="mt-1 text-sm text-gray-500">
                            Farmer: {item.farmer || 'Local Farmer'}
                          </p>
                          {item.location && (
                            <p className="mt-1 text-sm text-gray-500">
                              Location: {item.location}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="text-red-500 hover:text-red-700 font-semibold"
                        >
                          Remove
                        </button>
                      </div>

                      <p className="mt-4 text-lg font-bold text-green-700">
                        ₹{formatPrice(item.price)} / kg
                      </p>

                      <div className="mt-4 flex items-center gap-3">
                        <span className="text-sm text-gray-500">
                          Quantity:
                        </span>

                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, -1)}
                          disabled={item.quantity <= 1}
                          className="w-9 h-9 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40"
                        >
                          −
                        </button>

                        <span className="font-semibold">
                          {item.quantity} kg
                        </span>

                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          disabled={
                            Number(item.quantity) + 1 >
                            Number(item.stock ?? item.quantityKg ?? Infinity)
                          }
                          className="w-9 h-9 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="sm:text-right">
                      <p className="text-sm text-gray-500">Item Total</p>
                      <p className="mt-1 text-xl font-bold text-gray-900">
                        ₹{formatPrice(item.price * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="bg-white rounded-2xl shadow-sm p-6 sticky top-24">
                <h2 className="text-xl font-bold text-gray-900">
                  Order Summary
                </h2>

                <div className="mt-6 space-y-4">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span>₹{formatPrice(total)}</span>
                  </div>

                  <div className="flex justify-between text-gray-600">
                    <span>Delivery</span>
                    <span className="text-green-600 font-semibold">Free</span>
                  </div>

                  <div className="border-t border-gray-200 pt-4 flex justify-between">
                    <span className="font-bold text-gray-900">Total</span>
                    <span className="text-2xl font-bold text-green-700">
                      ₹{formatPrice(total)}
                    </span>
                  </div>
                </div>

                <Link
                  to="/checkout"
                  className="mt-6 block w-full px-6 py-3 bg-green-600 text-white rounded-lg font-semibold hover:bg-green-700 transition text-center"
                >
                  Proceed to Checkout
                </Link>

                <Link
                  to="/marketplace"
                  className="mt-3 block w-full px-6 py-3 border border-green-600 text-green-700 rounded-lg font-semibold text-center hover:bg-green-50 transition"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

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

export default Cart