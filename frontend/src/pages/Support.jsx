import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../services/apiClient'

const input='block w-full rounded-xl border border-slate-200 bg-white p-3 my-3'
const button='km-button km-outline text-sm'
export function Results({path,children}) {
  const [page,setPage]=useState(1)
  const [result,setResult]=useState(null)
  const url=path+'&page='+page
  useEffect(()=>{
    const controller=new AbortController()
    apiRequest(url,{signal:controller.signal}).then(data=>setResult({...data,url}))
      .catch(e=>{if(!controller.signal.aborted)setResult({error:e.message,url})})
    return ()=>controller.abort()
  },[url])
  if(result?.url!==url)return <p role="status" className="py-4">Loading…</p>
  if(result.error)return <p role="alert">{result.error}</p>
  return <div className="grid gap-3 py-4">
    {result.data.length?children(result.data):<p>No records found.</p>}
    {(page>1 || result.more || result.pagination?.pages>1) && <div className="flex items-center gap-4">
      <button className={button} disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>{page}
      <button className={button} disabled={!result.more && !(result.pagination?.pages>page)} onClick={()=>setPage(page+1)}>Next</button>
    </div>}
  </div>
}
export function BuyerProfile({person,back}) {
  const [open,setOpen]=useState(false)
  return <section className="km-panel my-4">
    <button className="text-sm text-green-800 underline" onClick={back}>← Back</button>
    <h2 className="my-3 text-xl font-bold">{person.name}</h2>
    <p className="mb-4 capitalize">{person.role} · #{person._id.slice(-6)}</p>
    {person.role==='buyer' && <button className={button} onClick={()=>setOpen(!open)}>{open?'Hide':'View'} order history</button>}
    {open && <Results path={'/admin/accounts/'+person._id+'/orders?view=history'}>{rows=>rows.map(o=>
      <article key={o._id} className="border-t border-slate-200 py-3">
        <strong>#{o._id.slice(-6)} · {new Date(o.createdAt).toLocaleDateString('en-IN')} · ₹{o.totalAmount}</strong>
        <p>{o.items.map(i=>i.name+' × '+i.quantityKg+' kg').join(', ')}</p>
        <p className="capitalize text-green-800">{(o.returnStatus || o.status).replaceAll('_',' ')}</p>
      </article>)}</Results>}
  </section>
}
export default function Support({admin=false,closed=false,group}) {
  const [params]=useSearchParams()
  const orderId=params.get('order') || undefined
  const [revision,setRevision]=useState(0)
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [person,setPerson]=useState(null)
  async function submit(e,id){
    e.preventDefault()
    const form=e.currentTarget
    setBusy(true)
    try{
      const data=Object.fromEntries(new FormData(form))
      await apiRequest('/orders/support'+(id?'/'+id:''),{method:id?'PATCH':'POST',body:JSON.stringify(id?data:{...data,orderId})})
      form.reset()
      setRevision(n=>n+1)
      setFeedback(id?'Reply saved. Request closed.':'Request sent. View replies here.')
    }catch(err){setFeedback(err.message)}finally{setBusy(false)}
  }
  if(person)return <BuyerProfile person={person} back={()=>setPerson(null)}/>
  return <section className={admin?'py-3':'mx-auto max-w-3xl px-4 py-8'}>
    {!admin && <form className="km-panel" onSubmit={e=>submit(e)}>
      <h1 className="text-2xl font-bold">Help & complaints</h1>
      {orderId && <p className="mt-2">Order #{orderId.slice(-6)} · <Link className="underline" to="/support">Remove order</Link></p>}
      <label>Topic<select className={input} name="kind"><option>Help</option><option>Complaint</option><option>Report</option></select></label>
      <label>What happened?<textarea className={input} required name="message" maxLength={600} placeholder="Leave out passwords, OTPs and payment details." /></label>
      <button className="km-button" disabled={busy}>Send request</button>
    </form>}
    <p className="mt-3" role="status">{feedback}</p>
    <Results key={revision} path={'/orders/support'+(admin?'/queue':'')+'?closed='+Number(closed)+(admin?'&group='+group:'')}>{rows=>rows.map(row=>{
      const t=admin?row.tickets:row
      return <article className="km-panel wrap-anywhere" key={t._id}>
        <div className="flex flex-wrap justify-between gap-2">
          <strong>{t.kind} · {t.closed?'Closed':'Open'} {t.orderId && '· #'+t.orderId.slice(-6)}</strong>
          <span className="text-sm text-slate-600">{new Date(t.createdAt).toLocaleString('en-IN')}</span>
        </div>
        {admin && <button className="my-2 text-green-800 underline" onClick={()=>setPerson(row)}>{row.name} · {row.role} profile</button>}
        <p className="my-3 whitespace-pre-line">{t.message}</p>
        {t.reply && <p className="rounded-xl bg-green-50 p-4">Support · {t.reply}</p>}
        {admin && !closed && <form onSubmit={e=>submit(e,t._id)}>
          <textarea className={input} required name="reply" aria-label="Reply" maxLength={600} placeholder="Reply to this request"/>
          <button className="km-button" disabled={busy}>Reply & close</button>
        </form>}
      </article>
    })}</Results>
  </section>
}
