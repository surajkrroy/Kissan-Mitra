export const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const day = 86400000
const indiaOffset = 330 * 60000
const dayNumber = value => Math.floor((new Date(value).getTime() + indiaOffset) / day)

export function purchases(orders, days, now = Date.now()) {
  const last = dayNumber(now)
  const first = last - days + 1
  const trend = Array.from({ length: days }, (_, i) => ({ date: new Date((first + i) * day), paise: 0 }))
  const crops = new Map()
  const farms = new Set()
  let paise = 0
  let count = 0
  let quantity = 0
  for (const order of orders) {
    if (order.testPaymentId || order.status !== 'delivered' ||
        (order.returnStatus && order.returnStatus !== 'return_rejected')) continue
    const when = order.statusHistory?.find(event => event.status === 'delivered')?.at
    if (!when) continue
    const bucket = trend[dayNumber(when) - first]
    if (!bucket) continue
    const value = Math.round(order.totalAmount * 100)
    paise += value
    bucket.paise += value
    count++
    for (const item of order.items) {
      const farmer = item.farmer?._id || item.farmer
      if (farmer) farms.add(String(farmer))
      const name = item.name.trim()
      const key = name.toLowerCase()
      const crop = crops.get(key) || { name, grams: 0 }
      const grams = Math.round(item.quantityKg * 1000)
      crop.grams += grams
      quantity += grams
      crops.set(key, crop)
    }
  }
  return { value: paise / 100, count, kg: quantity / 1000, farms: farms.size, trend,
    crops: [...crops.values()].sort((a, b) => b.grams - a.grams) }
}
