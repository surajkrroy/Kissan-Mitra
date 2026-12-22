export const labels = {
  placed: 'Order placed',
  accepted: 'Accepted',
  packed: 'Packed',
  shipped: 'Shipped',
  tracking_updated: 'Delivery tracking updated',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  return_requested: 'Return requested',
  return_approved: 'Return approved',
  return_rejected: 'Return declined',
  returned: 'Return received',
}

export function statusColor(status) {
  if (status === 'cancelled' || status === 'return_rejected') return 'bg-rose-50 text-rose-800'
  if (status.startsWith('return')) return 'bg-amber-50 text-amber-900'
  if (status === 'delivered') return 'bg-emerald-50 text-emerald-800'
  return 'bg-sky-50 text-sky-800'
}
