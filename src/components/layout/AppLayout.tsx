import { useState } from 'react'
import { Outlet, useLocation, Navigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/new-ticket': 'New Ticket',
  '/my-tickets': 'My Tickets',
  '/assigned-tickets': 'Assigned Tickets',
  '/team-tickets': 'Team Tickets',
  '/tickets': 'All Tickets',
  '/notifications': 'Notifications',
  '/knowledge': 'Knowledge Base',
  '/team-members': 'Team Members',
  '/sla-reports': 'SLA & Service Delivery',
  '/scorecards': 'Scorecards',
  '/users': 'User Management',
  '/announcements': 'Announcements',
  '/settings': 'Settings',
  '/profile': 'My Profile',
}

export function AppLayout() {
  const { user } = useAuth()
  const { theme, customColors, darkMode } = useTheme()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)

  if (!user) return <Navigate to="/login" replace />
  if (user.must_change_password) return <Navigate to="/change-password" replace />

  const path = location.pathname
  const title = path.startsWith('/tickets/') ? 'Ticket Details'
    : PAGE_TITLES[path] ?? 'e-Ticketing'

  // Dark → fixed dark surface. Light → theme/custom background (always a very light colour).
  // We also set a CSS variable so child components can reference the page bg if needed.
  const bgColor = darkMode
    ? 'rgb(11 18 32)'
    : `rgb(${customColors?.bgRGB ?? theme.bgRGB})`

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ backgroundColor: bgColor, transition: 'background-color 0.25s ease' }}
    >
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(c => !c)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header title={title} />
        <main
          className="flex-1 overflow-y-auto p-6"
          style={{ backgroundColor: bgColor }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
