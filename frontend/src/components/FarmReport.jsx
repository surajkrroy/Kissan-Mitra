import { useState } from 'react'
import { currency, farmReport } from '../services/purchases'
import Icon from './Icon'

function download(rows, days, last) {
  const date = last.toISOString().slice(0, 10)
  const header = ['Crop', 'Ordered kg', 'Prior period kg', 'Delivered kg', 'Delivered INR', 'Days', 'Through IST']
  const lines = rows.map(row => {
    const name = row.name.replace(/[\r\n\t]/g, ' ').trim().replaceAll('"', '""')
    const safe = /^[=+@-]/.test(name) ? "'" + name : name
    return ['"' + safe + '"', row.current / 1000, row.previous / 1000, row.delivered / 1000, (row.paise / 100).toFixed(2), days, date]
  })
  const csv = [header, ...lines].map(line => line.join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'farm-report-' + days + 'd-' + date + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export default function FarmReport({ orders }) {
  const [days, setDays] = useState(30)
  const { sales, demandKg, rows } = farmReport(orders, days)
  const peak = Math.max(1, ...rows.map(row => row.current))
  const date = d => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return <section className="km-panel mt-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="Mandi Prices"/>Sales &amp; demand</h2>
        <p className="mt-1 text-sm text-slate-600">{date(sales.trend[0].date)} – {date(sales.trend.at(-1).date)} · IST</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Report period" className="rounded-xl border border-green-900/20 p-3 text-sm font-semibold"
          value={days} onChange={e => setDays(Number(e.target.value))}>
          {[7, 30, 90].map(n => <option key={n} value={n}>Last {n} days</option>)}
        </select>
        <button onClick={() => download(rows, days, sales.trend.at(-1).date)} disabled={!rows.length}
          className="km-button km-outline disabled:opacity-50">Export CSV</button>
      </div>
    </header>
    <dl className="my-5 grid gap-2 sm:grid-cols-3">
      {[['Delivered value', currency.format(sales.value)], ['Delivered weight', sales.kg + ' kg'], ['Ordered weight', demandKg + ' kg']].map(([key, value]) =>
        <div key={key} className="rounded-xl bg-green-50 p-4">
          <dt className="text-sm text-slate-600">{key}</dt><dd className="mt-1 text-xl font-bold tabular-nums wrap-anywhere">{value}</dd>
        </div>)}
    </dl>
    {!rows.length ? <p className="text-sm">No eligible orders or deliveries in these periods.</p> :
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="sticky top-0 bg-white text-xs text-slate-600"><tr>
            {['Crop', 'Ordered', 'Prior ' + days + ' days', 'Change', 'Delivered', 'Value'].map(title =>
              <th key={title} className="min-w-24 py-3 pr-3">{title}</th>)}
          </tr></thead>
          <tbody>{rows.map(row => {
            const delta = row.current - row.previous
            return <tr key={row.name} className="border-t border-slate-100">
              <th scope="row" className="max-w-44 py-4 pr-3 wrap-anywhere">{row.name}</th>
              <td className="pr-4">{row.current / 1000} kg<progress aria-label={row.name + ' relative ordered weight'} className="mt-1 block h-1.5 w-full accent-green-600" value={row.current} max={peak} /></td>
              <td>{row.previous / 1000} kg</td>
              <td className={delta > 0 ? 'text-green-700' : delta < 0 ? 'text-amber-800' : 'text-slate-500'}>{delta > 0 && '+'}{delta / 1000} kg</td>
              <td>{row.delivered / 1000} kg</td><td className="font-semibold">{currency.format(row.paise / 100)}</td>
            </tr>
          })}</tbody>
        </table>
      </div>}
    <p className="mt-4 text-xs leading-5 text-slate-600">Demand counts non-cancelled orders by placement date, including later returns. Sales count deliveries by delivery date, excluding open, approved and completed returns. Both include crop samples and exclude test payments.</p>
  </section>
}
