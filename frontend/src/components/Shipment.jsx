import { useState } from 'react'
import Icon from './Icon'

// Never turn seller-provided strings into links.
const partners = new Map([
  ['Delhivery', 'https://www.delhivery.com/tracking'],
  ['Blue Dart', 'https://www.bluedart.com/tracking'],
  ['Shiprocket', 'https://www.shiprocket.in/shipment-tracking/'],
])

export function Shipment({ shipment }) {
  const [message, setMessage] = useState('')
  if (!shipment) return null
  const { partner, trackingId, updatedAt } = shipment
  const official = [...partners].find(([name]) =>
    name.toLowerCase().replaceAll(' ', '') === partner.toLowerCase().replaceAll(' ', ''))?.[1]
  async function copy() {
    try {
      await navigator.clipboard.writeText(trackingId)
      setMessage('Tracking ID copied')
    } catch { setMessage('Select the tracking ID above and copy it manually.') }
  }
  return <section aria-label="Delivery partner" className="mt-5 rounded-2xl border border-green-900/10 bg-green-50 p-4 text-sm">
    <h3 className="flex items-center gap-2 font-semibold text-green-800"><Icon name="Delivery" /> Delivery partner</h3>
    <p className="mt-2 text-lg font-bold">{partner}</p>
    <div className="mt-1 flex flex-wrap items-center gap-2">
      Tracking ID <code className="select-all rounded bg-white px-2 py-1 font-semibold">{trackingId}</code>
      <button type="button" onClick={copy} className="font-semibold text-green-800 underline">Copy ID</button>
    </div>
    <p role="status">{message}</p>
    {official && <a className="mt-3 inline-flex font-semibold text-green-800 underline" href={official} target="_blank" rel="noopener noreferrer">Track on {partner} ↗</a>}
    <p className="mt-2 text-xs text-slate-600">Updated by the seller or admin · {new Date(updatedAt).toLocaleString('en-IN')}</p>
  </section>
}

export function ShipmentEditor({ order, busy, onSave }) {
  const editing = order.status === 'shipped'
  const [open, setOpen] = useState(!editing)
  const [partner, setPartner] = useState(order.shipment?.partner || '')
  const [trackingId, setTrackingId] = useState(order.shipment?.trackingId || '')
  const list = 'carriers-' + order._id
  const courier = !!(partner.trim() || trackingId.trim())
  if (!open) return <button className="km-button km-outline mt-3" disabled={busy} onClick={() => setOpen(true)}>
    {order.shipment ? 'Edit tracking' : 'Add tracking'}
  </button>
  return <form className="mt-4 rounded-xl border border-slate-200 p-4 text-sm" onSubmit={event => {
    event.preventDefault()
    if (!busy) onSave(courier ? { partner: partner.trim(), trackingId: trackingId.trim(), revision: order.shipment?.revision || 0 } : undefined)
  }}>
    <fieldset disabled={busy}>
      <legend className="font-bold">{editing ? 'Update tracking' : 'Dispatch order'}</legend>
      <p className="my-2 text-slate-600">{editing ? 'The buyer will see the updated details.' : 'For direct farm delivery, leave both fields empty.'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0 font-semibold">Delivery partner
          <input className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" value={partner} list={list}
            onChange={e => setPartner(e.target.value)} required={editing || courier} minLength={2} maxLength={60} placeholder="Select or type a courier" />
          <datalist id={list}>{[...partners.keys()].map(name => <option key={name} value={name} />)}</datalist>
        </label>
        <label className="min-w-0 font-semibold">Tracking ID / AWB
          <input className="mt-1 w-full rounded-lg border border-slate-300 p-2 font-normal" value={trackingId} autoComplete="off"
            onChange={e => setTrackingId(e.target.value)} required={editing || courier} minLength={3} maxLength={48} placeholder="Enter tracking ID" />
        </label>
      </div>
      <button className="km-button mt-3">{busy ? 'Updating…' : editing ? 'Save tracking' : courier ? 'Ship with tracking' : 'Mark shipped'}</button>
      {editing && <button type="button" className="ml-4 underline" onClick={() => setOpen(false)}>Cancel</button>}
    </fieldset>
  </form>
}
