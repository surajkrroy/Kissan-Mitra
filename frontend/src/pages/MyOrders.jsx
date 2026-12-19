
import { useEffect, useState } from 'react'
import { orderApi } from '../services/apiClient'

export default function MyOrders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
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
  }, [])

  if (loading) return <p className="p-6">Orders load ho rahe hain...</p>

  if (error) {
    return <p className="p-6 text-red-600">{error}</p>
  }

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-6 text-2xl font-bold">My Orders</h1>

      {orders.length === 0 ? (
        <p>Abhi koi order nahi hai.</p>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order._id}
              className="rounded-lg border p-4 shadow-sm"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold">
                  Order #{order._id.slice(-6)}
                </p>
                <span className="capitalize">{order.status}</span>
              </div>

              <div className="my-3 space-y-2">
                {order.items.map((item, index) => (
                  <p key={`${order._id}-${index}`}>
                    {item.name} — {item.quantityKg} kg × ₹
                    {item.pricePerKg}
                  </p>
                ))}
              </div>

              <p className="font-bold">
                Total: ₹{Number(order.totalAmount).toFixed(2)}
              </p>

              <p className="mt-2 text-sm text-gray-600">
                Delivery: {order.deliveryAddress}
              </p>
            </article>
          ))}
        </div>
      )}
    </main>
  )
}
