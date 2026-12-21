import { useEffect, useState } from 'react'
import { apiRequest } from '../services/apiClient'

function Stars({ rating }) {
  return <span className="inline-flex items-center gap-2">
    <span aria-hidden="true" className="tracking-widest text-amber-600">{'★'.repeat(rating)}<span className="text-slate-300">{'★'.repeat(5 - rating)}</span></span>
    <span className="sr-only">{rating} out of 5 stars</span>
  </span>
}

export function CustomerReviews({ id }) {
  const [page, setPage] = useState(1)
  const [result, setResult] = useState(null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)

  function load(next) {
    setPage(next)
    setFailed(false)
    setResult(null)
    setRevision(n => n + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    apiRequest('/products/' + encodeURIComponent(id) + '/reviews?page=' + page, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return
        if (page > 1 && !data.data.length) setPage(Math.max(1, data.pages))
        else setResult(data)
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [id, page, revision])

  return <section id="reviews" className="km-panel mt-6 grid items-start gap-5 md:grid-cols-[15rem_1fr]">
    <div>
      <h2 className="text-xl font-bold">Customer reviews</h2>
      {result?.total > 0 && <>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-4xl font-bold tabular-nums">{result.average.toFixed(1)}</span>
          <span className="text-2xl text-amber-600" aria-hidden="true">★</span>
          <span className="text-sm text-slate-600">out of 5</span>
        </div>
        <p className="mt-2 text-sm text-slate-600">{result.total} {result.total === 1 ? 'rating' : 'ratings'} from delivered orders</p>
      </>}
    </div>
    <div className="min-w-0">
      {failed ? <p role="alert">Reviews unavailable. <button className="underline" onClick={() => load(page)}>Retry</button></p> :
        !result ? <p role="status">Loading reviews…</p> : result.total === 0 ?
          <p className="rounded-xl bg-green-50 p-4 text-sm">No reviews yet. Buyers can rate this crop from My Orders after delivery.</p> :
          <div className="divide-y divide-green-950/10">
            {result.data.map((entry, i) => <article key={entry.createdAt + i} className="py-4 first:pt-0">
              <header className="flex flex-wrap items-center gap-3">
                <Stars rating={entry.rating} />
                <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800">✓ Delivered order</span>
                <time className="text-xs text-slate-600 sm:ml-auto" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</time>
              </header>
              {entry.comment && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 wrap-anywhere">{entry.comment}</p>}
            </article>)}
          </div>}
      {result?.pages > 1 && <div className="flex flex-wrap items-center gap-4 text-sm">
        <button className="font-semibold underline disabled:opacity-40" disabled={page === 1} onClick={() => load(page - 1)}>Previous</button>
        {page} / {result.pages}
        <button className="font-semibold underline disabled:opacity-40" disabled={page === result.pages} onClick={() => load(page + 1)}>Next</button>
      </div>}
    </div>
  </section>
}

export function OrderReviewItem({ orderId, item, admin = false, onChange }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = item.review

  async function save(event) {
    event.preventDefault()
    if (busy || (current && !window.confirm(admin ? 'Hide this review from the product page?' : 'Remove your rating and comment?'))) return
    setBusy(true)
    setError('')
    try {
      const path = '/orders/' + orderId + '/reviews/' + item.product
      const response = await apiRequest(current ? path + '/' + current.version : path,
        current ? { method: 'DELETE' } : { method: 'POST', body: JSON.stringify({ rating, comment }) })
      onChange(admin ? { ...current, hidden: true } : response.review)
      setRating(0)
      setComment('')
    } catch (err) {
      setError(err.message || 'Could not save. Refresh the order and try again.')
    } finally { setBusy(false) }
  }

  return <form className="mt-4 rounded-xl border border-green-900/10 bg-green-50/60 p-4 text-sm wrap-anywhere" onSubmit={save}>
    <h4 className="font-bold">{item.name}</h4>
    {current ? <>
      <div className="my-2 flex flex-wrap items-center gap-3"><Stars rating={current.rating} />
        <span role="status" className="text-xs font-semibold">{current.hidden ? 'Hidden by admin' : 'Published'}</span>
      </div>
      {current.comment && <p className="whitespace-pre-wrap">{current.comment}</p>}
      {!current.hidden && <button disabled={busy} className="mt-3 font-semibold text-rose-800 underline">{admin ? 'Hide review' : 'Remove review'}</button>}
    </> : <>
      <fieldset className="mt-2 flex flex-wrap gap-1" disabled={busy}>
        <legend className="sr-only">Rating for {item.name}</legend>
        {[1, 2, 3, 4, 5].map(value => <label key={value} className="cursor-pointer">
          <input className="peer sr-only" type="radio" name="rating" required value={value}
            aria-label={value === 1 ? '1 star' : value + ' stars'} checked={rating === value} onChange={() => setRating(value)} />
          <span aria-hidden="true" className={'grid size-10 place-items-center rounded-lg bg-white text-2xl peer-focus-visible:ring-2 peer-focus-visible:ring-green-800 ' +
            (value <= rating ? 'text-amber-600' : 'text-slate-400')}>★</span>
        </label>)}
      </fieldset>
      <label className="mt-3 block font-medium">Comment (optional)
        <textarea rows={2} maxLength={500} value={comment} disabled={busy} placeholder="How was the quality and freshness?"
          className="mt-2 block w-full rounded-xl border border-green-900/15 bg-white p-3 font-normal" onChange={e => setComment(e.target.value)} />
      </label>
      <p className="mt-2 text-xs text-slate-600">Your review will be public. Leave out personal details. {comment.length}/500</p>
      <button className="km-button mt-3 disabled:opacity-50" disabled={busy || !rating}>{busy ? 'Saving…' : 'Post review'}</button>
    </>}
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
  </form>
}
