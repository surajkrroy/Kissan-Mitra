import { useContext, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import AccountLayout from '../components/AccountLayout'
import { authApi, SessionContext } from '../services/apiClient'

export default function Register() {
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
      const result = await authApi.register(form)
      signIn(result)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const partner=form.role==='partner'
  return <AccountLayout title={partner?'Register as a delivery partner':form.role === 'buyer' ? 'Create a buyer account' : 'Register as a farmer'} subtitle={partner?'Verify your mobile and vehicle to receive farm jobs.':form.role === 'buyer' ? 'Save crops, compare prices and track deliveries.' : 'List your harvest and manage orders in one place.'}>
    <form onSubmit={submit} className="mt-7 grid gap-4  sm:grid-cols-2">
      <label className="text-sm font-medium">Full name<input required minLength="2" maxLength="80" name="name" value={form.name} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>
      <label className="text-sm font-medium">Account type<select name="role" value={form.role} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3"><option value="buyer">Buyer</option><option value="farmer">Farmer</option><option value="partner">Delivery partner</option></select></label>
      <label className="text-sm font-medium sm:col-span-2">Email<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>
      <label className="text-sm font-medium sm:col-span-2">Password (minimum 8 characters)<input required minLength="8" maxLength="72" type="password" name="password" autoComplete="new-password" value={form.password} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>
      <label className="text-sm font-medium">{partner?'Registered mobile':'Phone (optional)'}<input required={partner} pattern={partner?'[6-9][0-9]{9}':undefined} name="phone"  maxLength="20" value={form.phone} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>
      <label className="text-sm font-medium">City / location<input required={partner} name="address" maxLength="300" value={form.address} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>{error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}<button disabled={busy} className="rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60 sm:col-span-2">{busy ? 'Creating account…' : 'Create account'}</button><p className="text-sm text-gray-600 sm:col-span-2">Already registered? <Link state={state} className="font-semibold text-green-700" to="/login">Login</Link></p>
    </form>
  </AccountLayout>
}
