import FarmReport from './FarmReport'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { orderApi } from '../services/apiClient'
import Icon from './Icon'
import { CropImage } from './CropCard'

const fmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
const panel = 'rounded-2xl border border-green-900/10 bg-white p-5 shadow-xs'

export default function FarmOverview({ products, name, needsApproval }) {
  const [orders, setOrders] = useState(null)
  useEffect(() => {
    let active = true
    orderApi.mine().then(({ data }) => { if (active) setOrders(data) })
      .catch(() => { if (active) setOrders(false) })
    return () => { active = false }
  }, [])

  const visible = needsApproval ? [] : products.filter(row => row.status === 'active' && row.quantityKg > 0)
  const stock = visible.reduce((sum, row) => sum + row.quantityKg, 0)
  const pending = orders && orders.filter(row => row.status === 'placed').length
  const returns = orders && orders.filter(row=>row.returnStatus==='return_requested').length
  const delivered = orders && orders.filter(row => !row.testPaymentId && row.status === 'delivered' &&
    (!row.returnStatus || row.returnStatus === 'return_rejected'))
    .reduce((sum, row) => sum + Math.round(row.totalAmount * 100), 0) / 100
  const groups = [...new Set(visible.map(row => row.category))].map(category => ({
    category, kg: visible.filter(row => row.category === category).reduce((sum, row) => sum + row.quantityKg, 0),
  })).sort((a, b) => b.kg - a.kg)
  const metrics = [
    ['Delivered value', orders ? '₹' + fmt.format(delivered) : '—', 'Orders', 'bg-green-100 text-green-800', 'orders'],
    ['Active listings', visible.length, 'Leaf', 'bg-sky-100 text-sky-800', 'listings'],
    ['Awaiting acceptance', orders ? pending : '—', 'Cart', 'bg-amber-100 text-amber-800', 'orders'],
    ['Listed stock', fmt.format(stock) + ' kg', 'Marketplace', 'bg-violet-100 text-violet-800', 'listings'],
  ]
  return <>
    <section className="km-welcome rounded-2xl border border-green-900/10 p-5 sm:p-7">
      <p className="text-xs font-bold uppercase tracking-widest text-green-800">Farmer dashboard</p>
      <h1 className="my-3 max-w-[70%] text-3xl font-bold wrap-anywhere">Welcome, {name}</h1>
      <Link to={needsApproval ? '/profile' : '?view=add'} className="km-button">{needsApproval ? 'View verification' : '＋ Add new crop'}</Link>
    </section>
    {orders && (pending > 0 || returns > 0) && <Link to="?view=orders" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
      <span>{[pending>0 && pending+' awaiting acceptance',returns>0 && returns+' return requests'].filter(Boolean).join(' · ')}</span>
      <span>Review orders →</span>
    </Link>}
    <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
      {metrics.map(([title, value, icon, style, view]) => <Link key={title} to={'?view=' + view}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-green-900/10 bg-white p-4 hover:border-green-700">
        <span className={'grid size-10 place-items-center rounded-xl ' + style}><Icon name={icon} /></span>
        <div className="min-w-0"><p className="text-xs font-medium text-slate-600">{title}</p>
          <p className="mt-1 text-xl font-bold wrap-anywhere">{value}</p></div>
      </Link>)}
    </div>
    <p className="mt-2 text-xs text-slate-600">Delivered value excludes test payments and returns under review, approved or completed. It does not confirm a payout.</p>
    {orders?.length > 0 && <FarmReport orders={orders} />}
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
      <section className={panel}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">My crops</h2><Link to="?view=listings" className="text-sm font-semibold text-green-700">View all →</Link>
        </div>
        {!products.length && <p className="text-sm">{needsApproval ? 'You can add crops after approval.' : 'Add your first listing to start selling.'}</p>}
        {products.slice(0, 4).map(row => <div key={row._id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 text-sm">
          <CropImage product={row} className="size-12 rounded-lg object-cover" />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{row.name}</p>
            <p className="text-xs text-slate-600">{row.quantityKg} kg · ₹{row.pricePerKg}/kg</p></div>
          <span className="rounded-full bg-green-50 px-3 py-1 text-xs capitalize">{needsApproval && row.status === 'active' ? 'Awaiting approval' : row.status.replace('_', ' ')}</span>
        </div>)}
      </section>
      {stock > 0 && <section className={panel}>
        <h2 className="font-bold">Stock by category</h2>
        <p className="mt-1 text-sm text-slate-600">{stock ? 'Share of listed kilograms' : 'No active stock'}</p>
        {groups.map(({ category, kg }) => <div key={category} className="mt-5">
          <div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{category}</span><strong>{fmt.format(kg)} kg</strong></div>
          <progress className="block h-2 w-full accent-green-700" value={kg} max={stock} />
        </div>)}
      </section>}
      <section className={panel}>
        <div className="mb-3 flex justify-between gap-3"><h2 className="font-bold">Recent orders</h2>
          <Link to="?view=orders" className="text-sm font-semibold text-green-700">Manage orders →</Link></div>
        {orders?.length ? orders.slice(0, 4).map(order => <div key={order._id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 text-sm">
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{order.items.map(item => item.name).join(', ')}</p>
            <p className="text-xs text-slate-600">#{order._id.slice(-6).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</p></div>
          <strong>₹{fmt.format(order.totalAmount)}</strong><span className="rounded-lg bg-slate-100 px-2 py-1 text-xs capitalize">{(order.returnStatus || order.status).replaceAll('_', ' ')}</span>
        </div>) : <p className="text-sm">{orders === false ? 'Unable to load orders. Open Manage orders to retry.' : orders ? 'No orders yet.' : 'Loading orders…'}</p>}
      </section>
      <section className={panel + (stock ? '' : ' xl:col-span-2')}>
        <h2 className="font-bold">Quick actions</h2>
        <div className={'mt-4 grid grid-cols-2 gap-2'+(stock?'':' sm:grid-cols-4')}>
          {[needsApproval ? ['/profile','Profile','Verification'] : ['?view=add','Leaf','Add crop'], ['?view=orders','Orders','Orders'], ['/mandi-prices','Mandi Prices','Mandi prices'], ['/marketplace','Marketplace','Marketplace']].map(([url, icon, label]) =>
            <Link key={url} to={url} className="flex flex-col items-center gap-2 rounded-xl bg-green-50 p-3 text-sm font-semibold text-green-800 hover:bg-green-100"><Icon name={icon} />{label}</Link>)}
        </div>
      </section>
    </div>
  </>
}
