export const whole=(n,max,min=1)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const axes=['lengthCm','widthCm','heightCm']

// Whole cm and kg. Packed loads reserve space and tare for the final partial box too.
export function capacity(v) {
  if (!v || !axes.every(k=>whole(v[k],3000)) || !whole(v.payloadKg,100000) ||
      !whole(v.maxTrips,100)) return 0
  if(v.kind==='loose' && whole(v.density,5000)) {
    const volume=v.lengthCm*v.widthCm*v.heightCm
    return Math.min(v.payloadKg,Math.floor(volume*v.density/1e6))
  }
  if(v.kind!=='packed'||!axes.every(k=>whole(v.pack?.[k],3000))||
     !whole(v.pack.netKg,5000)||!whole(v.pack.tareG,100000)) return 0
  const slots=axes.reduce((count,k)=>count*Math.floor(v[k]/v.pack[k]),1)
  const byWeight=Math.floor(v.payloadKg*1000/(v.pack.netKg*1000+v.pack.tareG))
  return Math.min(slots,byWeight)*v.pack.netKg
}

// Bounds for one batch while all other cart quantities stay fixed.
// A wholesale step applies to the grouped quantity, not each batch separately.
export function quantityWindow({stock, minimum=1, maximum=Infinity, threshold=Infinity,
  otherKg=0, cashOnly=false, vehicle, quantity}) {
  const limit = vehicle ? capacity(vehicle)*vehicle.maxTrips : Infinity
  const first = Math.max(1, Math.ceil(minimum))
  const last = Math.floor(Math.min(stock, maximum, limit, cashOnly ? threshold-otherKg-1 : Infinity))
  const up = kg => kg+otherKg < threshold ? kg : Math.ceil((kg+otherKg)/5)*5-otherKg
  const down = kg => kg+otherKg < threshold ? kg : Math.floor((kg+otherKg)/5)*5-otherKg
  const minimumKg = up(first)
  const maximumKg = Math.max(0, down(last))
  const possible = minimumKg <= maximumKg
  const result = { minimumKg, maximumKg, possible }
  if (possible && quantity !== undefined) {
    const target = Math.min(maximumKg, Math.max(minimumKg, up(Math.ceil(quantity))))
    if (target !== quantity) result.suggestedKg = target
  }
  return result
}

// Check permanent contradictions only. Low stock may be replenished or pooled.
export function policyIssue({trade,delivery,pickupKg,paymentMode}) {
  if (!trade) return
  const maximum = trade.maximum
  if (paymentMode === 'cod' && trade.minimum >= trade.threshold)
    return 'Wholesale requires online payment. Lower the minimum or enable online payment.'
  const fits = minimum => minimum <= maximum &&
    (minimum < trade.threshold || (paymentMode !== 'cod' && Math.ceil(minimum/5)*5 <= maximum))
  if (pickupKg && !fits(pickupKg)) return 'Pickup minimum conflicts with the crop limit or payment method.'
  const start = delivery?.bands?.[0] ?? delivery?.minimumKg
  if (start && !fits(start)) return 'First delivery minimum conflicts with the crop limit or payment method.'
  if (delivery?.bands && start > capacity(delivery.vehicle)*delivery.vehicle.maxTrips)
    return 'Vehicle trips cannot carry the first delivery minimum.'
}
