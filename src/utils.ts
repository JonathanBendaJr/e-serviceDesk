import type { Ticket, TicketPriority } from './types'
import { caseTypes, slaPriorityTargets } from './data/mock'
import { effectiveSLAHours } from './data/workingHoursStore'

export function clsx(...args: (string | undefined | null | false)[]) {
  return args.filter(Boolean).join(' ')
}

export const priorityColor: Record<TicketPriority, string> = {
  Low:      'bg-green-100 text-green-700',
  Medium:   'bg-yellow-100 text-yellow-700',
  High:     'bg-orange-100 text-orange-700',
  Critical: 'bg-red-100 text-red-700',
}

export const statusColor: Record<string, string> = {
  Submitted:               'bg-gray-100 text-gray-600',
  Open:                    'bg-blue-100 text-blue-700',
  Assigned:                'bg-purple-100 text-purple-700',
  'In Progress':           'bg-amber-100 text-amber-700',
  Pending:                 'bg-orange-100 text-orange-700',
  Resolved:                'bg-green-100 text-green-700',
  'Awaiting Confirmation': 'bg-teal-100 text-teal-700',
  Closed:                  'bg-gray-200 text-gray-500',
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

/** Raw wall-clock hours elapsed (ignores working hours / hold time). */
export function elapsedHours(from: string, to?: string): number {
  const end = to ? new Date(to).getTime() : Date.now()
  return (end - new Date(from).getTime()) / 3_600_000
}

export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`
  if (hours < 48) return `${hours.toFixed(1)}h`
  return `${(hours / 24).toFixed(1)}d`
}

export function getSLATargets(ticket: Ticket) {
  const ct = caseTypes.find(c => c.id === ticket.case_type_id)
  const pt = slaPriorityTargets.find(s => s.priority === ticket.priority)
  return {
    assign:  ct?.sla_assign_hours    ?? pt?.assign_hours  ?? 8,
    resolve: ct?.sla_resolution_hours ?? pt?.resolve_hours ?? 48,
  }
}

/** Returns effective SLA hours elapsed for a ticket, respecting:
 *  - working hours / holidays (via workingHoursStore)
 *  - accumulated pending time (paused SLA)
 *  - if ticket is currently Pending, the clock is frozen at the pending-start point
 */
export function ticketSLAHours(ticket: Ticket, to?: string): number {
  const pendingTotalMs = ticket.pending_total_ms ?? 0

  if (ticket.status === 'Pending' && ticket.pending_at) {
    // SLA is paused — only count time up to when it went Pending
    return effectiveSLAHours(ticket.created_at, ticket.pending_at, pendingTotalMs)
  }

  const terminal = ticket.status === 'Resolved' || ticket.status === 'Awaiting Confirmation' || ticket.status === 'Closed'
  const endIso = to ?? (terminal ? ticket.updated_at : undefined)
  return effectiveSLAHours(ticket.created_at, endIso, pendingTotalMs)
}

export function isBreach(ticket: Ticket, type: 'assign' | 'resolve'): boolean {
  if (ticket.status === 'Pending') return false // SLA paused
  if (ticket.status === 'Submitted') return false // not yet active

  const targets = getSLATargets(ticket)
  const elapsed = ticketSLAHours(ticket)

  if (type === 'assign') {
    if (ticket.assigned_to) return false
    return elapsed > targets.assign
  }
  const terminal = ticket.status === 'Resolved' || ticket.status === 'Awaiting Confirmation' || ticket.status === 'Closed'
  if (terminal) {
    return ticketSLAHours(ticket, ticket.updated_at) > targets.resolve
  }
  return elapsed > targets.resolve
}

/**
 * Score a resolved ticket.
 * ≤50% of SLA time : +1.5× bonus
 * ≤100% of SLA time: +1.0× full credit
 * >100% (breach)   : +0.7× — technician receives 70% of allocated points
 */
export function calcScore(basePts: number, tat: number, target: number) {
  if (tat <= target / 2) return basePts * 1.5
  if (tat <= target)     return basePts * 1.0
  return basePts * 0.70   // SLA breach → 70% of allocated points
}

export const BASE_POINTS: Record<TicketPriority, number> = { Low: 2, Medium: 4, High: 7, Critical: 10 }

export function truncate(str: string, n: number) {
  return str.length > n ? str.slice(0, n) + '…' : str
}

export function fuzzyMatch(haystack: string, needle: string): boolean {
  const h = haystack.toLowerCase()
  const n = needle.toLowerCase()
  if (h.includes(n)) return true
  let hi = 0
  for (const c of n) {
    hi = h.indexOf(c, hi)
    if (hi === -1) return false
    hi++
  }
  return true
}
