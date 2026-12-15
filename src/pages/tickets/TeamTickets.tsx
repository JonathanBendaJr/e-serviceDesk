import { useMemo } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { TicketTable } from '../../components/tickets/TicketTable'

export function TeamTickets() {
  const { user } = useAuth()
  const { tickets } = useTickets()
  const teamTickets = useMemo(() => {
    const ledTeams = user?.led_team_ids ?? []
    return tickets.filter(t => t.team_id && ledTeams.includes(t.team_id))
  }, [tickets, user])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-700">Team Tickets</h2>
        <span className="badge bg-indigo-100 text-indigo-700">{teamTickets.length} tickets</span>
      </div>
      <TicketTable tickets={teamTickets} showRequester showAssignee />
    </div>
  )
}
