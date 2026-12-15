import { useState } from 'react'
import { UserCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { TicketTable } from '../../components/tickets/TicketTable'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { profiles, getProfile } from '../../data/mock'
import type { Ticket, TicketPriority } from '../../types'

const PRIORITIES: TicketPriority[] = ['Low', 'Medium', 'High', 'Critical']

export function AllTickets() {
  const { user } = useAuth()
  const { tickets, updateTicket, addNotification } = useTickets()
  const { toast } = useToast()
  const [assigning, setAssigning] = useState<Ticket | null>(null)
  const [assignee, setAssignee] = useState('')
  const [priority, setPriority] = useState<TicketPriority>('Medium')

  const isAdmin = user?.role === 'admin'

  // Candidates for assignment
  const candidates = assigning
    ? (isAdmin && assigning.title === 'Other IT Issue'
        ? profiles.filter(p => p.role === 'technician')
        : profiles.filter(p => p.role === 'technician' && p.team_ids?.includes(assigning.team_id ?? '')))
    : []

  function openAssign(t: Ticket) {
    setAssigning(t)
    setAssignee(t.assigned_to ?? '')
    setPriority(t.priority)
  }

  function handleAssign() {
    if (!assigning || !assignee) return
    updateTicket(assigning.id, { status: 'Assigned', assigned_to: assignee, priority })
    const tech = getProfile(assignee)
    addNotification({ user_id: assignee, ticket_id: assigning.id, type: 'ticket_assigned', message: `You have been assigned ticket "${assigning.title}".`, is_read: false })
    toast('success', `Ticket assigned to ${tech?.first_name} ${tech?.last_name}`)
    setAssigning(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-gray-700">All Tickets</h2>
        <span className="badge bg-blue-100 text-blue-700">{tickets.length} total</span>
      </div>

      <TicketTable
        tickets={tickets}
        showRequester showAssignee
        actions={t => isAdmin ? (
          <button onClick={() => openAssign(t)} title="Assign" className="p-1.5 rounded-lg hover:bg-purple-100 text-purple-500 hover:text-purple-700 transition-colors">
            <UserCheck size={15} />
          </button>
        ) : undefined}
      />

      {/* Assign modal */}
      <Modal open={!!assigning} onClose={() => setAssigning(null)} title={assigning?.assigned_to ? 'Reassign Ticket' : 'Assign Ticket'} size="sm">
        {assigning && (
          <div className="space-y-4">
            <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3">{assigning.title}</div>
            <div>
              <label className="label">Assign to *</label>
              <select value={assignee} onChange={e => setAssignee(e.target.value)} className="input">
                <option value="">— Select technician —</option>
                {candidates.map(p => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}
              </select>
              {candidates.length === 0 && <p className="text-xs text-amber-600 mt-1">No technicians found for this case type's team.</p>}
            </div>
            <div>
              <label className="label">Priority *</label>
              <select value={priority} onChange={e => setPriority(e.target.value as TicketPriority)} className="input">
                {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setAssigning(null)} className="btn-secondary flex-1">Cancel</button>
              <button onClick={handleAssign} disabled={!assignee} className="btn-primary flex-1">Assign</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
