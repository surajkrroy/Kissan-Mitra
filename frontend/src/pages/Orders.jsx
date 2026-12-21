import Icon from '../components/Icon'

import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { orderApi, SessionContext } from '../services/apiClient'

import OrderManager from '../components/OrderManager'

function Orders({ samples = false }) {
  const { user } = useContext(SessionContext)
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (user.role === 'farmer') return
    let active = true

    orderApi
      .mine()
      .then((response) => {
        if (active) setOrders(response.data || [])
      })
      .catch((err) => {
        if (active) setError(err.message || 'Orders load nahi ho sake.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user.role])

  if (user.role === 'farmer') return <main className="km-container py-5"><OrderManager samples /></main>
  const shown = samples ? orders.filter(order => order.sample) : orders

  const statusLabel = (status) =>
    ({
      placed: 'Order Placed',
      accepted: 'Accepted',
      packed: 'Packed',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    })[status] || status

  return (
    <div className="min-h-screen bg-gray-50">
      <section className="bg-green-700 text-white">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <h1 className="text-4xl font-bold">{samples ? 'My samples' : user.role === 'admin' ? 'All Orders' : 'My Orders'}</h1>
          <p className="mt-2 text-green-100">
            Track and manage your Kissan Mitra orders.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-10">
        {loading ? (
          <p className="py-12 text-center">Orders load ho rahe hain...</p>
        ) : error ? (
          <div className="rounded-xl bg-white p-8 text-center">
            <p className="text-red-600">{error}</p>
            <p className="mt-2 text-sm text-gray-500">
              Login aur backend connection check karo.
            </p>
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center shadow-sm">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-green-50 text-green-800"><Icon name="Orders" /></div>
            <h2 className="mt-6 text-3xl font-bold text-gray-900">
              {samples ? 'No samples yet' : 'No Orders Yet'}
            </h2>
            <p className="mt-3 text-gray-500">
              {samples ? 'Open a crop and select Request sample.' : 'Your placed orders will appear here.'}
            </p>
            <Link
              to="/marketplace"
              className="mt-6 inline-block rounded-lg bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700"
            >
              Explore Marketplace
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {shown.map((order) => (
              <article
                key={order._id}
                className="rounded-2xl bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-green-50 text-5xl">
                    <Icon name="Orders" />
                  </div>

                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm text-gray-500">{order.sample ? 'Sample · Cash on delivery' : 'Order ID'}</p>
                        <h2 className="text-xl font-bold text-gray-900">
                          #{order._id.slice(-6).toUpperCase()}
                        </h2>
                      </div>

                      <span className="w-fit rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                        {order.returnStatus ? order.returnStatus.replaceAll('_', ' ') : statusLabel(order.status)}
                      </span>
                    </div>

                    <div className="mt-5 space-y-4">
                      {order.items?.map((item, index) => (
                        <div
                          key={`${order._id}-${index}`}
                          className="grid gap-4 border-b pb-4 sm:grid-cols-2 lg:grid-cols-4"
                        >
                          <div>
                            <p className="text-sm text-gray-500">Product</p>
                            <p className="mt-1 font-semibold">{item.name}</p>
                          </div>

                          <div>
                            <p className="text-sm text-gray-500">Quantity</p>
                            <p className="mt-1 font-semibold">
                              {item.quantityKg} kg
                            </p>
                          </div>

                          <div>
                            <p className="text-sm text-gray-500">Price/kg</p>
                            <p className="mt-1 font-semibold">
                              ₹{Number(item.pricePerKg).toFixed(2)}
                            </p>
                          </div>

                          <div>
                            <p className="text-sm text-gray-500">Item Total</p>
                            <p className="mt-1 font-semibold text-green-700">
                              ₹{Number(item.lineTotal).toFixed(2)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {order.testPaymentId && (
                      <p className="mt-3 text-sm font-semibold text-amber-800">
                        {order.razorpayTestPayment ? 'Razorpay Test · ' + order.razorpayTestPayment : order.labTransaction ? 'UPI Lab · ' + order.labTransaction : 'Local test'} · {order.status === 'cancelled' ? 'Order cancelled' : 'Simulated approval'} · No payment due
                  {order.labRefund && <span className="block mt-1">
                    {order.labRefund === 'confirmed' ? 'Demo refund confirmed' : 'Demo refund pending verification'} · ₹{Number(order.totalAmount).toFixed(2)}
                  </span>}
                      </p>
                    )}
                    <p className="mt-4 font-bold text-green-700">
                      Order Total: ₹{Number(order.totalAmount).toFixed(2)}
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      Delivery address: {order.deliveryAddress}
                    </p>

                    <p className="mt-2 text-sm text-gray-500">
                      Ordered on:{' '}
                      {order.createdAt
                        ? new Date(order.createdAt).toLocaleDateString('en-IN')
                        : 'N/A'}
                    </p>
                  </div>

                  <Link
                    to={`/order-tracking?id=${order._id}`}
                    className="rounded-lg border border-green-600 px-5 py-3 text-center font-semibold text-green-700 transition hover:bg-green-50"
                  >
                    Track Order
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="bg-gray-900 py-8 text-white">
        <div className="mx-auto max-w-7xl px-6 text-center">
          <h2 className="text-xl font-bold text-green-400">Kissan Mitra</h2>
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

export default Orders
