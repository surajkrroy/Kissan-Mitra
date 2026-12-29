import { lineAmount } from '../services/trade'
import { Link } from 'react-router-dom'
import { currency } from '../services/purchases'
import { CropImage } from './CropCard'
import Icon from './Icon'

export function ReviewHeader({ checkout = false }) {
  return <header className="mb-6 flex flex-wrap items-center justify-between gap-5">
    <div>
      <Link className="text-sm font-semibold text-green-700 hover:underline" to={checkout ? '/cart' : '/marketplace'}>
        ← {checkout ? 'Cart' : 'Marketplace'}
      </Link>
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{checkout ? 'Checkout' : 'Shopping Cart'}</h1>
    </div>
    <ol aria-label="Checkout progress" className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">
      {['Cart', 'Checkout', 'Order'].map((step, i) => {
        const current = checkout ? 1 : 0
        return <li key={step} aria-current={current === i ? 'step' : undefined}
          className={'flex items-center gap-1 ' + (i > current ? 'text-slate-500' : 'text-green-800')}>
          {i > 0 && <span className="hidden h-px w-7 bg-green-900/20 sm:block"/>}
          <span className={'grid size-7 place-items-center rounded-full text-xs font-bold ' +
            (i <= current ? 'bg-green-800 text-white' : 'border border-slate-300')}>{i < current ? '✓' : i + 1}</span>{step}
        </li>
      })}
    </ol>
  </header>
}

export function OrderReview({ items, total, checkout, children }) {
  const kg = items.reduce((sum, item) => sum + item.quantity, 0)
  const farmers = new Set(items.map(item => item.farmerId).filter(Boolean))
  return <aside className="km-panel self-start overflow-hidden p-0 wrap-anywhere xl:sticky xl:top-28 sm:p-0">
    <h2 className="flex items-center gap-3 bg-green-950 px-5 py-4 text-lg font-semibold text-white">
      <Icon name="Orders" /> Order Summary
    </h2>
    <div className="p-5">
      {checkout && <ul className="mb-4 max-h-72 overflow-y-auto divide-y divide-green-900/10 border-b border-green-900/10">
        {items.map(item => <li key={item.id} className="flex flex-wrap items-center gap-3 py-4 first:pt-0">
          <CropImage product={item} className="size-14 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 basis-20">
            <strong>{item.name}</strong>
            {item.farmer && <p className="text-xs text-slate-600">{item.farmer}</p>}
            <p className="text-sm text-slate-600">{item.quantity} kg × {item.rate?"₹"+item.price:currency.format(item.price)}</p>
          </div>
          <span className="font-semibold">{currency.format(lineAmount(item))}</span>
        </li>)}
      </ul>}
      <dl className="space-y-3 text-sm text-slate-600 tabular-nums [&_dd]:font-semibold">
        <div className="grid grid-cols-2 divide-x divide-green-900/15 rounded-xl bg-slate-50 py-4 text-center">
          {[['Crop listings',items.length],['Total weight',kg+' kg']].map(([label,value])=><div key={label}><dt>{label}</dt><dd className="mt-1 text-xl font-bold text-green-950">{value}</dd></div>)}
        </div>
        <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{currency.format(total)}</dd></div>
        <div className="flex justify-between"><dt>Delivery fee</dt><dd>₹0</dd></div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-green-50 p-4 font-bold text-green-900" aria-live="polite">
          <dt>Total</dt><dd className="text-2xl">{currency.format(total)}</dd>
        </div>
      </dl>
      {farmers.size > 1 && <p className="mt-4 flex gap-2 text-sm text-green-800"><Icon name="Marketplace" />
        {farmers.size} farmers · Each farmer will receive a separate order.</p>}
      {children}
    </div>
  </aside>
}
