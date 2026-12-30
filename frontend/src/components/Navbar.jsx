import { sections, adminPath, currentSection } from '../services/adminSections'
import { InboxContext } from '../services/inbox'
import { useContext, useState, useRef } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { clearSession, SessionContext } from '../services/apiClient'
import Icon from './Icon'

export default function Navbar() {
  const { unread } = useContext(InboxContext)
  const { user } = useContext(SessionContext)
  const { pathname, search } = useLocation()
  const [expanded,setExpanded] = useState(false)
  const toggle = useRef(null)
  const navigate = useNavigate()
  const partner=user?.role==='partner'
  const farm = '/farmer/dashboard'
  const links = [['/', 'Home'], ['/marketplace', 'Marketplace'], ['/mandi-prices', 'Mandi Prices']]
  if (!user || user.role === 'buyer') links.push(['/cart', 'Cart'])
  if (user?.role === 'buyer') links.push(['/orders', 'Order history', 'Orders'], ['/favorites', 'Favorites'])
  const admin = user?.role === 'admin'
  if(partner) links.unshift(['/partner','Delivery jobs','Orders'])
  if (admin) links.splice(0, links.length, ...sections.map(([key,label,icon])=>[adminPath(key),label,icon]))
  if (user?.role === 'farmer') links.unshift([farm,'Dashboard'])
  if (user?.role === 'farmer') links.splice(1, 0,
    [farm + '?view=listings', 'My listings', 'Leaf'],
    [farm + '?view=add', 'Add crop', 'Leaf'],
    [farm + '?view=orders', 'Orders'])
  if (user && ['farmer', 'buyer'].includes(user.role)) links.push(['/offers','Offers & chat','Mandi Prices'],['/samples', 'Samples', 'Leaf'])
  if (user && !partner && user.role !== 'admin') links.push(['/support','Help & complaints','About'])
  if (!admin) links.push(['/about', 'About'])
  const primary = partner?['/partner','/marketplace']:user?.role === 'farmer' ? [farm,farm+'?view=listings',farm+'?view=orders'] : ['/marketplace','/cart','/orders']
  const compact = user && user.role !== 'admin'
  const secondary = path => admin ? 'whitespace-normal leading-5 [&_svg]:shrink-0' : compact && !primary.includes(path) ? 'km-secondary' : ''
  return <header onKeyDown={e=>{if(e.key==='Escape' && expanded){setExpanded(false);toggle.current?.focus()}}} className="sticky top-0 z-50 border-b border-green-900/10 bg-white">
    <div className="km-container flex flex-wrap items-center justify-between gap-2 py-3 max-sm:px-3">
      <Link to="/" className="flex items-center gap-2 font-bold text-green-800">
        <img src="/favicon.svg" alt="" className="size-8 sm:size-11" />
        <span className="tracking-tight sm:text-xl">Kissan Mitra<small className="hidden text-[11px] font-medium tracking-normal sm:block">Farmers directly to buyers</small></span>
      </Link>
      {user && user.role !== 'admin' && pathname !== '/marketplace' && pathname !== '/' && <form onSubmit={e => {
        e.preventDefault()
        navigate('/marketplace?' + new URLSearchParams(new FormData(e.currentTarget)))
      }} className="hidden items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm md:flex md:w-1/3 xl:w-2/5">
        <Icon name="Search" /><input name="q" maxLength={100} type="search" className="w-full" aria-label="Search marketplace" placeholder="Search crops or locations" />
      </form>}
      {admin && <select aria-label="Admin section" className="order-last w-full rounded-xl border border-green-900/20 bg-green-50 px-3 py-3 text-sm font-semibold text-green-950 lg:hidden"
        value={pathname==='/admin/dashboard'?currentSection(search)[0]:''} onChange={e=>navigate(adminPath(e.target.value))}>
        {pathname!=='/admin/dashboard' && <option disabled value="">Admin panel</option>}
        {sections.map(([key,label])=><option value={key} key={key}>{label}</option>)}
      </select>}
      <nav aria-label="Main"  id="km-navigation" onClick={e=>{if(e.target.closest('a'))setExpanded(false)}}
        className={(admin?'hidden lg:flex ':'')+'km-links ' + (user ? 'km-side' : 'km-public') + (compact?' km-compact':'') + (expanded?' km-open':'')}>
        {compact && <button ref={toggle} className="km-more" aria-expanded={expanded} aria-controls="km-navigation"
          onClick={()=>setExpanded(!expanded)}>{expanded?'Close':'More'} <span aria-hidden="true">{expanded?'−':'+'}</span></button>}
        {links.map(([path, label, icon]) => admin || path.startsWith(farm) ?
          <Link key={path} className={secondary(path)} to={path} aria-current={(admin ? pathname==='/admin/dashboard' && adminPath(currentSection(search)[0])===path : pathname+search===path) ? 'page' : undefined}>
            <Icon name={icon || label} />{label}
          </Link> : <NavLink key={path} className={secondary(path)} to={path}>
          {(user || label === 'Cart') && <Icon name={icon || label} />}{label}
        </NavLink>)}
      </nav>
      <div className="flex items-center gap-1 text-sm sm:gap-3">
        {user ? <>
          {!partner && user.role !== 'admin' && <Link to="/notifications" aria-label={'Notifications, ' + unread + ' unread'}
            className="relative grid size-9 place-items-center rounded-full text-green-800 hover:bg-green-50">
            <Icon name="Notifications" />
            {unread > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">{unread}</span>}
          </Link>}
          <Link to="/profile" aria-label="My profile" className="flex items-center gap-2 rounded-full hover:bg-green-50">
          <span className="grid size-9 place-items-center rounded-full bg-green-100 font-bold text-green-900">{user.name?.[0]?.toUpperCase()}</span>
          <div className="hidden max-w-24 sm:block xl:max-w-32"><p className="truncate font-semibold">{user.name}</p><p className="text-xs capitalize text-green-800">{user.role}</p></div>
          </Link>
          <button onClick={() => clearSession({ explicit: true })} className="km-button km-outline px-2 py-2 sm:px-3">Logout</button>
        </> : <>
          <Link to="/login" className="font-semibold text-green-800 sm:rounded-xl sm:border sm:px-5 sm:py-3">Login</Link>
          <Link to="/register" className="km-button px-3 py-2 sm:px-5">Register</Link>
        </>}
      </div>
    </div>
  </header>
}
