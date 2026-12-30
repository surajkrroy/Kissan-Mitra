import { useContext, useEffect, useState } from 'react'
import { SessionContext, apiRequest } from '../services/apiClient'

const categories = [
  ['', 'Household', 'घरेलू खरीद'],
  ['wholesaler', 'Wholesaler', 'थोक व्यापारी'],
  ['shop', 'Shop', 'दुकान'],
  ['restaurant', 'Restaurant', 'रेस्तराँ'],
  ['supermarket', 'Supermarket', 'सुपरमार्केट'],
  ['processor', 'Processor', 'प्रसंस्करण इकाई'],
  ['institution', 'Institution', 'संस्था'],
]
const input = 'mt-2 block min-h-12 w-full min-w-0 rounded-xl border border-green-950/20 bg-white px-3 text-base font-normal'

export function BusinessFields({ t, value, onChange }) {
  return <div className="grid min-w-0 gap-4 rounded-2xl bg-green-50/70 p-4 text-sm font-semibold sm:col-span-2 sm:grid-cols-2">
    <label className={value ? 'min-w-0' : 'min-w-0 sm:col-span-2'}>
      {t('Buying for', 'किसके लिए खरीद रहे हैं')}
      <select className={input} name="buyingFor" value={value?.category || ''}
        onChange={e => onChange(e.target.value ? { category:e.target.value, name:value?.name || '' } : null)}>
        {categories.map(([key,en,hi]) => <option key={key} value={key}>{t(en,hi)}</option>)}
      </select>
    </label>
    {value && <label className="min-w-0">{t('Business or institution name', 'व्यवसाय या संस्था का नाम')}
      <input className={input} autoComplete="organization" name="businessName" required pattern=".*\S.*"
        maxLength={100} value={value.name} onChange={e => onChange({ ...value, name:e.target.value })}/>
    </label>}
    <p className="font-normal text-slate-600 sm:col-span-2">{t(
      'A business profile is optional. Bulk prices depend on your order quantity.',
      'व्यवसाय की जानकारी देना वैकल्पिक है। थोक भाव ऑर्डर की मात्रा पर निर्भर है।')}</p>
  </div>
}

export function BusinessProfile({ t }) {
  const { token, canEditProfile } = useContext(SessionContext)
  const [saved, setSaved] = useState(null)
  const [value, setValue] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(false)
  const [error, setError] = useState('')
  const [reload, retry] = useState(0)
  const dirty = saved && (saved.business?.category !== value?.category || saved.business?.name !== value?.name)
  useEffect(() => {
    if (localStorage.getItem('km_token') !== token) return
    const controller = new AbortController()
    apiRequest('/auth/business', { cache:'no-store', signal:controller.signal }).then(data => {
      if (controller.signal.aborted || localStorage.getItem('km_token') !== token) return
      setSaved(data)
      setValue(data.business)
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [token, reload])

  async function submit(event) {
    event.preventDefault()
    if (!dirty || busy || !canEditProfile || localStorage.getItem('km_token') !== token) return
    if (!value && !window.confirm(t('Remove your business profile and switch to household buying?', 'व्यवसाय की जानकारी हटाकर घरेलू खरीद चुनें?'))) return
    setBusy(true)
    setError('')
    try {
      const data = await apiRequest('/auth/business', {
        method:'PUT', body:JSON.stringify({ business:value, revision:saved.revision })
      })
      if (localStorage.getItem('km_token') !== token) return
      setSaved(data)
      setValue(data.business)
      setNotice(true)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <form className="km-panel mt-5 space-y-4" onSubmit={submit}>
    <h2 className="text-xl font-bold">{t('Business profile', 'व्यवसाय की जानकारी')}</h2>
    {error && <p role="alert" className="text-red-800">{error} <button type="button" className="underline"
      onClick={() => { setError(''); setSaved(null); retry(n => n+1) }}>{t('Refresh','फिर से देखें')}</button></p>}
    {!saved && !error && <p>{t('Loading…','लोड हो रहा है…')}</p>}
    {saved && <fieldset disabled={busy || !canEditProfile} className="min-w-0">
      <BusinessFields t={t} value={value} onChange={next => { setValue(next); setNotice(false) }}/>
      {dirty && canEditProfile && <div className="mt-4 flex flex-wrap justify-end gap-3">
        <button type="button" className="km-button km-outline" onClick={() => setValue(saved.business)}>{t('Discard','बदलाव हटाएँ')}</button>
        <button className="km-button">{busy ? t('Saving…','सहेज रहे हैं…') : t('Save buying preference','खरीद की पसंद सहेजें')}</button>
      </div>}
    </fieldset>}
    {notice && <p role="status" className="text-green-800">{t('Buying preference saved.', 'खरीद की पसंद सहेजी गई।')}</p>}
  </form>
}
