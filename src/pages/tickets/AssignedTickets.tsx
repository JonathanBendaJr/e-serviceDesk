import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { TicketTable } from '../../components/tickets/TicketTable'

export function AssignedTickets() {
  const { user } = useAuth()
  const { tickets } = useTickets()
  const assigned = useMemo(() => tickets.filter(t => t.assigned_to === user?.id), [tickets, user])
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-700">Assigned to Me</h2>
        <span className="badge bg-purple-100 text-purple-700">{assigned.length} tickets</span>
      </div>
      <TicketTable tickets={assigned} showRequester />
    </div>
  )
}
