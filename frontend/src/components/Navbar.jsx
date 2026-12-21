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
    <nav aria-label="Main" className="sticky top-0 z-50 border-b border-green-900/10 bg-white">
      <div className="km-container flex flex-wrap items-center justify-between gap-2 py-3 max-sm:px-3">
        <Link to="/" className="flex items-center gap-2 font-bold text-green-800">
          <img src="/favicon.svg" alt="" className="size-8 sm:size-10" />
          <span className="tracking-tight sm:text-xl">Kissan Mitra</span>
        </Link>
        <div className="order-last flex w-full flex-wrap justify-center gap-x-3 text-sm max-[370px]:gap-x-2 max-[370px]:text-xs font-medium sm:gap-x-5 xl:order-none xl:w-auto">
          {links.map(([path, label]) => (
            <NavLink key={path} to={path}
              className="inline-flex min-h-10 items-center border-b-2 border-transparent text-gray-700 hover:text-green-700 aria-[current=page]:border-green-700 aria-[current=page]:text-green-700">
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
              <button onClick={logout} className="km-button km-outline px-3 py-2">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="font-semibold text-green-800">Login</Link>
              <Link to="/register" className="km-button px-3 py-2">Register</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

export default Navbar
