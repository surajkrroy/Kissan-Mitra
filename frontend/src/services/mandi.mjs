const clean = value => String(value ?? '').trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase()
const known = value => !['','-','na','n/a','unknown','not specified','null','undefined'].includes(clean(value))
const fields = ['state','district','market']
export const marketOf = ({state,district,market}) => ({state,district,market})
export const marketLabel = row => [row.market,row.district,row.state].join(' · ')

export function matchesCrop(product, row) {
  return [[product.name,row.commodity],[product.trade?.variety,row.variety],[product.trade?.grade,row.grade]]
    .every(([a,b]) => known(a) && clean(a) === clean(b))
}

export function compareMandi(product, market, report, price) {
  if (!market || !report || report.stale || report.next || report.skipped > 0 || !Number.isFinite(price) || price<=0) return null
  const rows = report.rows.filter(row => matchesCrop(product,row) &&
    fields.every(field => known(market[field]) && clean(market[field])===clean(row[field])))
  const latest = rows.sort((a,b) => b.date.localeCompare(a.date))[0]
  if (!latest || rows.some(row => row.date === latest.date && row.modal !== latest.modal)) return null
  // Use the server fetch time in IST rather than the buyer's device clock.
  const day = new Date(report.fetchedAt + 330*60000).toISOString().slice(0,10)
  if (latest.date > day || !(latest.modal > 0) || !Number.isFinite(latest.modal)) return null
  const perKg = latest.modal / 100
  const difference = (Math.round(price*10000)-Math.round(latest.modal*100))/10000
  return { row:latest, perKg, difference }
}
