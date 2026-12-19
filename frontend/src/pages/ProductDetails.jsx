import { cartKey, readCart } from '../services/cart'
import { useContext, useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { productApi, SessionContext } from '../services/apiClient'

function ProductDetails() {
  const { id } = useParams()
  return <ProductView key={id} id={id} />
}

function ProductView({ id }) {
  const { user } = useContext(SessionContext)
  const key = cartKey(user)
  const navigate = useNavigate()

  const [product, setProduct] = useState(null)
  const [quantity, setQuantity] = useState(1)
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
    if (!product) return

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
        price: Number(product.pricePerKg),
        quantity: newQuantity,
        stock,
        quantityKg: stock,
        farmerId: product.farmer?._id,
        farmer: product.farmer?.name || 'Registered Farmer',
        location: product.location,
        category: product.category,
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
        navigate('/checkout')
      } else {
        navigate('/cart')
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
  const unavailable = product.status !== 'active' || stock < 1

  return (
    <div className="min-h-screen bg-gray-50">
      <section className="mx-auto max-w-7xl px-6 py-12">
        <Link
          to="/marketplace"
          className="font-semibold text-green-700 hover:text-green-800"
        >
          ← Back to Marketplace
        </Link>

        <div className="mt-8 grid gap-10 md:grid-cols-2">
          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <div className="flex h-[450px] items-center justify-center overflow-hidden rounded-2xl bg-green-50">
              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-[150px]">🌾</span>
              )}
            </div>
          </div>

          <div className="rounded-3xl bg-white p-8 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                {product.category}
              </span>

              <span className="text-sm font-semibold text-green-600">
                {unavailable ? 'Unavailable' : '✓ Available'}
              </span>
            </div>

            <h1 className="mt-5 text-4xl font-bold text-gray-900">
              {product.name}
            </h1>

            <p className="mt-4 text-3xl font-bold text-green-700">
              ₹{price.toFixed(2)} / kg
            </p>

            <div className="mt-8 rounded-xl bg-gray-50 p-5">
              <p className="text-sm text-gray-500">
                Available Quantity
              </p>
              <p className="mt-1 text-xl font-bold">
                {stock} kg
              </p>
            </div>

            <div className="mt-6">
              <h2 className="text-lg font-bold">
                Farmer Information
              </h2>
              <p className="mt-3 text-gray-700">
                Farmer: {product.farmer?.name || 'Registered Farmer'}
              </p>
              <p className="mt-2 text-gray-600">
                Location: {product.location}
              </p>
            </div>

            <div className="mt-6">
              <h2 className="text-lg font-bold">
                About This Product
              </h2>
              <p className="mt-2 leading-relaxed text-gray-600">
                {product.description ||
                  'Fresh crop directly from the farmer.'}
              </p>
            </div>

            <div className="mt-8">
              <label className="mb-2 block text-sm font-semibold text-gray-700">
                Quantity (kg)
              </label>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.max(1, q - 1))
                  }
                  disabled={quantity <= 1}
                  className="h-10 w-10 rounded-lg border disabled:opacity-40"
                >
                  −
                </button>

                <span className="min-w-20 text-center font-semibold">
                  {quantity} kg
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(Math.floor(stock), q + 1))
                  }
                  disabled={quantity + 1 > stock}
                  className="h-10 w-10 rounded-lg border disabled:opacity-40"
                >
                  +
                </button>
              </div>

              <p className="mt-3 text-lg font-bold text-green-700">
                Subtotal: ₹{(price * quantity).toFixed(2)}
              </p>
            </div>

            {user && user.role !== 'buyer' && <p className="mt-3 text-amber-800">Sign in as a buyer to place an order.</p>}
            {stock < 1 && <p className="mt-3 text-amber-800">Minimum order is 1 kg.</p>}
            {error && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => addToCart(false)}
                disabled={unavailable || (!!user && user.role !== 'buyer')}
                className="rounded-lg border border-green-600 px-6 py-3 font-semibold text-green-700 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add to Cart
              </button>

              <button
                type="button"
                onClick={() => addToCart(true)}
                disabled={unavailable || (!!user && user.role !== 'buyer')}
                className="rounded-lg bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-gray-900 py-8 text-white">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <h2 className="text-xl font-bold text-green-400">
            Kissan Mitra
          </h2>
          <p className="mt-2 text-gray-400">
            Connecting farmers directly with buyers.
          </p>
          <p className="mt-5 text-sm text-gray-500">
            © 2026 Kissan Mitra. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default ProductDetails