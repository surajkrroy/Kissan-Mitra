export function cartKey(user) {
  return user?.role === 'buyer' ? 'km_cart_' + user.id : 'cart'
}

export function readCart(key) {
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]')
    if (!Array.isArray(rows)) return []
    return rows.filter(row => row && typeof row.id === 'string' &&
      Number.isInteger(row.quantity) && row.quantity > 0 && Number(row.price) > 0)
  } catch {
    return []
  }
}

// Transfer selections made before login once, without discarding the buyer's saved cart.
export function claimGuestCart(user) {
  if (user.role !== 'buyer') return
  const guest = readCart('cart')
  if (!guest.length) return
  const key = cartKey(user)
  const rows = new Map(readCart(key).map(row => [row.id, row]))
  for (const row of guest) {
    const previous = rows.get(row.id)
    rows.set(row.id, { ...row, quantity: row.quantity + (previous?.quantity || 0) })
  }
  localStorage.setItem(key, JSON.stringify([...rows.values()]))
  localStorage.removeItem('cart')
}
