import { createContext } from 'react'

export const SessionContext = createContext({ user: null })

export function clearSession({ explicit = false } = {}) {
  localStorage.removeItem('km_token')
  localStorage.removeItem('km_user')
  if (explicit) window.location.replace('/login')
  else window.dispatchEvent(new Event('km:logout'))
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1')
export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('km_token')
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && token && token === localStorage.getItem('km_token')
      && path !== '/auth/login' && path !== '/auth/register') {
      clearSession()
    }
    const error = new Error(payload.message || `Request failed (${response.status})`)
    error.status = response.status
    throw error
  }
  return payload
}
export const authApi = {
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => apiRequest('/auth/me'),
}

export const productApi = {
  list: (params = {}) =>
    apiRequest(`/products?${new URLSearchParams(params)}`),

  mine: (params = {}) =>
    apiRequest(`/products/mine?${new URLSearchParams(params)}`),

  get: (id) =>
    apiRequest(`/products/${encodeURIComponent(id)}`),

  create: (data) =>
    apiRequest('/products', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    apiRequest(`/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  remove: (id) =>
    apiRequest(`/products/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
}




export const orderApi = {
  create: (data) =>
    apiRequest('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  mine: () => apiRequest('/orders/mine'),

  updateStatus: (id, status) =>
    apiRequest(`/orders/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
}
