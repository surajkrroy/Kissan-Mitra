import { useContext, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AccountLayout from '../components/AccountLayout'
import { authApi, SessionContext } from '../services/apiClient'

export default function Login() {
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
  return <AccountLayout title="Welcome back" subtitle="Log in to see your orders and listings.">
    <form onSubmit={submit} className="mt-8 space-y-4 ">
      <label className="block text-sm font-medium">Email<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>
      <label className="block text-sm font-medium">Password<input required type="password" name="password" autoComplete="current-password" value={form.password} onChange={change} className="mt-1 w-full rounded-lg border border-slate-300 p-3" /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? 'Logging in…' : 'Login'}</button><p className="text-sm text-gray-600">New here? <Link state={state} className="font-semibold text-green-700" to="/register">Create account</Link></p>
    </form>
  </AccountLayout>
}
