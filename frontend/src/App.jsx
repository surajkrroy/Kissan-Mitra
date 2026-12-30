import MarketSetup from './components/MarketSetup'
import { claimGuestCart } from './services/cart'

import { lazy, Suspense, useContext, useEffect, useState } from 'react'
import { AreaContext, authApi, clearSession, SessionContext } from './services/apiClient'
import { BrowserRouter, Routes, Route, Link, Navigate, useLocation } from 'react-router-dom'
import { InboxContext, useInbox } from './services/inbox'
import Notifications from './pages/Notifications'
import Profile from './pages/Profile'
import Navbar from './components/Navbar'
import SampleRequest from './pages/SampleRequest'
import {PartnerPage} from './components/Partner'
import BuyerHub from './pages/BuyerHub'
import Home from './pages/Home'
import Marketplace from './pages/Marketplace'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Orders from './pages/Orders'
import OrderTracking from './pages/OrderTracking'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import About from './pages/About'
import Support from './pages/Support'

const FarmerDashboard = lazy(() => import('./pages/FarmerDashboard'))
const Offers = lazy(() => import('./pages/Offers'))
const ProductDetails = lazy(() => import('./pages/ProductDetails'))
const MandiPrices = lazy(() => import('./pages/MandiPrices'))

function NotFound() {
  return <div className="min-h-screen bg-gray-50"><Navbar /><main className="mx-auto max-w-3xl px-6 py-20 text-center"><h1 className="text-3xl font-bold">Page not found</h1><Link className="mt-5 inline-block text-green-700 underline" to="/">Return home</Link></main></div>
}

const permissions = {
  '/notifications': ['buyer', 'farmer'],
  '/support': ['buyer','farmer'],
  '/partner': ['partner'],
  '/profile': ['buyer', 'farmer', 'admin','partner'],
  '/buyer/analytics': ['buyer'],
  '/buyer/dashboard': ['buyer'],
  '/request-sample': ['buyer'],
  '/samples': ['buyer', 'farmer'],
  '/favorites': ['buyer'],
  '/checkout': ['buyer'],
  '/offers': ['buyer','farmer'],
  '/orders': ['buyer'],
  '/order-tracking': ['buyer'],
  '/admin/dashboard': ['admin'],
  '/farmer/dashboard': ['farmer'],
}

function landing(role) {
  if (role === 'partner') return '/partner'
  if (role === 'farmer') return '/farmer/dashboard'
  if (role === 'admin') return '/admin/dashboard'
  return '/marketplace'
}

function Protected({ path, children }) {
  const { user, failed } = useContext(SessionContext)
  const { search } = useLocation()
  if (failed) {
    return (
      <main className="p-8 text-center">
        <p role="alert">Session verify nahi ho paaya. Connection check karein.</p>
        <button className="mt-4 text-green-800 underline" onClick={() => window.location.reload()}>Retry</button>
        <button className="ml-4 text-green-800 underline" onClick={() => clearSession({ explicit: true })}>Logout</button>
      </main>
    )
  }
  if (!user) return <Navigate replace to="/login" state={{ path, search }} />
  if (!permissions[path].includes(user.role)) return <Navigate replace to={landing(user.role)} />
  return children
}

function GuestOnly({ children }) {
  const { user } = useContext(SessionContext)
  const { state } = useLocation()
  if (!user) return children
  const allowed = Object.hasOwn(permissions, state?.path) && permissions[state.path].includes(user.role)
  const to = allowed ? { pathname: state.path, search: state.search } : landing(user.role)
  return <Navigate replace to={to} />
}

function AccountScope({ user, children }) {
  const inbox = useInbox(['buyer','farmer'].includes(user?.role) ? user.id : null)
  return <InboxContext.Provider value={inbox}>
    {children}
  </InboxContext.Provider>
}

