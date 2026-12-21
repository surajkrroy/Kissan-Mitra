import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { SessionContext } from '../services/apiClient'
import { InboxContext } from '../services/inbox'
import { labels, statusColor } from '../services/orderLabels'

const filters = ['All', 'Unread', 'Orders', 'Returns']
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export default function Notifications() {
  const { user } = useContext(SessionContext)
  const { events, read, unread, mark, temporary, error, refresh } = useContext(InboxContext)
  const [filter, setFilter] = useState('All')
  const matches = (events || []).filter(event => {
    if (filter === 'Unread') return !read.includes(event.key)
    if (filter === 'All') return true
    return event.status.startsWith('return') === (filter === 'Returns')
  })

  return <main className="min-h-screen bg-[#f4f8f5] py-7 text-green-950">
    <div className="km-container">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Notifications</h1>
          <p className="mt-2 text-sm text-slate-600">Latest 50 order updates · Read status is saved in this browser.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={refresh} className="km-button km-outline">Refresh</button>
          <button disabled={!unread} onClick={() => mark(events.map(e => e.key))} className="km-button disabled:opacity-50">Mark all as read</button>
        </div>
      </header>
      {error && <p className="mb-4 text-red-700" role="alert">{error}</p>}
      {temporary && <p role="alert">Read status could not be saved on this device.</p>}
      <section className="km-panel">
        <div className="flex flex-wrap gap-2 pb-5">
          {filters.map(tab => <button key={tab} aria-pressed={filter === tab} onClick={() => setFilter(tab)}
            className="rounded-full bg-slate-50 px-4 py-2 text-sm font-semibold hover:bg-green-100 aria-pressed:bg-green-800 aria-pressed:text-white">
            {tab}{tab === 'Unread' && events ? ' (' + unread + ')' : ''}
          </button>)}
        </div>
        {!events && !error && <p role="status">Loading updates…</p>}
        {events && !matches.length && <p className="py-10 text-center text-slate-600">{filter === 'Unread' ? 'You’re all caught up.' : 'No updates here yet.'}</p>}
        <ul className="divide-y divide-slate-100">
          {matches.map(event => {
            const isNew = !read.includes(event.key)
            const to = user.role === 'farmer' ? '/farmer/dashboard?view=orders&order=' + event.orderId : '/order-tracking?id=' + event.orderId
            return <li key={event.key} className={'flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 sm:p-4 ' + (isNew ? 'bg-green-50/70' : '')}>
              <Link to={to} onClick={() => mark([event.key])} className="flex min-w-0 flex-1 basis-64 items-center gap-4 hover:text-green-700">
                <span className={'grid size-11 shrink-0 place-items-center rounded-full ' + statusColor(event.status)}>
                  <Icon name={event.status.startsWith('return') ? 'Returns' : 'Orders'} />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{labels[event.status] || event.status}</strong>
                    {isNew && <span className="rounded-full bg-green-800 px-2 py-0.5 text-xs text-white">New</span>}
                  </div>
                  <p className="my-1 truncate text-sm">#{event.orderId.slice(-6).toUpperCase()} · {event.sample && 'Sample · '}{event.test && 'Test payment · '}{event.crops.join(', ')}</p>
                  <time className="text-xs text-slate-600" dateTime={event.at}>{date.format(new Date(event.at))}</time>
                </div>
              </Link>
              {isNew && <button className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-green-700 hover:underline" onClick={() => mark([event.key])}>Mark as read</button>}
            </li>
          })}
        </ul>
      </section>
    </div>
  </main>
}
