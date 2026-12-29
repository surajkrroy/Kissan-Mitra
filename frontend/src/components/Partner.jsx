import {useState,useContext,useEffect} from 'react'
import {apiRequest,SessionContext} from '../services/apiClient'

const input='mt-1 block w-full min-w-0 rounded-xl border border-green-900/20 bg-white p-3 text-base'
const small='rounded-xl border border-green-800 px-4 py-2 font-semibold text-green-900 disabled:opacity-50'
function request(path,body,method='POST'){
  return apiRequest('/auth/partner/'+path,{method,body:JSON.stringify(body)})
}

function usePartner(path){
  const [version,setVersion]=useState(0)
  const [state,set]=useState({})
  const [busy,lock]=useState(false)
  function reload(){set({});setVersion(n=>n+1)}
  useEffect(()=>{
    const c=new AbortController()
    apiRequest('/auth/partner/'+path,{signal:c.signal})
      .then(data=>{if(!c.signal.aborted)set({data})})
      .catch(e=>{if(!c.signal.aborted)set({error:e.message})})
    return ()=>c.abort()
  },[path,version])
  async function run(task,done=reload){
    lock(true)
    set(s=>({...s,error:''}))
    try{done(await task())}catch(e){set(s=>({...s,error:e.message}))}finally{lock(false)}
  }
  return {...state,busy,run,reload}
}

function Feedback({state}){
  return state.error?<p role="alert" className="my-3 text-red-800">{state.error}</p>:!state.data?<p role="status">Loading…</p>:null
}
function Jobs(){
  const state=usePartner('jobs')
  return <section className="km-panel">
    <h2 className="text-xl font-bold">Active jobs</h2>
    <Feedback state={state}/>
    {state.data?.data.length===0&&<p className="mt-3">No active trips. Refresh after a farmer sends an offer.</p>}
    {state.data?.data.map(job=><article key={job.id} className="mt-4 space-y-3 border-t py-4">
      <strong>#{job.reference} · {job.status==='shipped'?'In transit':job.state==='accepted'?'Awaiting dispatch':'New offer'}</strong>
      {job.items.map((i,n)=><p key={n}>{i.name} · {i.quantityKg} kg {i.origin&&' · From '+i.origin}
        {i.trips&&' · '+i.trips+' trip(s)'}{i.distanceKm!=null&&' · ~'+i.distanceKm+' km'}</p>)}
      {job.destination?<p className="rounded-xl bg-green-50 p-3 break-words">Deliver to {job.destination}</p>:
        <div className="flex flex-wrap gap-3">
          <button disabled={state.busy} className="km-button" onClick={()=>{
            if(window.confirm('Confirm you can safely carry the listed loads, including packaging, for all planned trips.'))
              state.run(()=>request('jobs/'+job.id,{action:'accept'},'PATCH'))
          }}>Accept job</button>
          <button disabled={state.busy} className={small} onClick={()=>state.run(()=>request('jobs/'+job.id,{action:'decline'},'PATCH'))}>Decline</button>
        </div>}
    </article>)}
  </section>
}

