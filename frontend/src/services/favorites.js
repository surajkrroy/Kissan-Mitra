const key = id => 'km_favorites_' + id
export function savedIds(id) {
  try {
    const values = JSON.parse(localStorage.getItem(key(id)) || '[]')
    return Array.isArray(values) ? values.filter(value => /^[0-9a-f]{24}$/i.test(value)) : []
  } catch { return [] }
}

export function toggleSaved(id, productId) {
  const current = savedIds(id)
  const next = current.includes(productId) ? current.filter(item => item !== productId) : [productId, ...current]
  localStorage.setItem(key(id), JSON.stringify(next))
  window.dispatchEvent(new Event('km-favorites'))
  return next.includes(productId)
}
