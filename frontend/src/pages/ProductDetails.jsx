import { Terms } from '../components/Delivery'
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
  const inCart = readCart(key).find(row => row.id === id)?.quantity || 0
  const available = Math.max(0, Math.floor(stock) - inCart)
  const valid = product.status === 'active' && Number.isInteger(Number(quantity)) &&
    Number(quantity) > 0 && Number(quantity) <= available
  const buyer = !user || user.role === 'buyer'
  const total = Math.round(price * 100) * Number(quantity) / 100
  const categoryPath = '/marketplace?category=' + encodeURIComponent(product.category)

  function change(value) {
    setQuantity(value)
    setError('')
  }

  return <main className="min-h-screen bg-[#f5f9f7] text-green-950">
    <div className="km-container py-7">
      <nav className="mb-5 flex flex-wrap gap-3 text-sm font-semibold text-green-700" aria-label="Breadcrumb">
        <Link to={'/marketplace' + market}>← Back to Marketplace</Link>
        <span aria-hidden="true">/</span><Link to={categoryPath}>{product.category}</Link>
      </nav>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 gap-6 rounded-2xl border border-green-900/10 bg-white p-5 md:grid-cols-2">
          <div className="relative min-w-0">
            <SaveCrop product={product} />
            <CropImage product={product} className="aspect-[5/4] w-full rounded-xl object-cover" />
          </div>
          <div className="min-w-0 wrap-anywhere">
            <span className="inline-block rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">{product.category}</span>
            <h1 className="mt-3 text-3xl font-bold">{product.name}</h1>
            <Terms product={product}/>
            <p className="my-4 text-3xl font-bold text-green-700">₹{price.toFixed(2)} <span className="text-base font-normal">/ kg</span></p>
            <dl className="grid grid-cols-2 gap-4 border-y border-slate-100 py-4 text-sm">
              <div><dt className="text-slate-600">Available stock</dt><dd className="mt-1 font-bold">{stock} kg</dd></div>
              <div><dt className="text-slate-600">Harvest date</dt><dd className="mt-1 font-bold">{product.harvestDate ?
                new Date(product.harvestDate).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }) : 'Not listed'}</dd></div>
            </dl>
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
        <aside className="rounded-2xl border border-green-900/10 bg-white p-5 shadow-xs">
          {buyer ? <>
            <label htmlFor="kg" className="font-bold">Quantity (kg)</label>
            <div className="my-3 flex items-center overflow-hidden rounded-xl border border-slate-200">
              <button className="size-12 bg-green-50 text-xl disabled:opacity-40" aria-label="Decrease quantity"
                disabled={!available || quantity <= 1} onClick={() => change(Math.max(1, Math.floor(Number(quantity)) - 1))}>−</button>
              <input id="kg" className="min-w-0 flex-1 text-center font-bold" type="number" min="1" step="1"
                max={available} value={quantity} disabled={!available} onChange={e => change(e.target.value)} />
              <button className="size-12 bg-green-50 text-xl disabled:opacity-40" aria-label="Increase quantity"
                disabled={!available || quantity >= available} onClick={() => change(Math.min(available, Math.max(1, Math.floor(Number(quantity)) + 1)))}>+</button>
            </div>
            <p className="text-sm text-slate-600">{inCart} kg in cart · {available} kg can be added</p>
            {inCart > 0 && <Link to="/cart" className="text-sm font-semibold underline">Review cart</Link>}
            {!valid && <p className="mt-2 text-sm text-amber-800">{available ? 'Enter whole kilograms within the available stock.' : 'No more whole kilograms available.'}</p>}
            <div className="my-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5">
              <span>Subtotal</span><output aria-live="polite" className="text-2xl font-bold text-green-800">{valid ? '₹' + total.toFixed(2) : '—'}</output>
            </div>
            {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
            <button className="km-button w-full disabled:opacity-50" onClick={() => addToCart(false)} disabled={!valid}><Icon name="Cart" />Add to Cart</button>
            <button className="km-button km-outline mt-3 w-full disabled:opacity-50" onClick={() => addToCart(true)} disabled={!valid}>Buy Now</button>
            {stock >= 1 && product.paymentMode !== 'online' && !(product.delivery?.minimumKg > 10) && <Link className="km-button mt-3 w-full bg-green-50 text-green-900 hover:bg-green-100"
              to={'/request-sample?product=' + id}><Icon name="Leaf" />Request sample</Link>}
          </> : <p>Only buyers can place an order.</p>}
          <Link className="mt-5 flex items-center gap-2 text-sm font-semibold text-green-700" to="/mandi-prices"><Icon name="Mandi Prices" />Check mandi prices →</Link>
        </aside>
      </div>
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