function App() {
  const area = useState(null)
  const [, setArea] = area
  const [contact, setContact] = useState(null)
  const [setup, setSetup] = useState(() => ['/', '/login', '/register', '/marketplace', '/buyer/dashboard'].includes(window.location.pathname)
    && sessionStorage.getItem('km_setup_seen') !== '1')
  function dismiss() {
    sessionStorage.setItem('km_setup_seen', '1')
    setSetup(false)
  }
  useEffect(() => {
    if (!contact?.contact) return
    const timer = setTimeout(() => setContact({ phone: contact.phone }), Math.max(0, contact.expires - Date.now()))
    return () => clearTimeout(timer)
  }, [contact])
  const [session, setSession] = useState(() => ({
    user: null, checking: !!localStorage.getItem('km_token'),
  }))

  function signIn({ token, user, canEditProfile }) {
    if (user.role !== 'buyer') { setContact(null); setArea(null); setSetup(false) }
    claimGuestCart(user)
    localStorage.setItem('km_user', JSON.stringify(user))
    localStorage.setItem('km_token', token)
    setSession({ user, token, canEditProfile })
  }

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('km_token')
    const current = () => active && token === localStorage.getItem('km_token')
    if (token) {
      authApi.me().then(({ user, canEditProfile }) => {
        if (!current()) return
        claimGuestCart(user)
        localStorage.setItem('km_user', JSON.stringify(user))
        setSession({ user, token, canEditProfile })
      }).catch(() => {
        if (current()) setSession({ user: null, failed: true })
      })
    } else {
      localStorage.removeItem('km_user')
    }

    function logout() { setContact(null); setArea(null); setSession({ user: null }) }
    function sync(event) {
      if (event.key !== 'km_token' && event.key !== null) return
      if (!localStorage.getItem('km_token')) window.location.replace('/login')
      else window.location.reload()
    }
    window.addEventListener('km:logout', logout)
    window.addEventListener('storage', sync)
    return () => {
      active = false
      window.removeEventListener('km:logout', logout)
      window.removeEventListener('storage', sync)
    }
  }, [setArea])

  useEffect(() => {
    const token = session.token
    if (!token) return
    // The server verifies identity. The expiry claim only schedules local sign-out.
    const payload = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    const expires = JSON.parse(atob(payload)).exp * 1000
    function expire() {
      if (localStorage.getItem('km_token') === token && Date.now() >= expires) clearSession()
    }
    const timer = setTimeout(expire, Math.max(0, expires - Date.now()) + 100)
    window.addEventListener('focus', expire)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', expire)
    }
  }, [session.token])

  function refreshProfile(user) {
    if (session.token !== localStorage.getItem('km_token') || session.user?.id !== user.id) return
    localStorage.setItem('km_user', JSON.stringify(user))
    setSession(current => current.token === session.token ? { ...current, user } : current)
  }

  if (session.checking) return <p role="status" className="p-8 text-center">Checking session…</p>

  return (
    <SessionContext.Provider value={{ ...session, signIn, refreshProfile, contact, setContact, openSetup: () => setSetup(true) }}>
      <BrowserRouter>
        <AreaContext.Provider value={area}>
        {setup && !session.failed && (!session.user || session.user.role === 'buyer') && <MarketSetup dismiss={dismiss} />}
        <AccountScope key={session.user?.id || 'guest'} user={session.user}>
        <div className={session.user ? 'km-signed' : ''}>
        <Suspense fallback={<p role="status" className="p-8 text-center">Loading page…</p>}>
        <Routes key={session.user?.id || 'guest'}>
          <Route path="/" element={<><Navbar /><Home /></>} />
          <Route path="/marketplace" element={<><Navbar /><Marketplace /></>} />
          <Route path="/product/:id" element={<><Navbar /><ProductDetails /></>} />
          <Route path="/cart" element={<><Navbar /><Cart /></>} />
          <Route path="/mandi-prices" element={<MandiPrices />} />
          <Route path="/about" element={<About />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/partner" element={<Protected path="/partner"><Navbar /><PartnerPage /></Protected>} />
          <Route path="/notifications" element={<Protected path="/notifications"><Navbar /><Notifications /></Protected>} />
          <Route path="/profile" element={<Protected path="/profile"><Navbar /><Profile /></Protected>} />
          <Route path="/offers" element={<Protected path="/offers"><Navbar /><Offers /></Protected>} />
          <Route path="/orders" element={<Protected path="/orders"><Navbar /><Orders /></Protected>} />
          <Route path="/order-tracking" element={<Protected path="/order-tracking"><Navbar /><OrderTracking /></Protected>} />
          <Route path="/checkout" element={<Protected path="/checkout"><Navbar /><Checkout /></Protected>} />
          <Route path="/admin/dashboard" element={<Protected path="/admin/dashboard"><Navbar /><AdminDashboard /></Protected>} />
          <Route path="/farmer/dashboard" element={<Protected path="/farmer/dashboard"><FarmerDashboard /></Protected>} />
          <Route path="*" element={<NotFound />} />
          <Route path="/buyer/analytics" element={<Protected path="/buyer/analytics"><Navigate replace to="/orders" /></Protected>} />
          <Route path="/buyer/dashboard" element={<Protected path="/buyer/dashboard"><Navigate replace to="/marketplace" /></Protected>} />
          <Route path="/request-sample" element={<Protected path="/request-sample"><Navbar /><SampleRequest /></Protected>} />
          <Route path="/samples" element={<Protected path="/samples"><Navbar /><Orders samples /></Protected>} />
          <Route path="/support" element={<Protected path="/support"><Navbar /><Support /></Protected>} />
          <Route path="/favorites" element={<Protected path="/favorites"><Navbar /><BuyerHub /></Protected>} />
        </Routes>
        </Suspense>
        </div>
        </AccountScope>
        </AreaContext.Provider>
      </BrowserRouter>
    </SessionContext.Provider>
  )
}

export default App
