import { useContext, useEffect, useRef, useState } from 'react'
import { apiRequest, AreaContext, SessionContext } from '../services/apiClient'
import AreaPicker from './AreaPicker'
import Icon from './Icon'

export default function MarketSetup({ dismiss }) {
  const { contact, setContact } = useContext(SessionContext)
  const [area, setArea] = useContext(AreaContext)
  const [point, setPoint] = useState(area?.center)
  const [range, setRange] = useState(area?.radiusKm || 10)
  const [phone, setPhone] = useState(contact?.phone || '')
  const [proof, setProof] = useState(contact?.contact || '')
  const [expires, setExpires] = useState(contact?.expires)
  const [challenge, setChallenge] = useState('')
  const [code, setCode] = useState('')
  const [sms, setSms] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)
  const dialog = useRef(null)
  const valid = /^[6-9]\d{9}$/.test(phone)
  useEffect(() => {
    const element = dialog.current
    const controller = new AbortController()
    // Keep mobile keyboards closed until the visitor taps the number field.
    element.querySelector('h2').setAttribute('autofocus', '')
    element.showModal()
    apiRequest('/mobile/options', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) })
      .then(data => { if (!controller.signal.aborted) setSms(data.sms === true) })
      .catch(() => { if (!controller.signal.aborted) setSms(false) })
    return () => { controller.abort(); element.close() }
  }, [])
  useEffect(() => {
    if (!wait) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  useEffect(() => {
    if (!proof) return
    const timer = setTimeout(() => setProof(''), Math.max(0, expires - Date.now()))
    return () => clearTimeout(timer)
  }, [proof, expires])

  async function otp(check) {
    if (busy || !valid || !sms) return
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest(check ? '/mobile/check' : '/mobile/send', {
        method: 'POST', signal: AbortSignal.timeout(12000),
        body: JSON.stringify(check ? { challenge, code } : { phone, consent: true }),
      })
      if (check) { setChallenge(''); setProof(data.contact); setExpires(Date.now() + data.validSeconds * 1000) }
      else { setChallenge(data.challenge); setWait(60) }
      setCode('')
    } catch (err) {
      setError(err.status ? err.message : 'Could not reach the SMS service. Retry or skip.')
    } finally { setBusy(false) }
  }

  function apply() {
    if (phone && !valid) return setError('Enter a 10-digit mobile number starting with 6–9 or clear it.')
    setContact(phone ? { phone, contact: proof, expires } : null)
    setArea(point ? { center: point, radiusKm: range } : null)
    dismiss()
  }

  return <dialog ref={dialog} onCancel={dismiss} aria-labelledby="market-setup-title"
    className="m-auto max-h-[94dvh] w-[min(94vw,470px)] overflow-y-auto rounded-3xl bg-white text-green-950 shadow-2xl backdrop:bg-green-950/55 backdrop:backdrop-blur-sm">
    <header className="km-buyer relative overflow-hidden px-6 py-5 text-white">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest"><Icon name="Leaf"/> Kissan Mitra</p>
      <h2 id="market-setup-title" tabIndex={-1} className="outline-none mt-3 max-w-64 text-2xl font-bold">Shop nearby farms</h2>
      <p className="mt-1 text-sm text-green-50">Both steps are optional.</p>
    </header>
    <div className="space-y-5 p-5 sm:p-6">
      <div>
        <label htmlFor="setup-phone" className="flex items-center gap-2 font-semibold"><Icon name="Mobile"/> Delivery mobile</label>
        <div className="mt-3 flex flex-wrap gap-2">
          <div className="flex min-w-40 flex-1 items-center rounded-xl border border-green-950/20 px-3 focus-within:ring-2 focus-within:ring-green-700">
            <span className="mr-3 border-r border-slate-200 pr-3 text-sm font-semibold">+91</span>
            <input id="setup-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="10-digit number"
              className="min-w-0 flex-1 py-3 text-base outline-none" value={phone} disabled={busy}
              onChange={e => { setPhone(e.target.value.replace(/\D/g,'')); setChallenge(''); setCode(''); setProof(''); setError('') }} />
          </div>
          {sms && !proof && <button className="km-button disabled:opacity-50" disabled={busy || !valid || wait > 0}
            onClick={() => otp(false)}>{wait ? 'Resend in ' + wait + 's' : challenge ? 'Resend OTP' : 'Send OTP'}</button>}
        </div>
        {proof ? <p role="status" className="mt-2 text-sm font-semibold text-green-700">✓ SMS confirmed · Valid for 30 minutes</p> :
          <p className="mt-2 text-xs leading-5 text-slate-600">{sms === null ? 'Checking SMS availability…' :
            sms ? 'Select Send OTP to receive one verification SMS. You can continue without verification.' :
              'SMS verification is unavailable. You can still fill in your delivery number for checkout.'}</p>}
        {import.meta.env.VITE_KM_STAGE === 'staging' && !sms && <p className="mt-1 text-xs text-amber-900">Staging · Use test details only.</p>}
        {challenge && !proof && <form className="mt-3 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); otp(true) }}>
          <input aria-label="SMS code" className="w-32 flex-1 rounded-xl border border-slate-300 px-3 py-2" inputMode="numeric"
            autoComplete="one-time-code" required pattern="[0-9]{4,10}" maxLength={10} placeholder="Enter OTP" value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g,''))} />
          <button disabled={busy} className="km-button">Verify OTP</button>
        </form>}
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
      <div className="rounded-2xl border border-green-950/10 bg-green-50 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="setup-radius" className="flex items-center gap-2 font-semibold"><Icon name="Location"/> Nearby crops</label>
          <select id="setup-radius" aria-label="Distance range in kilometres" value={range} onChange={e => setRange(Number(e.target.value))}
            className="rounded-lg border border-green-900/15 bg-white p-2 text-sm font-semibold">
            {[5,10,20,25,50,100,200].map(km => <option key={km} value={km}>{km} km</option>)}
          </select>
        </div>
        <AreaPicker point={point} onChange={setPoint} />
      </div>
      <div className="flex items-center gap-3">
        <button className="km-button km-outline flex-1" onClick={dismiss}>Skip</button>
        <button className="km-button flex-[2] disabled:opacity-50" disabled={busy} onClick={apply}>Continue →</button>
      </div>
    </div>
  </dialog>
}
