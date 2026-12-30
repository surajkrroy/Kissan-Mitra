import {quantityWindow} from '../../../backend/src/modules/catalogue/load.mjs'
import { useContext, useState } from 'react'
import { SessionContext } from '../services/apiClient'
import { savedIds, toggleSaved } from '../services/favorites'
import Icon from './Icon'
import { Link, useLocation } from 'react-router-dom'

export function CropImage({ product, className }) {
  const [failed, setFailed] = useState(null)
  const src = product.imageUrl
  if (!src || failed === src) {
    return <div className={className + ' km-no-photo'} aria-label="No crop photo">
      <Icon name="Leaf" /><span>No photo</span>
    </div>
  }
  return <img className={className} alt={product.name} src={src} referrerPolicy="no-referrer"
    onError={() => setFailed(src)} />
}

export function SaveCrop({ product }) {
  const { user } = useContext(SessionContext)
  const [saved, setSaved] = useState(() => savedIds(user?.id).includes(product._id))
  const [error, setError] = useState(false)
  return <>
    {user?.role === 'buyer' && <button aria-label={'Save ' + product.name} aria-pressed={saved}
      className="absolute top-2 right-2 z-10 grid size-9 place-items-center rounded-full bg-white text-green-800 shadow"
      onClick={() => {
        try { setSaved(toggleSaved(user.id, product._id)); setError(false) }
        catch { setError(true) }
      }}><Icon name="Favorites" filled={saved} /></button>}
    {error && <p role="alert">Browser storage unavailable.</p>}
  </>
}

export default function CropCard({ product, list = false }) {
  const location = useLocation()
  const delivery = product.delivery
  const trade = product.trade
  const limits = delivery && quantityWindow({
    stock:product.quantityKg,
    minimum:Math.max(trade?.minimum || 1,delivery.bands?.[0] ?? delivery.minimumKg),
    maximum:trade?.maximum, threshold:trade?.threshold,
    cashOnly:product.paymentMode==='cod', vehicle:delivery.vehicle,
  })
  return <article className="relative flex min-w-0 flex-col">
    <SaveCrop product={product} />
    <Link to={'/product/' + product._id} state={{ market: location.pathname === '/marketplace' ? location.search : '' }}
    className={'group flex-1 min-w-0 overflow-hidden rounded-2xl border border-green-950/10 bg-white shadow-xs transition hover:border-green-600/50 hover:shadow-lg ' +
      (list ? 'grid grid-cols-[30%_minmax(0,1fr)]' : 'flex flex-col')}>
    <div className={'relative overflow-hidden bg-green-50 ' + (list ? '' : 'aspect-[1.65]')}>
      <CropImage product={product} className="size-full object-cover transition-transform motion-safe:group-hover:scale-105" />
      <span className="absolute top-3 left-3 max-w-[65%] truncate rounded-md bg-white/95 px-2 py-1 text-xs font-semibold text-green-900">{product.category}</span>
    </div>
    <div className="flex min-w-0 flex-1 flex-col p-4">
      <h3 className={'truncate text-lg font-bold ' + (list ? 'pr-10' : '')}>{product.name}</h3>
      <p className="mt-1 truncate text-sm text-slate-600">{product.location} · {product.farmer?.name || 'Farmer'}</p>
      {product.trade && product.paymentMode!=='cod' && product.trade.maximum>=product.trade.threshold && <p className="mt-2 text-sm font-semibold text-green-800">Wholesale ₹{Math.round(product.trade.wholesale*100)/(100*product.trade.unitKg)}/kg · {product.trade.threshold} kg+</p>}
      <p className="mt-2 mb-2 text-xs font-medium text-green-800">
        {product.paymentMode==='online'?'Online only':product.paymentMode==='cod'?'COD only':'COD or online'}
        {delivery && ' · '+delivery.rangeKm+' km limit'}
        {limits?.possible && ' · from '+limits.minimumKg+' kg'}
      </p>
      {Number.isFinite(product.distanceKm) && <p className="mb-2 flex items-center gap-1 text-sm font-semibold text-green-800">
        <Icon name="Location" />{product.distanceKm === 0 ? 'Under 1 km' : 'About ' + product.distanceKm + ' km away'}
      </p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="text-xl font-bold text-green-800">₹{product.pricePerKg}<span className="text-sm font-normal"> / kg</span></span>
        <span className="text-xs text-slate-600">{product.quantityKg} kg available</span>
      </div>
      <div className="mt-3 flex min-h-11 items-center justify-between rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-800 transition-colors group-hover:bg-green-800 group-hover:text-white">View details <span aria-hidden="true">→</span></div>
    </div>
    </Link>
  </article>
}
