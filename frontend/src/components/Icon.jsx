const lines = {
  Delivery: 'M2 5h12v12H8m-4 0H2V5m12 4h5l3 5v3h-2m-4 0h-2M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  Mobile: 'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M10 5h4m-3 14h2',
  Notifications: 'M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8M10 21q2 2 4 0M12 2v1',
  Profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  Returns: 'M8 4 3 9l5 5M3 9h12a6 6 0 0 1 0 12h-4',
  Home: 'M3 11 12 3l9 8M5 10v11h5v-7h4v7h5V10',
  Marketplace: 'M3 10h18l-2-7H5zM5 10v11h14V10M9 21v-7h6v7M9 4l-1 6m7-6 1 6',
  'Mandi Prices': 'M4 20V11m6 9V6m6 14V9m5 11V3',
  Cart: 'M2 3h3l3 13h11l3-10H6M9 20h1m8 0h1',
  Orders: 'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11M8 5l9 4',
  Dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Favorites: 'M12 21 3 12C-2 5 7 0 12 7c5-7 14-2 9 5Z',
  About: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 7v.5',
  Search: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14M15 15l6 6',
  Location: 'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  Leaf: 'M4 20Q7 12 16 8M6 16Q1 5 21 3Q21 23 6 16Z',
}
export default function Icon({ name, filled = false }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d={lines[name] || lines.Dashboard} />
  </svg>
}
