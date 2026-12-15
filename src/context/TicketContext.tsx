import { createContext, useContext, useState, type ReactNode, useCallback } from 'react'
import type { Ticket, TicketComment, Notification, KnowledgeEntry, ScorecardArchive, TicketStatus, TicketPipelineStep } from '../types'
import {
  tickets as initTickets,
  comments as initComments,
  notifications as initNotifications,
  knowledgeEntries as initKB,
  scorecardArchives as initArchives,
  profiles,
  teams,
  teamMembers,
  caseTypes,
  fullName,
} from '../data/mock'

interface TicketContextType {
  tickets: Ticket[]
  comments: TicketComment[]
  notifications: Notification[]
  knowledge: KnowledgeEntry[]
  scorecardArchives: ScorecardArchive[]
  addTicket: (t: Omit<Ticket, 'id' | 'created_at' | 'updated_at'>) => Ticket
  updateTicket: (id: string, patch: Partial<Ticket>) => void
  addComment: (c: Omit<TicketComment, 'id' | 'created_at'>) => void
  markRead: (id: string) => void
  markAllRead: (userId?: string) => void
  addNotification: (n: Omit<Notification, 'id' | 'created_at'>) => void
  addKnowledge: (k: Omit<KnowledgeEntry, 'id' | 'created_at'>) => void
  updateKnowledge: (id: string, patch: Partial<KnowledgeEntry>) => void
  deleteKnowledge: (id: string) => void
  /** Set ticket to Pending — SLA pauses */
  pendTicket: (id: string, reason: string) => void
  /** Resume ticket from Pending → In Progress — SLA restarts */
  resumeTicket: (id: string) => void
  /** Requester confirms resolution → Closed */
  confirmResolution: (id: string) => void
  /** Requester rejects resolution → In Progress */
  rejectResolution: (id: string) => void
  /**
   * Complete current pipeline step and hand off to the next team.
   * If this is the last step, ticket moves to Awaiting Confirmation.
   */
  handOffToNextTeam: (id: string, notes: string, actorId: string) => void
  /** Assign a pipeline step's technician (team lead assigns within their team) */
  assignPipelineStep: (ticketId: string, stepOrder: number, techId: string, actorId: string) => void
}

const Ctx = createContext<TicketContextType | null>(null)

function uid() { return Math.random().toString(36).slice(2, 10) }

const ACTIVE_STATUSES = new Set<TicketStatus>(['Open', 'Assigned', 'In Progress', 'Pending'])

/** Pick the technician with least workload in a team (alphabetical tie-break). */
function pickTech(teamId: string, currentTickets: Ticket[]): string | null {
  const techs = profiles
    .filter(p => p.role === 'technician' && p.team_ids?.includes(teamId) && p.is_active)
    .sort((a, b) => a.first_name.localeCompare(b.first_name))
  if (!techs.length) return null
  const loadMap = new Map(techs.map(p => [p.id, 0]))
  currentTickets.forEach(t => {
    if (ACTIVE_STATUSES.has(t.status) && t.assigned_to && loadMap.has(t.assigned_to))
      loadMap.set(t.assigned_to, (loadMap.get(t.assigned_to) ?? 0) + 1)
  })
  let min = Infinity, pick = techs[0].id
  for (const tech of techs) {
    const load = loadMap.get(tech.id) ?? 0
    if (load < min) { min = load; pick = tech.id }
  }
  return pick
}

/**
 * Build the ticket pipeline from a case type's team_assignments and auto-assign step 1.
 * Returns patch fields; `status: 'Open'` signals no auto-assignment (needs manual).
 */
