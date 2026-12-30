import { useContext, useEffect, useState } from 'react'
import { apiRequest, SessionContext } from '../services/apiClient'
import Icon from './Icon'

const fields = [
  ['label','Label',32,'off'], ['fullName','Recipient name',100,'name'],
  ['mobile','Mobile number',10,'tel','[6-9][0-9]{9}'],
  ['pinCode','PIN code',6,'postal-code','[1-9][0-9]{5}'],
  ['city','City',100,'address-level2'], ['address','House, street or village',300,'street-address'],
]
const input='mt-1 block w-full min-w-0 rounded-xl border border-green-950/15 bg-white p-3 text-base font-normal'
const button='min-h-10 rounded-xl px-3 py-2 font-semibold text-green-800 hover:bg-green-50 disabled:opacity-50'
function useAddresses(){
  const {user,token,canEditProfile}=useContext(SessionContext)
  const [book,setBook]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,refresh]=useState(0)
  const current=()=>token===localStorage.getItem('km_token')
  useEffect(()=>{
    if(token!==localStorage.getItem('km_token'))return
    const c=new AbortController()
    apiRequest('/auth/addresses',{signal:c.signal,cache:'no-store'}).then(data=>{
      if(!c.signal.aborted && token===localStorage.getItem('km_token'))setBook(data)
    }).catch(()=>{if(!c.signal.aborted)setError('Could not load saved addresses.')})
    return ()=>c.abort()
  },[revision,token])
  function reload(){ setBook(null);setError('');refresh(n=>n+1) }
  async function write(method,id,entry){
    if(!current()||!canEditProfile||!book||busy)return false
    setBusy(true);setError('')
    try{
      const updated=await apiRequest('/auth/addresses'+(id?'/'+id:''),{
        method,body:JSON.stringify({entry,revision:book.revision})
      })
      if(!current())return false
      setBook(updated)
      return true
    }catch(err){setError(err.message);return false}
    finally{setBusy(false)}
  }
  return {user,canEditProfile,book,error,busy,reload,write,setError}
}

export function AddressBook({ t }){
  const {user,canEditProfile,book,error,busy,reload,write,setError}=useAddresses()
  const [editing,edit]=useState(null)
  const [notice,notify]=useState('')
  function start(row){notify('');setError('');edit(row)}
  async function save(e){
    e.preventDefault()
    const entry=Object.fromEntries(new FormData(e.currentTarget))
    if(await write(editing._id?'PUT':'POST',editing._id,entry)){
      edit(null);notify(t('Address saved.','पता सहेजा गया।'))
    }
  }
  async function remove(row){
    if(!window.confirm(t('Remove '+row.label+' from saved addresses? Existing orders will stay unchanged.',row.label+' को सहेजे गए पतों से हटाएँ? पुराने ऑर्डर नहीं बदलेंगे।')))return
    notify('')
    if(await write('DELETE',row._id))notify(t('Address removed.','पता हटाया गया।'))
  }
  return <section className="km-panel mt-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="Location"/>{t('Saved addresses','सहेजे गए पते')}</h2>
      {canEditProfile&&book&&!editing&&book.data.length<book.limit&&<button disabled={busy} className={button} onClick={()=>start({fullName:user.name,mobile:user.phone})}>{t('+ Add address','+ पता जोड़ें')}</button>}
    </div>
    {error&&<p role="alert" className="text-red-800">{error} <button className={button} onClick={()=>{edit(null);reload()}}>{t('Refresh','फिर से देखें')}</button></p>}
    {notice&&<p role="status" className="text-green-800">{notice}</p>}
    {!book&&!error&&<p>{t('Loading addresses…','पते लोड हो रहे हैं…')}</p>}
    {editing?<form onSubmit={save}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
        {fields.map(([name,title,max,autoComplete,pattern])=><label key={name} className="min-w-0 text-sm font-semibold">{t(title, { label:'पते का नाम', fullName:'प्राप्तकर्ता का नाम', mobile:'मोबाइल नंबर', pinCode:'पिन कोड', city:'शहर', address:'मकान, गली या गाँव' }[name])}
          <input required name={name} className={input} defaultValue={editing[name]||''} pattern={pattern}
            inputMode={pattern?'numeric':'text'} maxLength={max} autoComplete={autoComplete} placeholder={name==='label'?t('Home, shop or office','घर, दुकान या कार्यालय'):undefined}/>
        </label>)}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className="km-button">{busy?t('Saving…','सहेज रहे हैं…'):t('Save address','पता सहेजें')}</button>
          <button type="button" className={button} onClick={()=>start(null)}>{t('Cancel','रद्द करें')}</button>
        </div>
      </fieldset>
    </form>:book?.data.length?<div className="divide-y divide-green-950/10">{book.data.map(row=>
      <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={row._id}>
        <div className="min-w-0 flex-1 basis-52 wrap-anywhere">
          <strong>{row.label}</strong>
          <p className="mt-1 text-sm">{row.fullName} · {row.mobile}</p>
          <p className="text-sm text-slate-600">{row.address}, {row.city} · {row.pinCode}</p>
        </div>
        {canEditProfile&&<div><button className={button} disabled={busy} onClick={()=>start(row)}>{t('Edit','बदलें')}</button>
          <button className={button+' text-red-800'} disabled={busy} onClick={()=>remove(row)}>{t('Remove','हटाएँ')}</button></div>}
      </article>)}</div>:book&&<p className="text-sm text-slate-600">{t('No saved addresses yet. You can still enter your address at checkout.','कोई पता नहीं सहेजा गया। ऑर्डर करते समय भी पता भर सकते हैं।')}</p>}
  </section>
}

export function CheckoutAddresses({choose,disabled}){
  const {book,error,reload}=useAddresses()
  if(error)return <p className="mt-3 text-sm">{error} Enter the address below or <button type="button" onClick={reload} className="underline">retry</button>.</p>
  if(!book?.data.length)return null
  return <label className="mt-5 block min-w-0 rounded-xl bg-green-50 p-4 text-sm font-semibold">Use a saved address
    <select className={input} disabled={disabled} value="" onChange={e=>{
      const row=book.data.find(r=>r._id===e.target.value)
      if(row)choose(Object.fromEntries(fields.slice(1).map(([key])=>[key,row[key]])))
    }}>
      <option value="" disabled>Choose to fill the fields below</option>
      {book.data.map(r=><option key={r._id} value={r._id}>{r.label} · {r.city} · {r.pinCode}</option>)}
    </select>
    <span className="mt-2 block font-normal">Review the filled details. Confirm the delivery area again for distance-limited crops.</span>
  </label>
}
