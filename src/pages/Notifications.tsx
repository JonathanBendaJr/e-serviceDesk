import { Bell, BellOff, Check, CheckCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTickets } from '../context/TicketContext'
import { useToast } from '../components/ui/Toast'
import { relativeTime } from '../utils'

export function Notifications() {
  const { user } = useAuth()
  const { notifications, markRead, markAllRead } = useTickets()
  const { toast } = useToast()

  const mine = notifications
    .filter(n => n.user_id === user?.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  const unreadCount = mine.filter(n => !n.is_read).length

  function handleMarkAll() {
    markAllRead()
    toast('success', 'All notifications marked as read.')
  }

  const typeIcon: Record<string, string> = {
    new_ticket: '🎫',
    status_changed: '🔄',
    new_comment: '💬',
    assigned: '👤',
    sla_breach: '🚨',
    announcement: '📢',
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-700">Notifications</h2>
          {unreadCount > 0 && <p className="text-xs text-gray-400">{unreadCount} unread</p>}
        </div>
        {unreadCount > 0 && (
          <button onClick={handleMarkAll} className="btn-secondary flex items-center gap-2 text-xs">
            <CheckCheck size={14} /> Mark all read
          </button>
        )}
      </div>

      {mine.length === 0 ? (
        <div className="card p-10 text-center text-gray-400">
          <BellOff size={36} className="mx-auto mb-3 text-gray-300" />
          No notifications yet.
        </div>
      ) : (
        <div className="card divide-y divide-gray-100">
          {mine.map(n => (
            <div key={n.id} className={`flex items-start gap-4 px-5 py-4 ${!n.is_read ? 'bg-blue-50/40' : ''}`}>
              <div className="text-xl mt-0.5">{typeIcon[n.type] ?? '🔔'}</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-800 leading-snug">{n.message}</p>
                <p className="text-xs text-gray-400 mt-1">{relativeTime(n.created_at)}</p>
              </div>
              {!n.is_read && (
                <button onClick={() => markRead(n.id)} className="btn-ghost p-1.5 shrink-0 text-blue-500" title="Mark as read">
                  <Check size={14} />
                </button>
              )}
              {n.is_read && <Bell size={14} className="text-gray-200 shrink-0 mt-1" />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