function autoAssignPatch(newTicket: Ticket, currentTickets: Ticket[]): Partial<Ticket> {
  const ct       = caseTypes.find(c => c.id === newTicket.case_type_id)
  const now      = new Date().toISOString()

  // If case type has team_assignments, build the full pipeline
  const assignments = ct?.team_assignments?.slice().sort((a, b) => a.order - b.order)
  if (assignments && assignments.length > 0) {
    const mainTeamId = assignments[0].team_id
    const tech       = pickTech(mainTeamId, currentTickets)
    if (!tech) return { status: 'Open', team_id: mainTeamId }

    const pipeline: TicketPipelineStep[] = assignments.map((a, i) => ({
      team_id:        a.team_id,
      allocation_pct: a.allocation_pct,
      order:          a.order,
      status:         i === 0 ? 'active' : 'pending',
      assigned_to:    i === 0 ? tech : undefined,
      started_at:     i === 0 ? now  : undefined,
    }))

    return {
      status:        'Assigned',
      assigned_to:   tech,
      team_id:       mainTeamId,
      auto_assigned: true,
      pipeline,
      pipeline_step: 0,
    }
  }

  // Legacy: no team_assignments — fall back to single team_id
  const teamId = ct?.team_id ?? newTicket.team_id
  if (!teamId) return { status: 'Open' }

  const tech = pickTech(teamId, currentTickets)
  if (!tech) return { status: 'Open', team_id: teamId }

  return {
    status: 'Assigned', assigned_to: tech, team_id: teamId,
    auto_assigned: true,
    pipeline: [{ team_id: teamId, allocation_pct: 100, order: 1, status: 'active', assigned_to: tech, started_at: now }],
    pipeline_step: 0,
  }
}

