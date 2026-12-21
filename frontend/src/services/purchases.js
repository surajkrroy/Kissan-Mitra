export const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
const day = 86400000
const indiaOffset = 330 * 60000
const dayNumber = value => Math.floor((new Date(value).getTime() + indiaOffset) / day)

const eligible = order => !order.testPaymentId && order.status === 'delivered' &&
  (!order.returnStatus || order.returnStatus === 'return_rejected')
const deliveryDate = order => order.statusHistory?.find(event => event.status === 'delivered')?.at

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
    if (!eligible(order)) continue
    const when = deliveryDate(order)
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

// Sales use the delivery date. Demand uses the date the order was placed.
export function farmReport(orders, days, now = Date.now()) {
  const last = dayNumber(now)
  const data = new Map()
  const sales = purchases(orders, days, now)
  function crop(name) {
    const key = name.trim().toLowerCase()
    if (!data.has(key)) data.set(key, { name: name.trim(), current: 0, previous: 0, delivered: 0, paise: 0 })
    return data.get(key)
  }
  const inPeriod = at => at && dayNumber(at) <= last && dayNumber(at) > last - days
  for (const order of orders) {
    if (order.testPaymentId || order.status === 'cancelled') continue
    const age = order.createdAt ? last - dayNumber(order.createdAt) : NaN
    const demand = age >= 0 && age < days * 2
    const delivered = eligible(order) && inPeriod(deliveryDate(order))
    if (!demand && !delivered) continue
    for (const item of order.items) {
      const row = crop(item.name)
      const grams = Math.round(item.quantityKg * 1000)
      if (demand) row[age < days ? 'current' : 'previous'] += grams
      if (delivered) {
        row.delivered += grams
        row.paise += Math.round(item.lineTotal * 100)
      }
    }
  }
  const rows = [...data.values()].sort((a, b) => b.current - a.current || b.paise - a.paise)
  return { sales, rows, demandKg: rows.reduce((sum, row) => sum + row.current, 0) / 1000 }
}
