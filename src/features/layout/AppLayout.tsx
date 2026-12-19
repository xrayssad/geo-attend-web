import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BarChart3, CalendarDays, CalendarRange, ClipboardList, FileSpreadsheet, History, LogOut, MapPin, MapPinned,
  Menu, PenSquare, ShieldAlert, UserCircle, Users, X,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import type { Dashboard } from '@/lib/types'
import { Avatar } from '@/shared/ui/kit'
import { titleCase } from '@/lib/format'
import { labelTables } from '@/lib/tableLabels'

interface Item {
  to: string
  label: string
  icon: typeof MapPin
  count?: number
  end?: boolean
}

export function AppLayout() {
  const { user, logout, isStaff, isAdmin } = useAuth()
  const [counts, setCounts] = useState({ leaves: 0, accounts: 0 })
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => (mainRef.current ? labelTables(mainRef.current) : undefined), [])

  useEffect(() => setNavOpen(false), [location.pathname])

  // Phones: while the drawer is open, Escape closes it and the page behind does not scroll.
  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.classList.add('nav-locked')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('nav-locked')
    }
  }, [navOpen])

  // Badge counts for things waiting on a manager.
  useEffect(() => {
    if (!isStaff) return
    let alive = true
    const load = () =>
      api
        .get<Dashboard>('/admin/dashboard')
        .then(d => alive && setCounts({ leaves: d.pendingLeaves, accounts: d.pendingAccounts }))
        .catch(() => {})
    load()
    const t = setInterval(load, 60000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [isStaff, location.pathname])

  if (!user) return null

  const mine: Item[] = [
    { to: '/app', label: 'Check in', icon: MapPin, end: true },
    { to: '/app/history', label: 'My attendance', icon: History },
    { to: '/app/leave', label: 'Leave', icon: CalendarDays },
    { to: '/app/tasks', label: 'Work log', icon: PenSquare },
    { to: '/app/profile', label: 'Profile', icon: UserCircle },
  ]
  const manage: Item[] = isStaff
    ? [
        { to: '/app/dashboard', label: 'Live dashboard', icon: BarChart3 },
        { to: '/app/reports', label: 'Reports', icon: FileSpreadsheet },
        { to: '/app/approvals', label: 'Leave approvals', icon: ClipboardList, count: counts.leaves },
        { to: '/app/people', label: 'People', icon: Users, count: isAdmin ? counts.accounts : 0 },
        { to: '/app/offices', label: 'Offices', icon: MapPinned },
        { to: '/app/holidays', label: 'Holidays', icon: CalendarRange },
        { to: '/app/security', label: 'Security log', icon: ShieldAlert },
      ]
    : []

  const link = (i: Item) => (
    <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
      <i.icon size={17} strokeWidth={1.75} />
      {i.label}
      {!!i.count && <span className="nav-count">{i.count}</span>}
    </NavLink>
  )

  const waiting = [...mine, ...manage].reduce((n, i) => n + (i.count ?? 0), 0)

  return (
    <div className="shell">
      <aside id="app-nav" className={`sidebar ${navOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark">
            <MapPin size={16} />
          </div>
          <span className="brand-name">GeoAttend</span>
          <button type="button" className="icon-btn nav-close" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>
        <nav className="nav">
          {isStaff && <div className="nav-section">Me</div>}
          {mine.map(link)}
          {isStaff && <div className="nav-section">Manage</div>}
          {manage.map(link)}
        </nav>
        <div className="sidebar-foot">
          <div className="me">
            <Avatar name={user.fullName} />
            <div style={{ minWidth: 0 }}>
              <div className="me-name">{user.fullName}</div>
              <div className="me-role">{titleCase(user.role)}</div>
            </div>
          </div>
          <button type="button" className="nav-link" onClick={logout}>
            <LogOut size={17} strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      </aside>

      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} />}

      <header className="topbar">
        <button
          type="button"
          className="icon-btn nav-toggle"
          onClick={() => setNavOpen(true)}
          aria-label="Open menu"
          aria-controls="app-nav"
          aria-expanded={navOpen}
        >
          <Menu size={22} />
          {waiting > 0 && <span className="nav-dot" />}
        </button>
        <div className="brand-mark">
          <MapPin size={15} />
        </div>
        <span className="brand-name">GeoAttend</span>
        <span className="spacer" />
        <div className="topbar-me">
          <div className="me-name">{user.fullName}</div>
          <div className="me-role">{titleCase(user.role)}</div>
        </div>
        <Avatar name={user.fullName} />
      </header>

      <main className="main" ref={mainRef}>
        <Outlet />
      </main>
    </div>
  )
}
