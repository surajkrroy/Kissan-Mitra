import { useContext } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { clearSession, SessionContext } from '../services/apiClient'

const publicLinks = [
  ['/', 'Home'],
  ['/marketplace', 'Marketplace'],
  ['/mandi-prices', 'Mandi Prices'],
  ['/about', 'About'],
]

function Navbar() {
  const { user } = useContext(SessionContext)
  const links = [...publicLinks]
  if (!user || user.role === 'buyer') links.push(['/cart', 'Cart'])
  if (user?.role === 'buyer') links.push(['/orders', 'My Orders'])
  if (user?.role === 'farmer') links.push(['/farmer/dashboard', 'Dashboard'])
  if (user?.role === 'admin') links.push(['/admin/dashboard', 'Admin'], ['/orders', 'All Orders'])

  function logout() {
    // Explicit logout must not preserve the previous account's return URL.
    clearSession({ explicit: true })
  }

  return (
    <nav aria-label="Main" className="sticky top-0 z-50 border-b border-gray-200 bg-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
        <Link to="/" className="flex items-center gap-2 font-bold text-green-800">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-green-700 text-white">K</span>
          <span className="sm:text-xl">Kissan Mitra</span>
        </Link>
        <div className="order-last flex w-full flex-wrap gap-x-4 gap-y-2 text-sm font-medium lg:order-none lg:w-auto">
          {links.map(([path, label]) => (
            <NavLink key={path} to={path}
              className="text-gray-700 hover:text-green-700 aria-[current=page]:font-bold aria-[current=page]:text-green-700">
              {label}
            </NavLink>
          ))}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {user ? (
            <>
              <div className="hidden max-w-32 sm:block">
                <p className="truncate font-semibold">{user.name}</p>
                <p className="text-xs capitalize text-green-800">{user.role}</p>
              </div>
              <button onClick={logout} className="rounded-lg border border-green-700 px-3 py-2 font-semibold text-green-800 hover:bg-green-50">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="font-semibold text-green-800">Login</Link>
              <Link to="/register" className="rounded-lg bg-green-700 px-3 py-2 font-semibold text-white">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

export default Navbar
