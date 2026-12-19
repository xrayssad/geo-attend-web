import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  BarChart3, CalendarDays, CalendarRange, ClipboardList, FileSpreadsheet, History, LogOut, MapPin, MapPinned,
  MoreHorizontal, PenSquare, ShieldAlert, UserCircle, Users,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { api } from '@/lib/api'
import type { Dashboard } from '@/lib/types'
import { Avatar } from '@/shared/ui/kit'
import { titleCase } from '@/lib/format'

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
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()

  useEffect(() => setMoreOpen(false), [location.pathname])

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

  // Phones: the four most used destinations, everything else behind "More".
  const primary: Item[] = isStaff ? [mine[0], manage[0], manage[2], mine[1]] : mine.slice(0, 4)
  const rest = [...mine, ...manage].filter(i => !primary.includes(i))

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <MapPin size={16} />
          </div>
          <span className="brand-name">GeoAttend</span>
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

      <main className="main">
        <Outlet />
      </main>

      <nav className="bottom-nav">
        {primary.map(i => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => (isActive ? 'active' : '')}>
            <i.icon size={20} strokeWidth={1.75} />
            {i.label.split(' ')[0]}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMoreOpen(o => !o)} aria-expanded={moreOpen}>
          <MoreHorizontal size={20} />
          More
        </button>
      </nav>
      {moreOpen && (
        <div className="more-menu">
          {rest.map(link)}
          <div className="divider" />
          <button type="button" className="nav-link" onClick={logout}>
            <LogOut size={17} strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
