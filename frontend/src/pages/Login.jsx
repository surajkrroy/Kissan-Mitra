import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { authApi } from '../services/apiClient'

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const change = (event) => setForm({ ...form, [event.target.name]: event.target.value })
  async function submit(event) {
    event.preventDefault(); setError(''); setBusy(true)
    try {
      const result = await authApi.login(form)
      localStorage.setItem('km_token', result.token)
      localStorage.setItem('km_user', JSON.stringify(result.user))
      navigate(result.user.role === 'farmer' ? '/farmer/dashboard' : '/marketplace')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <div className="min-h-screen bg-gray-50"><Navbar /><main className="mx-auto max-w-md px-6 py-14"><h1 className="text-3xl font-bold text-green-800">Login</h1><p className="mt-2 text-gray-600">Login to your Kissan-Mitra account.</p><form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl bg-white p-6 shadow-sm"><label className="block text-sm font-medium">Email<input required type="email" name="email" autoComplete="email" value={form.email} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label><label className="block text-sm font-medium">Password<input required type="password" name="password" autoComplete="current-password" value={form.password} onChange={change} className="mt-1 w-full rounded-lg border p-3" /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? 'Logging in…' : 'Login'}</button><p className="text-sm text-gray-600">New here? <Link className="font-semibold text-green-700" to="/register">Create account</Link></p></form></main></div>
}
