import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Ticket, ClipboardList, Users, Settings,
  Bell, BookOpen, Megaphone, BarChart3, ChevronLeft, ChevronRight,
  UserCheck, UsersRound, Trophy, Building2, Monitor,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useOrg } from '../../context/OrgContext'
import { useTheme } from '../../context/ThemeContext'
import { clsx } from '../../utils'
import { getProfile, fullName } from '../../data/mock'

interface Props { collapsed: boolean; onToggle: () => void }

function NavItem({ to, icon, label, collapsed }: { to: string; icon: React.ReactNode; label: string; collapsed: boolean }) {
  return (
    <NavLink
      to={to}
      title={collapsed ? label : undefined}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group relative',
          isActive
            ? 'bg-white/20 text-white'
            : 'text-white/70 hover:bg-white/10 hover:text-white'
        )
      }
    >
      <span className="flex-shrink-0">{icon}</span>
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  )
}

export function Sidebar({ collapsed, onToggle }: Props) {
  const { user } = useAuth()
  const { orgProfile } = useOrg()
  const { theme, customColors } = useTheme()
  if (!user) return null
  const profile = getProfile(user.id) ?? user
  const isAdmin = user.role === 'admin'
  const isLead = user.is_team_lead
  const isTech = user.role === 'technician'

  // Drive background directly from ThemeContext so preset & custom color changes are instant
  const primaryRGB = customColors?.primaryRGB ?? theme.primaryRGB

  return (
    <aside
      style={{ backgroundColor: `rgb(${primaryRGB})`, transition: 'background-color 0.25s ease, width 0.2s ease' }}
      className={clsx(
        'flex flex-col h-screen flex-shrink-0',
        collapsed ? 'w-16' : 'w-64'
      )}>
      {/* Logo */}
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
        {!collapsed && (
          <div className="flex items-center gap-2">
            {orgProfile.logoUrl
              ? <img src={orgProfile.logoUrl} alt="logo" className="w-8 h-8 rounded-lg object-contain bg-white p-0.5" />
              : <div style={{ backgroundColor: `rgb(${customColors?.accentRGB ?? theme.accentRGB})`, color: `rgb(${primaryRGB})` }} className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[11px] leading-none px-1 text-center">{orgProfile.acronym}</div>
            }
            <div>
              <div className="text-white text-xs font-bold leading-tight">e-Ticketing</div>
              <div className="text-white/50 text-[10px] leading-tight">MISD Support</div>
            </div>
          </div>
        )}
        <button onClick={onToggle} className="p-1.5 rounded-lg text-white/50 hover:bg-white/10 hover:text-white transition-colors ml-auto">
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* User identity */}
      {!collapsed && (
        <div className="px-4 py-3 border-b border-white/10">
          <div className="text-white font-semibold text-sm truncate">{fullName(profile)}</div>
          <div className="text-white/60 text-xs capitalize">{isLead ? 'Team Lead' : user.role}</div>
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        <NavItem to="/" icon={<LayoutDashboard size={18} />} label="Dashboard" collapsed={collapsed} />
        {(isAdmin || isTech) && <NavItem to="/assigned-tickets" icon={<UserCheck size={18} />} label="Assigned Tickets" collapsed={collapsed} />}
        {isLead && <NavItem to="/team-tickets" icon={<UsersRound size={18} />} label="Team Tickets" collapsed={collapsed} />}
        <NavItem to="/my-tickets" icon={<ClipboardList size={18} />} label="My Tickets" collapsed={collapsed} />
        {isAdmin && <NavItem to="/tickets" icon={<Ticket size={18} />} label="All Tickets" collapsed={collapsed} />}
        <NavItem to="/new-ticket" icon={<Ticket size={18} />} label="New Ticket" collapsed={collapsed} />

        <div className="border-t border-white/10 my-2" />

        <NavItem to="/notifications" icon={<Bell size={18} />} label="Notifications" collapsed={collapsed} />
        <NavItem to="/knowledge" icon={<BookOpen size={18} />} label="Knowledge Base" collapsed={collapsed} />
        {(isAdmin || isTech) && <NavItem to="/team-members" icon={<Users size={18} />} label="Team Members" collapsed={collapsed} />}

        {(isAdmin || isLead) && (
          <>
            <div className="border-t border-white/10 my-2" />
            <NavItem to="/sla-reports"       icon={<BarChart3 size={18} />} label="SLA Reports"    collapsed={collapsed} />
            <NavItem to="/dashboard-reports" icon={<BarChart3 size={18} />} label="Mgmt Dashboard" collapsed={collapsed} />
            <NavItem to="/scorecards"  icon={<Trophy size={18} />}    label="Scorecards"    collapsed={collapsed} />
            <NavItem to="/display"     icon={<Monitor size={18} />}   label="Display Mode"  collapsed={collapsed} />
          </>
        )}

        {isAdmin && (
          <>
            <div className="border-t border-white/10 my-2" />
            <NavItem to="/users" icon={<Users size={18} />} label="Users" collapsed={collapsed} />
            <NavItem to="/announcements" icon={<Megaphone size={18} />} label="Announcements" collapsed={collapsed} />
            <NavItem to="/settings" icon={<Settings size={18} />} label="Settings" collapsed={collapsed} />
          </>
        )}
      </nav>

      {/* Profile link */}
      <div className="px-2 pb-4 border-t border-white/10 pt-3">
        <NavItem to="/profile" icon={<Building2 size={18} />} label="Profile" collapsed={collapsed} />
      </div>
    </aside>
  )
}
