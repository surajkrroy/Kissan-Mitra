const { area } = require('../catalogue/nearby')

function validPolicy(rule) {
  return rule == null || ['rangeKm','minimumKg','stepKg'].every(key =>
    Number.isSafeInteger(rule[key]) && rule[key] >= 1 && rule[key] <= (key === 'rangeKm' ? 500 : 10000))
}

function quote(product, center) {
  const rule = product.delivery
  const result = { id: String(product._id), name: product.name, payment: product.paymentMode || 'both',
    stock: product.quantityKg, minimumKg: rule?.minimumKg || 0, rangeKm: rule?.rangeKm }
  if (!rule) return result
  const to = area(center)
  const from = area(product.farmArea)
  if (!to || !from) return { ...result, issue: 'Confirm the delivery area at your destination.' }
  const rad = Math.PI / 180
  const a = Math.sin((from.lat-to.lat)*rad/2)**2 + Math.cos(from.lat*rad)*Math.cos(to.lat*rad)*Math.sin((from.lng-to.lng)*rad/2)**2
  const distance = 12742 * Math.asin(Math.sqrt(Math.min(1, a)))
  result.distanceKm = Math.ceil(distance*10)/10
  if (distance > rule.rangeKm) result.issue = 'Outside the farm delivery range.'
  result.minimumKg += Math.max(0, Math.ceil(distance/10)-1)*rule.stepKg
  return result
}

function sampleQuote(product,center) {
  const q=quote(product,center)
  const {mode='paid',maxKg=10}=product.samples || {}
  q.minimumKg=1
  q.maximumKg=maxKg
  q.samplePrice=mode==='free'?0:product.pricePerKg
  if (mode==='off') q.issue='The farmer has disabled samples.'
  if (mode==='free') q.payment='none'
  return q
}

function enforce(product, center, quantity, method, sample=false) {
  const q = sample ? sampleQuote(product,center) : quote(product, center)
  const reject = message => { throw Object.assign(new Error(product.name + ' · ' + message), {statusCode:409}) }
  if (q.issue) reject(q.issue)
  if (quantity < q.minimumKg) reject('Minimum order is ' + q.minimumKg + ' kg for this distance.')
  if (sample && quantity>q.maximumKg) reject('Sample limit is '+q.maximumKg+' kg.')
  if (q.payment !== 'none' && q.payment !== 'both' && q.payment !== (method === 'cod' ? 'cod' : 'online')) reject('Farmer accepts ' + q.payment + ' only.')
  return q.rangeKm ? { distanceKm:q.distanceKm, minimumKg:q.minimumKg, rangeKm:q.rangeKm } : {}
}

function settlement(order, disputed, now = Date.now()) {
  if (!order.testPaymentId) return undefined
  if (order.status === 'cancelled' || order.returnStatus === 'returned') return {state:'excluded'}
  if (disputed || ['return_requested','return_approved'].includes(order.returnStatus)) return {state:'disputed'}
  const at = order.statusHistory?.find(e => e.status === 'delivered')?.at
  if (order.status !== 'delivered' || !at || !Number.isFinite(+new Date(at))) return {state:'pending'}
  const due = +new Date(at) + 48*3600000
  return {state: now < due ? 'held' : 'eligible', due: new Date(due)}
}

module.exports = { validPolicy, quote, sampleQuote, enforce, settlement }
