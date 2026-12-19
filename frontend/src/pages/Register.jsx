import { useContext, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { authApi, SessionContext } from '../services/apiClient'

export default function Register() {
  const [params] = useSearchParams()
  const [form, setForm] = useState({ name: '', email: '', password: '', role: params.get('role') === 'farmer' ? 'farmer' : 'buyer', phone: '', address: '' })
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
  return <div className="min-h-screen bg-gray-50"><Navbar /><main className="mx-auto max-w-xl px-6 py-12"><h1 className="text-3xl font-bold text-green-800">Create account</h1><p className="mt-2 text-gray-600">Join farmers and buyers on Kissan-Mitra.</p><form onSubmit={submit} className="mt-7 grid gap-4 rounded-2xl bg-white p-6 shadow-sm sm:grid-cols-2"><label className="text-sm font-medium">Full name<input required minLength="2" maxLength="80" name="name" value={form.name} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label><label className="text-sm font-medium">Account type<select name="role" value={form.role} onChange={change} className="mt-1 w-full rounded-lg border p-3"><option value="buyer">Buyer</option><option value="farmer">Farmer</option></select></label><label className="text-sm font-medium sm:col-span-2">Email<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label><label className="text-sm font-medium sm:col-span-2">Password (minimum 8 characters)<input required minLength="8" maxLength="72" type="password" name="password" autoComplete="new-password" value={form.password} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label><label className="text-sm font-medium">Phone (optional)<input name="phone" maxLength="20" value={form.phone} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label><label className="text-sm font-medium">City / location<input name="address" maxLength="300" value={form.address} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label>{error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}<button disabled={busy} className="rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60 sm:col-span-2">{busy ? 'Creating account…' : 'Create account'}</button><p className="text-sm text-gray-600 sm:col-span-2">Already registered? <Link state={state} className="font-semibold text-green-700" to="/login">Login</Link></p></form></main></div>
}
