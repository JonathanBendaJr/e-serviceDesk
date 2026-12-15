import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { TicketTable } from '../../components/tickets/TicketTable'

export function MyTickets() {
  const { user } = useAuth()
  const { tickets } = useTickets()
  const my = useMemo(() => tickets.filter(t => t.created_by === user?.id), [tickets, user])
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-700">My Tickets</h2>
        <span className="badge bg-blue-100 text-blue-700">{my.length} total</span>
      </div>
      <TicketTable tickets={my} showAssignee />
    </div>
  )
}
