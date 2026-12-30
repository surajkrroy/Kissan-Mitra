import { Link } from 'react-router-dom'
import {RoadEditor,TripDetails} from './Transport'
import AreaPicker from './AreaPicker'

const fields = [['rangeKm','Delivery radius (km)',500],['minimumKg','First 10 km (kg)',10000],['stepKg','Each extra 10 km (+kg)',10000]]
const modes = {both:'COD or online',cod:'Cash on delivery only',online:'Online only'}
export function DeliveryEditor({form,setForm}) {
  const rule = form.delivery
  const update = delivery => setForm(current=>({...current,delivery}))
  return <fieldset className="col-span-full grid gap-4 rounded-2xl border border-green-900/10 bg-green-50/50 p-5">
    <legend className="px-2 font-bold">Delivery & payment</legend>
    <label className="text-sm font-semibold">Accepted payments
      <select value={form.paymentMode} className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3" onChange={e=>setForm({...form,paymentMode:e.target.value})}>
        {Object.entries(modes).map(([value,title])=><option value={value} key={value}>{title}</option>)}
      </select>
    </label>
    {form.paymentMode!=='cod' && <p className="text-sm text-slate-700">Online payments are in test mode. Online-only crops require an available test provider and cannot offer paid samples.</p>}
    <label className="flex gap-2 font-semibold"><input type="checkbox" checked={form.pickupKg!=null}
      onChange={e=>setForm({...form,pickupKg:e.target.checked?5:null})}/> Offer farm pickup</label>
    {form.pickupKg!=null && <label className="text-sm">Pickup minimum (kg) · listing limits still apply
      <input required type="number" min="5" max="5000" className="mt-1 block w-full rounded-xl border bg-white p-3" value={form.pickupKg}
        onChange={e=>setForm({...form,pickupKg:e.target.value===''?'':Number(e.target.value)})}/></label>}
    <label className="flex gap-2 font-semibold"><input type="checkbox" checked={!!rule} onChange={e=>update(e.target.checked?{rangeKm:30,bands:[5,10,15,20,30,30],vehicle:{kind:"loose",maxTrips:1}}:null)} /> Set delivery radius and minimum weight</label>
    {rule && <>
      {!form.farmArea && <p className="text-sm text-amber-900">Attach your farm area above to save these limits.</p>}
      {!rule.bands && <button type="button" className="km-button km-outline" onClick={()=>update({rangeKm:rule.rangeKm,bands:[5,10,15,20,30,30],vehicle:{kind:"loose",maxTrips:1}})}>Switch to road &amp; vehicle limits</button>}
      {rule.bands && <button type="button" className="text-left text-sm font-semibold text-green-800 underline" onClick={()=>update({rangeKm:rule.rangeKm,minimumKg:5,stepKg:5})}>Use straight-line limits instead</button>}
      {rule.bands?<RoadEditor form={form} rule={rule} update={update}/>:<>
      <div className="grid gap-4 md:grid-cols-3">{fields.map(([key,label,max])=><label className="text-sm font-semibold" key={key}>{label}
        <input className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-3" type="number" min="1" max={max} required value={rule[key]} onChange={e=>update({...rule,[key]:e.target.value===''?'':Number(e.target.value)})}/>
      </label>)}</div>
      <p className="text-sm">At the edge of your range, buyers need at least {Number(rule.minimumKg)+Math.max(0,Math.ceil(rule.rangeKm/10)-1)*rule.stepKg} kg. No extra delivery fee is added.</p></>}
    </>}
  </fieldset>
}
export function Terms({product}) {
  const rule=product.delivery
  return <div className="my-3 rounded-xl bg-green-50 p-3 text-sm leading-6 text-green-950">
    <strong>{modes[product.paymentMode || 'both']}</strong>
    {product.pickupKg && <p>Farm pickup from {product.pickupKg} kg · no distance increase</p>}
    {rule?.bands?<p>Road delivery up to {rule.rangeKm} km and {rule.maxMinutes} minutes. Check your route at checkout.</p>:rule && <p>Within {rule.rangeKm} km · {rule.minimumKg} kg minimum for the first 10 km, then +{rule.stepKg} kg per additional 10 km or part thereof.</p>}
  </div>
}
export function Destination({area,setArea,disabled}) {
  return <div className="rounded-xl bg-green-50 p-4">
    <p className="mb-2 font-semibold">Use your location only at the delivery address</p>
    <AreaPicker point={area?.center} disabled={disabled} onChange={center=>setArea(center?{center,radiusKm:area?.radiusKm || 10}:null)} />
  </div>
}
export function OrderHelp({order}) {
  const s=order.settlement
  const states={pending:'Waiting for delivery',held:'48-hour hold',eligible:'Eligible for release',disputed:'On hold for review',excluded:'No release'}
  return <div className="my-3 space-y-2 text-sm">
    {order.items.map(i=><TripDetails row={i} key={i.product}/>)}
    {order.items.filter(i=>i.rangeKm).map(i=><p key={i.product}>{i.name} · ~{i.distanceKm} km · {i.minimumKg} kg minimum</p>)}
    {s && <p className="rounded-xl bg-amber-50 p-3 text-amber-950">Test settlement · {states[s.state]}{s.due && ' · '+new Date(s.due).toLocaleString('en-IN')} · No funds transferred</p>}
    <Link to={'/support?order='+order._id} className="inline-block font-semibold text-green-800 underline">Get help with this order</Link>
  </div>
}
