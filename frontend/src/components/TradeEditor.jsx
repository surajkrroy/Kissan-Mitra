import { FarmerMandi } from './MandiComparison'
import {floorFor,perKg} from '../services/trade'

const input='mt-1 w-full min-w-0 rounded-xl border border-green-950/15 bg-white p-3 text-base'

export default function TradeEditor({form,setForm}) {
  const t=form.trade
  const update=patch=>setForm(current=>({...current,trade:{...current.trade,...patch}}))
  const floor=floorFor(form.category)
  const fields=[
    ['retail','Retail price (₹)',0.01,undefined,0.01],
    ['wholesale','Wholesale price (₹)',0.01,undefined,0.01],
    ['threshold','Wholesale starts at (kg)',floor,5000,5],
    ['minimum','Minimum order (kg)',5,5000,1],
    ['maximum','Maximum per order (kg)',5,5000,1],
  ]
  return <fieldset className="col-span-full grid min-w-0 grid-cols-1 gap-4 rounded-2xl border border-green-900/15 bg-green-50 p-4 sm:grid-cols-2">
    <legend className="px-2 font-semibold">Retail &amp; wholesale</legend>
    {['variety','grade'].map(k=><label key={k} className="text-sm font-semibold capitalize">{k}
      <input required maxLength={60} className={input} value={t[k]} onChange={e=>update({[k]:e.target.value})}/></label>)}
    <FarmerMandi key={form.name} name={form.name} trade={t} update={update}/>
    <label className="col-span-full text-sm font-semibold">Price unit for both rates
      <select className={input} value={t.unitKg} onChange={e=>update({unitKg:Number(e.target.value),retail:'',wholesale:''})}>
        <option value="1">1 kg</option><option value="5">5 kg</option><option value="100">1 quintal (100 kg)</option>
      </select>
      <span className="mt-1 block text-xs font-normal">Changing the unit clears both prices. Enter fresh amounts in the new unit.</span>
    </label>
    {fields.map(([key,label,min,max,step])=><label key={key} className="text-sm font-semibold">{label}
      <input className={input} type="number" min={min} max={max} step={step} required value={t[key]}
        onChange={e=>update({[key]:e.target.value===''?'':Number(e.target.value)})}/>
      {step<1 && t[key]>0 && <span className="block pt-1 text-green-800">₹{perKg(t[key],t.unitKg)} / kg</span>}
    </label>)}
    <p className="col-span-full text-sm">{form.category} wholesale starts at a minimum of {floor} kg, in multiples of 5 kg. Wholesale orders require online payment.</p>
  </fieldset>
}
