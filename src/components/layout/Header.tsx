import { useState } from 'react'
import { Bell, LogOut, User, ChevronDown, Sun, Moon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { useTheme } from '../../context/ThemeContext'
import { relativeTime } from '../../utils'
import { getProfile } from '../../data/mock'

interface Props { title: string }

export function Header({ title }: Props) {
  const { user, logout } = useAuth()
  const { notifications, markRead } = useTickets()
  const { theme, customColors, darkMode, toggleDark } = useTheme()
  const navigate = useNavigate()
  const [bellOpen, setBellOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)

  if (!user) return null
  const profile = getProfile(user.id) ?? user
  const myNotifs = notifications.filter(n => n.user_id === user.id)
  const unread = myNotifs.filter(n => !n.is_read).length
  const primaryRGB = customColors?.primaryRGB ?? theme.primaryRGB

  function handleNotifClick(id: string, ticketId?: string) {
    markRead(id)
    setBellOpen(false)
    if (ticketId) navigate(`/tickets/${ticketId}`)
    else navigate('/notifications')
  }

  return (
    <header className="h-14 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between px-6 flex-shrink-0 z-10">
      <h1 className="text-base font-semibold text-gray-800 dark:text-gray-100">{title}</h1>

      <div className="flex items-center gap-1">

        {/* Dark / Light toggle */}
        <button
          onClick={toggleDark}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="relative p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
        >
          {darkMode
            ? <Sun size={18} className="text-amber-400" />
            : <Moon size={18} />
          }
        </button>

        {/* Bell */}
        <div className="relative">
          <button
            onClick={() => { setBellOpen(o => !o); setUserOpen(false) }}
            className="relative p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
          >
            <Bell size={18} />
            {unread > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 rounded-full text-white text-[10px] flex items-center justify-center font-bold">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>
          {bellOpen && (
            <div className="absolute right-0 top-10 w-80 bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-700">
                <span className="font-semibold text-sm text-gray-700 dark:text-gray-200">Notifications</span>
                <button
                  onClick={() => navigate('/notifications')}
                  style={{ color: `rgb(${primaryRGB})` }}
                  className="text-xs hover:underline"
                >
                  View all
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {myNotifs.slice(0, 20).length === 0 ? (
                  <div className="p-4 text-sm text-gray-400 text-center">No notifications</div>
                ) : (
                  myNotifs.slice(0, 20).map(n => (
                    <button
                      key={n.id}
                      onClick={() => handleNotifClick(n.id, n.ticket_id)}
                      className={`w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 border-b border-gray-50 dark:border-gray-700/50 transition-colors ${!n.is_read ? 'bg-blue-50/50 dark:bg-blue-900/20' : ''}`}
                    >
                      <p className="text-xs text-gray-800 dark:text-gray-200 leading-snug">{n.message}</p>
                      <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">{relativeTime(n.created_at)}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => { setUserOpen(o => !o); setBellOpen(false) }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <div
              style={{ backgroundColor: `rgb(${primaryRGB})` }}
              className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
            >
              {profile.first_name[0]}{profile.last_name[0]}
            </div>
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300 hidden sm:block">{profile.first_name}</span>
            <ChevronDown size={14} className="text-gray-400 dark:text-gray-500" />
          </button>
          {userOpen && (
            <div className="absolute right-0 top-10 w-48 bg-white dark:bg-gray-900 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 z-50 overflow-hidden">
              <button
                onClick={() => { navigate('/profile'); setUserOpen(false) }}
                className="flex items-center gap-2 w-full px-4 py-3 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <User size={15} /> Profile
              </button>
              <button
                onClick={() => { logout(); navigate('/login') }}
                className="flex items-center gap-2 w-full px-4 py-3 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
              >
                <LogOut size={15} /> Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