function Application({state,user}){
  const {data:p,busy,run}=state
  const [challenge,setChallenge]=useState('')
  const [contact,setContact]=useState('')
  const [otp,setOtp]=useState('')
  function send(){
    run(()=>request('mobile/send',{phone:user.phone,consent:true}),r=>{setChallenge(r.challenge);setOtp('')})
  }
  function submit(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    run(async()=>{
      try{return await request('apply',{...values,contact,payloadKg:Number(values.payloadKg)})}
      catch(err){setContact('');setChallenge('');throw err}
    })
  }
  return <section className="km-panel space-y-5">
    {p.reason&&<p role="alert" className="rounded-xl bg-amber-50 p-3">Review declined · {p.reason}. Check your details before resubmitting.</p>}
    <h2 className="text-xl font-bold">1 · Verify mobile</h2>
    <p>{user.name} · {user.address} · Mobile ending {user.phone.slice(-4)}</p>
    {!p.sms?<p className="rounded-xl bg-amber-50 p-4">SMS verification is unavailable. You can review the requirements, but cannot apply or receive jobs yet.</p>:
      contact?<p className="font-semibold text-green-800">Mobile verified · Submit within 30 minutes</p>:<>
        <button className={small} disabled={busy} onClick={send}>{challenge?'Resend OTP':'Send me an SMS code'}</button>
        {challenge&&<form className="flex flex-wrap items-end gap-3" onSubmit={e=>{
          e.preventDefault()
          run(()=>request('mobile/check',{challenge,code:otp}),r=>{setContact(r.contact);setOtp('')})
        }}>
          <label>SMS code<input className={input} required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{4,10}" value={otp} onChange={e=>setOtp(e.target.value)}/></label>
          <button disabled={busy} className="km-button">Verify OTP</button>
        </form>}
      </>}
    <h2 className="border-t pt-5 text-xl font-bold">2 · Vehicle details</h2>
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <label>Vehicle type<select className={input} name="vehicle" defaultValue={p.vehicle}>{['Two-wheeler','Three-wheeler','Van','Truck','Tractor'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Registration number<input required minLength={6} maxLength={12} pattern="[A-Za-z0-9]{6,12}" name="plate" defaultValue={p.plate} onChange={e=>{e.target.value=e.target.value.toUpperCase()}} className={input} placeholder="Letters and numbers only"/></label>
      <label>Payload including packaging (kg)<input required type="number" name="payloadKg" min="1" max="100000" defaultValue={p.payloadKg} className={input}/></label>
      <p className="text-sm text-slate-600 sm:col-span-2">Show your original ID and vehicle documents to the reviewer in person. Do not enter ID numbers or upload documents here. Profile details lock during review and after approval.</p>
      <button disabled={busy||!contact} className="km-button disabled:opacity-50">Submit for review</button>
    </form>
  </section>
}

export function PartnerPage(){
  const {user}=useContext(SessionContext)
  const state=usePartner('me')
  const p=state.data
  return <main className="km-container my-8 max-w-4xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold text-green-950">Delivery partner</h1>
      <button className={small} disabled={state.busy} onClick={state.reload}>Refresh</button>
    </header>
    <Feedback state={state}/>
    {p&&(p.status==='approved'?<>
      <section className="km-panel space-y-2">
        <h2 className="font-bold text-green-800">Approved · {p.vehicle} · {p.payloadKg} kg</h2>
        <p>Share your partner code with farmers who can offer you jobs.</p>
        <code className="block break-all rounded-lg bg-green-50 p-3 text-lg">{p.code}</code>
      </section>
      <Jobs/>
    </>:p.status==='pending'?<section className="km-panel space-y-3">
      <h2 className="text-xl font-bold">Awaiting admin review</h2>
      <p>{p.vehicle} · {p.plate} · {p.payloadKg} kg</p>
      <p>Present your original ID and vehicle papers to the reviewer. Jobs become available after approval.</p>
    </section>:<Application state={state} user={user}/>)}
  </main>
}

export function PartnerQueue(){
  const state=usePartner('queue')
  return <section className="km-panel mb-5">
    <h2 className="text-xl font-bold">Delivery partner applications</h2>
    <Feedback state={state}/>
    {state.data?.data.length===0&&<p className="mt-3">No pending applications.</p>}
    {state.data?.data.map(p=><form key={p.id} className="mt-4 grid gap-3 border-t py-4 break-words" onSubmit={e=>{
      e.preventDefault()
      const values=Object.fromEntries(new FormData(e.currentTarget))
      state.run(()=>request('queue/'+p.id,{decision:values.decision,checked:!!values.checked,reason:values.reason},'PATCH'))
    }}>
      <strong>{p.name} · {p.address}</strong>
      <p>OTP verified · {p.phone} · {p.vehicle} · {p.plate} · {p.payloadKg} kg</p>
      <label><input type="checkbox" name="checked"/> I inspected the original identity and vehicle papers and verified the declared payload.</label>
      <div className="flex flex-wrap items-end gap-3">
        <label>Decision<select className={input} name="decision"><option value="approved">Approve</option><option value="rejected">Reject</option></select></label>
        <label>Reason if rejecting<select className={input} name="reason"><option value="">Choose reason</option><option>Identity mismatch</option><option>Vehicle mismatch</option><option>Incomplete checks</option></select></label>
        <button disabled={state.busy} className="km-button">Save decision</button>
      </div>
    </form>)}
  </section>
}

export function OfferJob({order,refresh,dispatch,disabled}){
  const [error,setError]=useState('')
  const [busy,lock]=useState(false)
  const a=order.assignment
  async function act(e){
    e.preventDefault()
    lock(true)
    try{
      if(a)await request('jobs/'+a._id,{action:'withdraw'},'PATCH')
      else await request('offer/'+order._id,{code:e.currentTarget.elements.code.value.trim().toLowerCase()})
      refresh()
    }catch(err){setError(err.message)}finally{lock(false)}
  }
  return <form className="my-4 rounded-xl bg-green-50 p-4" onSubmit={act}>
    <fieldset disabled={busy||disabled} className="flex flex-wrap items-end gap-3 text-sm">
      {a?<strong>{a.name} · {a.state==='accepted'?'Accepted':'Awaiting acceptance'}</strong>:
        <label className="min-w-0">Registered partner code<input className={input} name="code" required pattern="[a-fA-F0-9]{20}"/></label>}
      <button className={small}>{a?'Withdraw job':'Offer job'}</button>
      {a?.state==='accepted'&&<button type="button" className="km-button" onClick={dispatch}>Dispatch with partner</button>}
    </fieldset>
    {error&&<p role="alert" className="mt-2 text-red-800">{error}</p>}
  </form>
}
