import { createContext, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { apiRequest } from './apiClient'

export const InboxContext = createContext(null)

function readKeys(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved)) return saved.filter(id => typeof id === 'string').slice(-100)
  } catch { /* Storage may be disabled. */ }
  return []
}

// Mounted once per authenticated account, even when the page changes.
export function useInbox(userId) {
  const storage = 'km_read_events_' + userId
  const [read, setRead] = useState(() => userId ? readKeys(storage) : [])
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [temporary, setTemporary] = useState(false)
  const inboxOpen = useLocation().pathname === '/notifications'

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    let busy = false
    async function load() {
      if (busy || document.hidden) return
      busy = true
      try {
        const response = await apiRequest('/orders/notifications', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        })
        if (controller.signal.aborted) return
        setEvents(response.data.map(item => ({ ...item, key: item.orderId + '-' + item.position })))
        setError('')
      } catch {
        if (!controller.signal.aborted) setError('Could not refresh notifications.')
      } finally {
        busy = false
      }
    }
    function sync(event) {
      if (event.key === storage || event.key === null) setRead(readKeys(storage))
    }
    load()
    const timer = setInterval(load, 60000)
    document.addEventListener('visibilitychange', load)
    window.addEventListener('storage', sync)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('storage', sync)
    }
  }, [userId, storage, revision, inboxOpen])

  function mark(keys) {
    const next = [...new Set([...read, ...readKeys(storage), ...keys])].slice(-100)
    setRead(next)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
    } catch { setTemporary(true) }
  }

  const unread = events?.filter(item => !read.includes(item.key)).length || 0
  return { events, read, unread, mark, temporary, error, refresh: () => setRevision(n => n + 1) }
}
