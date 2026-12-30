import AccountLanguage from '../components/AccountLanguage'
import { BusinessProfile } from '../components/BusinessProfile'
import { useAccountLanguage } from '../services/accountLanguage'
import { AddressBook } from '../components/Addresses'
import { FarmerReview } from '../components/FarmerReview'
import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { apiRequest, SessionContext } from '../services/apiClient'

const fields = [
  ['name', 'Full name', 'name', 80],
  ['phone', 'Mobile number', 'tel', 20],
  ['address', 'City or locality', 'address-level2', 300],
]

export default function Profile() {
  const language = useAccountLanguage()
  const { t } = language
  const { user, canEditProfile, refreshProfile, token } = useContext(SessionContext)
  const values = Object.fromEntries(fields.map(([key]) => [key, user[key] || '']))
  const [form, setForm] = useState(values)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const changes = Object.fromEntries(Object.entries(form).filter(([key, value]) => value.trim() !== values[key]))
  const dirty = Object.keys(changes).length > 0

  function update(next) {
    setForm(next)
    setSaved(false)
    setError('')
  }

  async function save(event) {
    event.preventDefault()
    if (busy || !dirty || !canEditProfile) return
    if (token !== localStorage.getItem('km_token')) return setError('Your session changed. Reload this page.')
    setError('')
    setBusy(true)
    try {
      const result = await apiRequest('/auth/me', { method: 'PATCH', body: JSON.stringify(changes) })
      if (result.user.id !== user.id || token !== localStorage.getItem('km_token')) return
      refreshProfile(result.user)
      setForm(Object.fromEntries(fields.map(([key]) => [key, result.user[key] || ''])))
      setSaved(true)
    } catch (err) {
      setError(err.message || 'Unable to save changes.')
    } finally {
      setBusy(false)
    }
  }

  return <main lang={language.lang} className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t('My profile','मेरी प्रोफ़ाइल')}</h1>
        <AccountLanguage language={language}/>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(240px,1fr)_2fr]">
        <aside className="km-panel overflow-hidden p-0 wrap-anywhere sm:p-0">
          <div className="km-buyer h-28" />
          <div className="p-6 pt-0">
            <span className="relative -mt-10 grid size-20 place-items-center rounded-full border-4 border-white bg-lime-100 text-2xl font-bold">
              {user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}
            </span>
            <h2 className="mt-4 text-xl font-bold">{user.name}</h2>
            <p className="mt-1 text-sm text-slate-600">{user.email}</p>
            <span className="my-4 inline-block rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800 capitalize">{t(user.role,{buyer:'खरीदार',farmer:'किसान',partner:'डिलीवरी पार्टनर',admin:'एडमिन'}[user.role])}</span>
             {user.role === 'buyer' && <Link to="/orders" className="mb-4 flex items-center gap-2 font-semibold text-green-800"><Icon name="Orders"/>{t('Order history','पुराने ऑर्डर')} <span className="ml-auto">→</span></Link>}
            <Link to={user.role==='partner'?'/partner':user.role==='admin'?'/admin/dashboard':'/notifications'} className="flex items-center gap-2 border-t border-slate-100 pt-4 text-sm font-semibold text-green-700"><Icon name="Notifications"/>{user.role==='partner'?t('Delivery jobs','डिलीवरी के काम'):user.role==='admin'?t('Support desk','सहायता केंद्र'):t('Notifications','सूचनाएँ')} <span className="ml-auto">→</span></Link>
          </div>
        </aside>
        <div className="min-w-0">
        <FarmerReview key={String(dirty)} profile dirty={dirty || busy} />
        <form className="km-panel" onSubmit={save}>
          <h2 className="flex items-center gap-2 text-xl font-bold"><Icon name="Profile"/>{t('Personal details','व्यक्तिगत जानकारी')}</h2>
          {!canEditProfile && <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{t('This server allows viewing your profile only.','यहाँ आप केवल अपनी प्रोफ़ाइल देख सकते हैं।')}</p>}
          <fieldset disabled={busy} className="mt-6 grid gap-5 sm:grid-cols-2">
            {fields.map(([key, label, autoComplete, limit]) => <label key={key} className={'text-sm font-semibold ' + (key === 'address' ? 'sm:col-span-2' : '')}>
              {t(label, { name:'पूरा नाम', phone:'मोबाइल नंबर', address:'शहर या इलाका' }[key])}
              <input name={key} required={key === 'name'} type={key === 'phone' ? 'tel' : 'text'} autoComplete={autoComplete}
                value={form[key]} maxLength={limit} readOnly={!canEditProfile}
                placeholder={canEditProfile ? key === 'phone' ? t('10 digits (optional)','10 अंक (वैकल्पिक)') : t('Optional','वैकल्पिक') : t('Not provided','जानकारी उपलब्ध नहीं')}
                onChange={e => update({ ...form, [key]: e.target.value })}
                className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal read-only:bg-slate-50" />
            </label>)}
          </fieldset>
          {user.role === 'farmer' && <p className="mt-3 text-sm text-slate-600">{t('Your name and locality appear with your listings. Keep your house address private.','फसल के साथ आपका नाम और इलाका दिखता है। घर का पता यहाँ न लिखें।')}</p>}
          {user.role === 'buyer' && <p className="mt-3 text-sm text-slate-600">{t('Checkout uses your name and valid mobile number. Existing delivery addresses stay unchanged.','ऑर्डर के लिए आपका नाम और सही मोबाइल नंबर इस्तेमाल होगा। सहेजे गए पते नहीं बदलेंगे।')}</p>}
          {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
          {dirty && ['approved', 'pending'].includes(user.verification?.status) &&
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t('Saving these changes resets verification.','बदलाव सहेजने पर दोबारा सत्यापन कराना होगा।')}{user.verification.enforced !== false && t(' Your listings will stay off the marketplace until approved again.',' मंज़ूरी तक आपकी फसलें बाज़ार में नहीं दिखेंगी।')}</p>}
          {saved && <p role="status" className="mt-4 text-green-700">{t('Profile saved.','प्रोफ़ाइल सहेजी गई।')}</p>}
          {canEditProfile && <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
            <button type="button" disabled={busy || !dirty} onClick={() => update(values)} className="km-button km-outline disabled:opacity-50">{t('Discard','बदलाव हटाएँ')}</button>
            <button disabled={busy || !dirty} className="km-button disabled:opacity-50">{busy ? t('Saving…','सहेज रहे हैं…') : t('Save changes','बदलाव सहेजें')}</button>
          </div>}
        </form>
        {user.role==='buyer' && <><BusinessProfile t={t}/><AddressBook key={user.id} t={t}/></>}
        </div>
      </div>
    </div>
  </main>
}
