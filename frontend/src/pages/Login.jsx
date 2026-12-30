import { useAccountLanguage } from '../services/accountLanguage'
import { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AccountLayout from '../components/AccountLayout'
import { authApi, SessionContext } from '../services/apiClient'

export default function Login() {
  const language = useAccountLanguage()
  const { t } = language
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { state } = useLocation()
  const { signIn } = useContext(SessionContext)
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const result = await authApi.login(form)
      signIn(result)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <AccountLayout language={language} title={t('Welcome back','फिर से स्वागत है')} subtitle={t('Log in to see your orders and listings.','अपने ऑर्डर और फसलें देखने के लिए लॉग इन करें।')}>
    <form onSubmit={submit} className="mt-8 space-y-4 ">
      <label className="block text-sm font-medium">{t('Email','ईमेल')}<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>
      <label className="block text-sm font-medium">{t('Password','पासवर्ड')}<input required type="password" name="password" autoComplete="current-password" value={form.password} onChange={change} className="mt-1 min-w-0 w-full text-base rounded-lg border border-slate-300 p-3" /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? t('Logging in…','लॉग इन हो रहा है…') : t('Login','लॉग इन')}</button><p className="text-sm text-gray-600">{t('New here?','नए हैं?')} <Link state={state} className="font-semibold text-green-700" to="/register">{t('Create account','खाता बनाएँ')}</Link></p>
    </form>
  </AccountLayout>
}
