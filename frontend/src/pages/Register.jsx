import { BusinessFields } from '../components/BusinessProfile'
import { useAccountLanguage } from '../services/accountLanguage'
import { useContext, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import AccountLayout from '../components/AccountLayout'
import { authApi, SessionContext } from '../services/apiClient'

export default function Register() {
  const language = useAccountLanguage()
  const { t } = language
  const [business, setBusiness] = useState(null)
  const [params] = useSearchParams()
  const [form, setForm] = useState({ name: '', email: '', password: '', role: ['partner','farmer'].includes(params.get('role'))?params.get('role'):'buyer', phone: '', address: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { state } = useLocation()
  const { signIn } = useContext(SessionContext)
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const result = await authApi.register(form.role === 'buyer' && business ? { ...form, business } : form)
      signIn(result)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const partner=form.role==='partner'
  const [title, subtitle] = {
    buyer: [t('Create a buyer account','खरीदार का खाता बनाएँ'), t('Save crops, compare prices and track deliveries.','फसलें सहेजें, भाव देखें और डिलीवरी ट्रैक करें।')],
    farmer: [t('Register as a farmer','किसान के रूप में जुड़ें'), t('List your harvest and manage orders in one place.','अपनी फसल बेचें और ऑर्डर एक जगह सँभालें।')],
    partner: [t('Register as a delivery partner','डिलीवरी पार्टनर के रूप में जुड़ें'), t('Verify your mobile and vehicle to receive farm jobs.','डिलीवरी के लिए मोबाइल और वाहन का सत्यापन कराएँ।')],
  }[form.role]
  return <AccountLayout language={language} title={title} subtitle={subtitle}>
    <form onSubmit={submit} className="mt-7 grid gap-4  sm:grid-cols-2">
      <label className="min-w-0 text-sm font-medium">{t('Full name','पूरा नाम')}<input required minLength="2" maxLength="80" name="name" autoComplete="name" value={form.name} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      <label className="min-w-0 text-sm font-medium">{t('Account type','खाते का प्रकार')}<select name="role" value={form.role} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3"><option value="buyer">{t('Buyer','खरीदार')}</option><option value="farmer">{t('Farmer','किसान')}</option><option value="partner">{t('Delivery partner','डिलीवरी पार्टनर')}</option></select></label>
      <label className="min-w-0 text-sm font-medium sm:col-span-2">{t('Email','ईमेल')}<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      <label className="min-w-0 text-sm font-medium sm:col-span-2">{t('Password (minimum 8 characters)','पासवर्ड (कम से कम 8 अक्षर)')}<input required minLength="8" maxLength="72" type="password" name="password" autoComplete="new-password" value={form.password} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      <label className="min-w-0 text-sm font-medium">{partner?t('Registered mobile','पंजीकृत मोबाइल'):t('Phone (optional)','फ़ोन (वैकल्पिक)')}<input required={partner} pattern={partner?'[6-9][0-9]{9}':undefined} type="tel" autoComplete="tel" name="phone"  maxLength="20" value={form.phone} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      <label className="min-w-0 text-sm font-medium">{t('City / location','शहर या इलाका')}<input required={partner} name="address" maxLength="300" value={form.address} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      {form.role === 'buyer' && <BusinessFields t={t} value={business} onChange={setBusiness}/>}
      {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}<button disabled={busy} className="rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60 sm:col-span-2">{busy ? t('Creating account…','खाता बन रहा है…') : t('Create account','खाता बनाएँ')}</button><p className="text-sm text-gray-600 sm:col-span-2">{t('Already registered?','खाता है?')} <Link state={state} className="font-semibold text-green-700" to="/login">{t('Login','लॉग इन')}</Link></p>
    </form>
  </AccountLayout>
}
