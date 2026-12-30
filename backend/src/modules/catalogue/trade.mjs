// Pure rules shared with the storefront. No persistence or provider dependencies.
export const floors = Object.freeze({Grains:100, Vegetables:50, Fruits:50, Pulses:50, Spices:25, Other:50})
export const floorFor = category => Object.hasOwn(floors,category) ? floors[category] : 50
export function perKg(amount, unitKg) {
  return Math.round(amount * 100) / (100 * unitKg)
}

const mandiFields = ['state','district','market']
export const validMandiName = value => typeof value === 'string' && value.trim().length > 0 &&
  /^[\p{L}\p{M}\d .,'()&/-]{1,80}$/u.test(value)

export function validateTrade(t,category) {
  if (!t || ![1,5,100].includes(t.unitKg)) return 'Select a price unit.'
  if (t.mandi != null) {
    // Only store a market identity. All rates come from the feed on read.
    const market = typeof t.mandi.toObject === 'function' ? t.mandi.toObject() : t.mandi
    if (Object.keys(market).some(key => !mandiFields.includes(key)) ||
        !mandiFields.every(key => validMandiName(market[key]))) return 'Choose a valid mandi or clear the market.'
  }
  for (const field of ['variety','grade']) {
    if (typeof t[field] !== 'string' || !t[field].trim() || t[field].length>60) return 'Enter variety and grade (up to 60 characters).'
  }
  for (const amount of [t.retail,t.wholesale]) {
    if (!Number.isFinite(amount) || amount<t.unitKg/100 || Math.round(amount*100)/100!==amount ||
        !Number.isSafeInteger(Math.round(amount*100)*500000)) return 'Use a positive rate with up to two decimal places and at least ₹0.01 per kg.'
  }
  if (!Number.isInteger(t.minimum) || t.minimum<5 || !Number.isInteger(t.maximum) ||
      t.maximum<t.minimum || t.maximum>5000) return 'Set whole kg limits from 5 to 5,000.'
  if (!Number.isInteger(t.threshold) || t.threshold%5 || t.threshold<floorFor(category) || t.threshold>5000)
    return 'Choose a multiple of 5 from '+floorFor(category)+' to 5,000 kg for wholesale.'
  if (t.minimum>=t.threshold && Math.ceil(t.minimum/5)*5>t.maximum) return 'No valid wholesale quantity in these limits.'
}

// A price unit can yield fractions of a paisa per kg. Round only the final line.
export function linePaise(price,kg) {
  return Math.round(Math.round(price*10000)*kg/100)
}
const clean = value => String(value).trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase()
const crop = p => JSON.stringify([String(p.farmer?._id ?? p.farmer),clean(p.name)])
const key = p => JSON.stringify([crop(p),clean(p.category),clean(p.trade.variety),clean(p.trade.grade)])
export function tradeQuotes(products, quantities) {
  const totals = new Map()
  const caps = new Map()
  const groups = new Map()
  const lines = new Map()
  for (const p of products) {
    if (!p.trade) continue
    const id=String(p._id), kg=quantities.get(id)
    caps.set(crop(p),Math.min(caps.get(crop(p)) ?? 5000,p.trade.maximum))
    totals.set(crop(p),(totals.get(crop(p)) || 0)+kg)
    const k=key(p)
    const group=groups.get(k) || {kg:0,maximum:5000,minimum:5,threshold:p.trade.threshold}
    group.kg+=kg
    group.maximum=Math.min(group.maximum,p.trade.maximum)
    group.minimum=Math.max(group.minimum,p.trade.minimum)
    group.cashOnly ||= p.paymentMode==='cod'
    group.conflict ||= group.threshold!==p.trade.threshold
    groups.set(k,group)
  }
  for (const p of products) {
    if (!p.trade) continue
    const id=String(p._id), quantity=quantities.get(id)
    const {kg,minimum,maximum,threshold,conflict,cashOnly}=groups.get(key(p))
    const bulk=kg>=threshold
    const tier=bulk?'wholesale':'retail'
    const price=perKg(p.trade[tier],p.trade.unitKg)
    const others=kg-quantity
    let issue=''
    if (conflict) issue='Wholesale thresholds differ. Order these batches separately.'
    else if (!Number.isInteger(quantity) || quantity<=0) issue='Use whole kilograms.'
    else if (totals.get(crop(p))>5000) issue='Maximum 5,000 kg per crop across all grades and varieties.'
    else if (totals.get(crop(p))>caps.get(crop(p))) issue='Farmer limit is '+caps.get(crop(p))+' kg across all grades and varieties.'
    else if (kg<minimum || kg>maximum) issue='Choose '+minimum+'–'+maximum+' kg for this crop.'
    else if (bulk && kg%5) issue='Wholesale quantity must be a multiple of 5 kg.'
    lines.set(id,{tier,price,groupKg:kg,minimumKg:Math.max(1,minimum-others),maximumKg:Math.min(maximum-others,caps.get(crop(p))-totals.get(crop(p))+quantity),
      threshold,issue,conflict:!!conflict,cashOnly:!!cashOnly,linePaise:linePaise(price,quantity)})
  }
  return lines
}
export function enforceTrade(line,method) {
  const message=line?.issue || (line?.tier==='wholesale' && method==='cod' && 'Wholesale requires online payment.')
  if (message) throw Object.assign(new Error(message),{statusCode:409})
}
