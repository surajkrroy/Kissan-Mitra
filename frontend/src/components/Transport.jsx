import {capacity, quantityWindow} from '../../../backend/src/modules/catalogue/load.mjs'

const input='mt-1 block w-full min-w-0 rounded-xl border border-green-900/15 bg-white p-3 text-base'
const bands=['0–10','>10–20','>20–30','>30–50','>50–100','>100']
const dimensions=[['lengthCm','Length (cm)'],['widthCm','Width (cm)'],['heightCm','Height (cm)']]
function Field({title,value,onChange,min=1,max=3000}) {
  return <label className="min-w-0 text-sm font-medium">{title}
    <input type="number" required min={min} max={max} className={input} value={value??''}
      onChange={e=>onChange(e.target.value===''?'':Number(e.target.value))}/>
  </label>
}

export function RoadEditor({rule,update,form}) {
  const v=rule.vehicle
  const capacityKg=capacity(v)
  const trade=form.trade
  const limits=rule.bands.map(minimum=>quantityWindow({
    stock:Number(form.quantityKg) || 5000, minimum:Math.max(minimum,trade?.minimum || 1),
    maximum:trade?.maximum || 5000, threshold:trade?.threshold || Infinity,
    cashOnly:form.paymentMode==='cod', vehicle:v,
  }))
  const change=patch=>update({...rule,vehicle:{...v,...patch}})
  return <>
    <p className="text-sm">Road estimates use rounded locations. If routing is unavailable, buyers can only use pickup when enabled.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field title="Maximum road distance (km)" max={500} value={rule.rangeKm} onChange={rangeKm=>update({...rule,rangeKm})}/>
      <Field title="Maximum one-way time (min)" max={1440} value={rule.maxMinutes} onChange={maxMinutes=>update({...rule,maxMinutes})}/>
    </div>
    <h3 className="font-semibold">Delivery minimums (kg)</h3>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{bands.map((label,i)=>
      <Field key={label} title={label+' km'} min={Math.max(5,rule.bands[i-1]||5)} max={5000} value={rule.bands[i]}
        onChange={value=>update({...rule,bands:rule.bands.map((n,j)=>i===j?value:n)})}/>)}</div>
    <h3 className="font-semibold">Vehicle · usable cargo space</h3>
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
      {[...dimensions,['payloadKg','Payload (kg)',100000],['maxTrips','Maximum trips',100]].map(([k,title,max])=>
        <Field key={k} title={title} max={max} value={v[k]} onChange={value=>change({[k]:value})}/>)}
      <label className="text-sm font-medium">Load type<select className={input} value={v.kind} onChange={e=>change({kind:e.target.value,pack:undefined,density:undefined})}>
        <option value="loose">Loose crop</option><option value="packed">Packed crop</option>
      </select></label>
      {v.kind==='loose'?<Field title="Bulk density (kg/m³)" value={v.density} max={5000} onChange={density=>change({density})}/>:
        [...dimensions,['netKg','Net crop (kg)',5000],['tareG','Empty weight (g)',100000]].map(([k,title,max])=>
        <Field key={k} title={'Package · '+title} max={max} value={v.pack?.[k]} onChange={value=>change({pack:{...v.pack,[k]:value}})}/>)}
    </div>
    <div aria-live="polite" className="space-y-2 rounded-xl bg-white p-4 text-sm">
      <strong>Delivery capacity</strong>
      {!capacityKg ? <p>Enter usable dimensions, payload and load details. At least one kg or one whole package must fit.</p> : <>
        <p>{capacityKg} kg per trip × {v.maxTrips} trips · {capacityKg*v.maxTrips} kg vehicle limit</p>
        <p className="text-slate-600">Single batch estimate using current stock and pricing rules</p>
        {limits.map((limit,i)=>rule.rangeKm>[0,10,20,30,50,100][i] &&
          <div key={i} className="flex flex-wrap justify-between gap-1 border-t border-slate-100 pt-2">
            <span>{[0,10,20,30,50,100][i]}–{Math.min(rule.rangeKm,[10,20,30,50,100,500][i])} km</span>
            {limit.possible ? <strong className="text-green-800">{limit.minimumKg}–{limit.maximumKg} kg</strong> :
              <strong className="text-amber-900">No feasible quantity</strong>}
          </div>)}
      </>}
    </div>
    <p className="text-xs">Use whole numbers and safe usable dimensions for this crop. Packages are counted upright in the entered orientation. Each listing uses separate trips.</p>
  </>
}

export function TransportChoice({rows,pickup,setPickup,disabled}) {
  if(!pickup&&!rows?.some(r=>r.pickupKg))return null
  return <fieldset className="my-4 rounded-xl border border-green-900/15 p-4">
    <legend className="px-2 font-semibold">Receive your order</legend>
    <div className="flex flex-wrap gap-4 text-sm font-semibold">
      <label><input type="radio" checked={!pickup} disabled={disabled} onChange={()=>setPickup(false)}/> Home delivery</label>
      <label><input type="radio" checked={pickup} disabled={disabled} onChange={()=>setPickup(true)}/> Farm pickup</label>
    </div>
    <p className="mt-2 text-sm text-gray-600">One option applies to the whole cart. Order incompatible crops separately.</p>
  </fieldset>
}

export function TripDetails({row}) {
  if(row?.pickupLocation)return <p className="font-semibold text-green-800">Collect at {row.pickupLocation} · Minimum {row.minimumKg} kg</p>
  if(!row?.capacityKg)return null
  return <p className="text-sm">Road estimate · {row.minutes} min one way · {row.capacityKg} kg/trip
    {row.trips && ' · '+row.trips+' trip'+(row.trips===1?'':'s')}{row.maxTrips && ' (max '+row.maxTrips+')'}</p>
}