export function TicketProvider({ children }: { children: ReactNode }) {
  const [tickets, setTickets] = useState<Ticket[]>(initTickets)
  const [comments, setComments] = useState<TicketComment[]>(initComments)
  const [notifications, setNotifications] = useState<Notification[]>(initNotifications)
  const [knowledge, setKnowledge] = useState<KnowledgeEntry[]>(initKB)
  const scorecardArchives = initArchives

  const addTicket = useCallback((t: Omit<Ticket, 'id' | 'created_at' | 'updated_at'>) => {
    const now = new Date().toISOString()
    // Start as Submitted, then auto-assign
    const base: Ticket = { ...t, status: 'Submitted', id: `tk-${uid()}`, created_at: now, updated_at: now }
    let ticket = base
    setTickets(prev => {
      const patch = autoAssignPatch(base, prev)
      ticket = { ...base, ...patch, updated_at: now }
      return [ticket, ...prev]
    })
    return ticket
  }, [])

  const updateTicket = useCallback((id: string, patch: Partial<Ticket>) => {
    setTickets(prev => prev.map(t => t.id === id ? { ...t, ...patch, updated_at: new Date().toISOString() } : t))
  }, [])

  const addComment = useCallback((c: Omit<TicketComment, 'id' | 'created_at'>) => {
    setComments(prev => [...prev, { ...c, id: `c-${uid()}`, created_at: new Date().toISOString() }])
  }, [])

  const markRead = useCallback((id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n))
  }, [])

  const markAllRead = useCallback((userId?: string) => {
    setNotifications(prev => prev.map(n => !userId || n.user_id === userId ? { ...n, is_read: true } : n))
  }, [])

  const addNotification = useCallback((n: Omit<Notification, 'id' | 'created_at'>) => {
    setNotifications(prev => [{ ...n, id: `n-${uid()}`, created_at: new Date().toISOString() }, ...prev])
  }, [])

  const addKnowledge = useCallback((k: Omit<KnowledgeEntry, 'id' | 'created_at'>) => {
    setKnowledge(prev => [{ ...k, id: `kb-${uid()}`, created_at: new Date().toISOString() }, ...prev])
  }, [])

  const updateKnowledge = useCallback((id: string, patch: Partial<KnowledgeEntry>) => {
    setKnowledge(prev => prev.map(k => k.id === id ? { ...k, ...patch } : k))
  }, [])

  const deleteKnowledge = useCallback((id: string) => {
    setKnowledge(prev => prev.filter(k => k.id !== id))
  }, [])

  const pendTicket = useCallback((id: string, reason: string) => {
    const now = new Date().toISOString()
    setTickets(prev => prev.map(t =>
      t.id === id
        ? { ...t, status: 'Pending', pending_at: now, pending_reason: reason, updated_at: now }
        : t
    ))
  }, [])

  const resumeTicket = useCallback((id: string) => {
    const now = new Date().toISOString()
    setTickets(prev => prev.map(t => {
      if (t.id !== id) return t
      const pendMs = t.pending_at ? (Date.now() - new Date(t.pending_at).getTime()) : 0
      return {
        ...t,
        status: 'In Progress',
        pending_at: undefined,
        pending_reason: undefined,
        pending_total_ms: (t.pending_total_ms ?? 0) + pendMs,
        updated_at: now,
      }
    }))
  }, [])

  const confirmResolution = useCallback((id: string) => {
    setTickets(prev => prev.map(t =>
      t.id === id ? { ...t, status: 'Closed', updated_at: new Date().toISOString() } : t
    ))
  }, [])

  const rejectResolution = useCallback((id: string) => {
    setTickets(prev => prev.map(t =>
      t.id === id ? { ...t, status: 'In Progress', updated_at: new Date().toISOString() } : t
    ))
  }, [])

  const handOffToNextTeam = useCallback((id: string, notes: string, actorId: string) => {
    const now      = new Date().toISOString()
    // Capture side-effect data from inside the setter (synchronous)
    let nextTeamId  = ''
    let ticketTitle = ''
    let wasLastStep = false

    setTickets(prev => prev.map(t => {
      if (t.id !== id || !t.pipeline) return t
      const step   = t.pipeline_step ?? 0
      const isLast = step >= t.pipeline.length - 1
      wasLastStep  = isLast
      ticketTitle  = t.title

      const updatedPipeline = t.pipeline.map((s, i) => {
        if (i === step)     return { ...s, status: 'completed' as const, completed_at: now, handoff_notes: notes }
        if (i === step + 1) return { ...s, status: 'active'    as const, started_at:   now }
        return s
      })

      if (isLast) {
        return { ...t, pipeline: updatedPipeline, status: 'Awaiting Confirmation', updated_at: now }
      }

      const nextStep = updatedPipeline[step + 1]
      nextTeamId     = nextStep.team_id
      return {
        ...t,
        pipeline:      updatedPipeline,
        pipeline_step: step + 1,
        team_id:       nextStep.team_id,
        assigned_to:   nextStep.assigned_to,
        status:        nextStep.assigned_to ? 'Assigned' : 'Open',
        updated_at:    now,
        auto_assigned: false,
      }
    }))

    // Notify next team lead(s) using data captured above
    if (!wasLastStep && nextTeamId) {
      const leads = teamMembers
        .filter(tm => tm.team_id === nextTeamId && tm.role === 'Lead')
        .map(tm => tm.user_id)
      const teamName  = teams.find(t => t.id === nextTeamId)?.name ?? 'your team'
      const actor     = profiles.find(p => p.id === actorId)
      const actorName = actor ? fullName(actor) : 'A technician'
      const notifyIds = leads.length ? leads : ['u-admin']
      setNotifications(prev => [
        ...notifyIds.map(uid => ({
          id: `n-${Math.random().toString(36).slice(2, 10)}`,
          user_id:    uid,
          ticket_id:  id,
          type:       'pipeline_handoff',
          message:    `${actorName} handed off "${ticketTitle}" to ${teamName}. Please assign it to a technician on your team.`,
          is_read:    false,
          created_at: now,
        })),
        ...prev,
      ])
    }
  }, [])

  const assignPipelineStep = useCallback((ticketId: string, stepOrder: number, techId: string, actorId: string) => {
    const now = new Date().toISOString()
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId || !t.pipeline) return t
      const updatedPipeline = t.pipeline.map(s =>
        s.order === stepOrder ? { ...s, assigned_to: techId, started_at: now } : s
      )
      const step = updatedPipeline.find(s => s.order === stepOrder)
      return {
        ...t,
        pipeline:    updatedPipeline,
        assigned_to: step?.status === 'active' ? techId : t.assigned_to,
        status:      step?.status === 'active' ? 'Assigned' : t.status,
        updated_at:  now,
      }
    }))
    // Notify the technician
    const actor     = profiles.find(p => p.id === actorId)
    const actorName = actor ? fullName(actor) : 'A lead'
    setNotifications(prev => [
      {
        id: `n-${Math.random().toString(36).slice(2, 10)}`,
        user_id:    techId,
        ticket_id:  ticketId,
        type:       'pipeline_assigned',
        message:    `${actorName} assigned you to handle step ${stepOrder} of a ticket.`,
        is_read:    false,
        created_at: now,
      },
      ...prev,
    ])
  }, [])

  return (
    <Ctx.Provider value={{
      tickets, comments, notifications, knowledge, scorecardArchives,
      addTicket, updateTicket, addComment, markRead, markAllRead, addNotification,
      addKnowledge, updateKnowledge, deleteKnowledge,
      pendTicket, resumeTicket, confirmResolution, rejectResolution,
      handOffToNextTeam, assignPipelineStep,
    }}>
      {children}
    </Ctx.Provider>
  )
}

export function useTickets() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useTickets must be inside TicketProvider')
  return ctx
}
