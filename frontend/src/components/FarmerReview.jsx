import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest, authApi, SessionContext } from '../services/apiClient'
import Icon from './Icon'

const reasons = {
  name_mismatch: 'Profile name could not be confirmed',
  farm_unconfirmed: 'Farming activity could not be confirmed',
  check_incomplete: 'Identity check was incomplete',
}
const states = {
  approved: ['Approved', 'bg-green-100 text-green-800'],
  pending: ['In review', 'bg-amber-100 text-amber-900'],
  rejected: ['Not approved', 'bg-rose-100 text-rose-800'],
  unsubmitted: ['Action needed', 'bg-sky-100 text-sky-900'],
}

export function FarmerReview({ profile = false, dirty = false }) {
  const { user, refreshProfile, token } = useContext(SessionContext)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const review = user.verification
  if (!review || user.role !== 'farmer') return null
  const { status, reference, reason } = review
  const [label, color] = states[status]
  const eligible = status === 'unsubmitted' || status === 'rejected'

  async function request(submit) {
    if (busy || dirty) return
    if (localStorage.getItem('km_token') !== token) return setError('Session changed. Reload to continue.')
    setBusy(true)
    setError('')
    try {
      if (submit) {
        const result = await apiRequest('/auth/farmer-verification', {
          method: 'POST', body: JSON.stringify({ confirm: true }),
        })
        refreshProfile({ ...user, verification: result.verification })
        setConfirmed(false)
      } else {
        const result = await authApi.me()
        refreshProfile(result.user)
      }
    } catch (err) {
      setError(err.message || 'Unable to check verification.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="km-panel mb-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Icon name="Profile" />Farmer verification</h2>
        <span role="status" className={'rounded-full px-3 py-1 text-xs font-bold ' + color}>{label}</span>
      </div>
      <button type="button" className="text-sm font-semibold text-green-700 underline disabled:opacity-50"
        disabled={busy || dirty} onClick={() => request(false)}>{busy ? 'Checking…' : 'Refresh status'}</button>
    </div>
    <p className="mt-3 text-sm text-slate-600">
      {status === 'approved' ? 'An admin approved your profile. You can publish crops.'
        : review.enforced === false ? 'Staging review is open. You can continue selling while the admin checks requests. Approval will be required once enforcement starts.'
        : status === 'pending' ? 'An admin needs to check your identity and farming activity before your listings can go live.'
          : 'Request admin approval to publish and sell crops. You can still manage existing orders.'}
    </p>
    {reference && <p className="mt-2 text-sm font-medium">Request #{reference} · {new Date(review.reviewedAt || review.submittedAt).toLocaleDateString('en-IN')}</p>}
    {reason && <p className="mt-2 text-sm text-rose-800">{reasons[reason]}. Resolve this with the admin before resubmitting.</p>}
    {eligible && (profile ? <>
      <p className="mt-4 text-sm text-slate-600">The admin will see your saved name and locality. Complete the identity check offline. Do not submit ID numbers or documents here.</p>
      <label className="my-4 flex items-start gap-3 text-sm font-medium">
        <input className="mt-1" type="checkbox" checked={confirmed && !dirty} disabled={busy || dirty} onChange={e => setConfirmed(e.target.checked)} />
        I confirm my saved details and request a manual farmer check.
      </label>
      {dirty && <p className="mb-3 text-sm text-amber-900">Save or discard profile changes first.</p>}
      <button type="button" className="km-button disabled:opacity-50" disabled={busy || dirty || !confirmed}
        onClick={() => request(true)}>{status === 'rejected' ? 'Resubmit request' : 'Request verification'}</button>
    </> : <Link className="km-button mt-4" to="/profile">Review my profile →</Link>)}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>
}

function ReviewRow({ row, onDecision, busy }) {
  const [checked, setChecked] = useState(false)
  const [reason, setReason] = useState('')
  const ref = row.verification._id.slice(-8).toUpperCase()
  return <article className="km-panel wrap-anywhere">
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="text-lg font-bold">{row.name}</h3>
        <p className="mt-1 text-sm text-slate-600">{row.address || 'No locality provided'}</p></div>
      <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-900">#{ref}</span>
    </header>
    <p className="mt-3 text-xs text-slate-600">Submitted {new Date(row.verification.submittedAt).toLocaleString('en-IN')}</p>
    <label className="my-4 flex items-start gap-3 border-t border-green-950/10 pt-4 text-sm">
      <input className="mt-1" type="checkbox" checked={checked} disabled={busy} onChange={e => { setChecked(e.target.checked); setReason('') }} />
      I independently checked this farmer’s identity and farming activity offline.
    </label>
    <button className="km-button w-full disabled:opacity-40" disabled={!checked || busy}
      onClick={() => onDecision(row, { decision: 'approved', checked })}>Approve farmer</button>
    <div className="mt-4 flex flex-wrap gap-2">
      <select aria-label="Reason for rejection" className="min-w-0 flex-1 basis-48 rounded-xl border border-slate-300 px-2 py-3 text-sm"
        disabled={busy} value={reason} onChange={e => { setReason(e.target.value); setChecked(false) }}>
        <option value="">Reason for rejection</option>
        {Object.entries(reasons).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <button className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-800 disabled:opacity-40"
        disabled={!reason || busy} onClick={() => onDecision(row, { decision: 'rejected', reason })}>Reject</button>
    </div>
  </article>
}

export function ReviewQueue({ onUpdate }) {
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const { token } = useContext(SessionContext)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/admin/farmer-verifications?page=' + page, { signal: controller.signal }).then(response => {
      if (controller.signal.aborted) return
      if (page > 1 && !response.data.length) setPage(page - 1)
      else setResult(response)
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [page, revision])

  function reload(next = page) {
    setResult(null)
    setError('')
    setPage(next)
    setRevision(n => n + 1)
  }

  async function decide(row, body) {
    if (busy || !window.confirm('Record ' + body.decision + ' for ' + row.name + ' (#' + row.verification._id.slice(-8).toUpperCase() + ')?')) return
    if (token !== localStorage.getItem('km_token')) return setError('Session changed. Reload to continue.')
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await apiRequest('/admin/farmer-verifications/' + row._id + '/' + row.verification._id,
        { method: 'PATCH', body: JSON.stringify(body) })
      setMessage(row.name + ' · Request ' + body.decision + '.')
      reload()
      onUpdate()
    } catch (err) {
      setError(err.message || 'Could not record the review.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="mt-6 text-green-950">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Pending farmer reviews {result && '(' + result.total + ')'}</h2>
      <button className="km-button km-outline" disabled={busy} onClick={() => { setMessage(''); reload() }}>Refresh queue</button>
    </header>
    <p className="my-4 text-sm text-slate-600">Match the request reference with the farmer. A reference alone cannot establish identity. Approve only after an independent check.</p>
    {result?.impact && <p className="mb-4 rounded-xl bg-green-50 p-4 text-sm">
      <strong>{result.enforced ? 'Approval required' : 'Review only · Sales remain open'}</strong>
      <span className="mt-1 block">{result.impact.eligible} of {result.impact.total} in-stock listings meet the approval rule.
        {!result.enforced && ' Enabling enforcement would hide ' + (result.impact.total - result.impact.eligible) + '.'}</span>
    </p>}
    {message && <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 wrap-anywhere">{message}</p>}
    {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
    {!error && !result && <p>Loading requests…</p>}
    {result && !result.total && <p className="km-panel">No pending requests.</p>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {result?.data.map(row => <ReviewRow key={row.verification._id} row={row} busy={busy} onDecision={decide} />)}
    </div>
    {result?.pages > 1 && <div className="mt-5 flex items-center justify-center gap-3">
      <button disabled={busy || page <= 1} className="km-button disabled:opacity-40" onClick={() => reload(page - 1)}>Previous</button>
      {page} / {result.pages}
      <button disabled={busy || page >= result.pages} className="km-button disabled:opacity-40" onClick={() => reload(page + 1)}>Next</button>
    </div>}
  </section>
}
