import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Eye, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Ticket, TicketStatus, TicketPriority } from '../../types'
import { priorityColor, statusColor, formatDate, fuzzyMatch } from '../../utils'
import { getProfile, getCaseType } from '../../data/mock'

const STATUSES: TicketStatus[] = ['Submitted', 'Open', 'Assigned', 'In Progress', 'Pending', 'Resolved', 'Awaiting Confirmation', 'Closed']
const PRIORITIES: TicketPriority[] = ['Low', 'Medium', 'High', 'Critical']

interface Props {
  tickets: Ticket[]
  showAssignee?: boolean
  showRequester?: boolean
  actions?: (ticket: Ticket) => React.ReactNode
}

export function TicketTable({ tickets, showAssignee, showRequester, actions }: Props) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('')
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const filtered = useMemo(() => {
    return tickets.filter(t => {
      if (statusFilter && t.status !== statusFilter) return false
      if (priorityFilter && t.priority !== priorityFilter) return false
      if (search) {
        const hay = [t.title, t.id, t.description, getProfile(t.created_by)?.first_name ?? ''].join(' ')
        if (!fuzzyMatch(hay, search)) return false
      }
      return true
    })
  }, [tickets, search, statusFilter, priorityFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="card">
      {/* Filters */}
      <div className="flex flex-wrap gap-3 p-4 border-b border-gray-100">
        <div className="relative flex-1 min-w-48">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Search tickets…" className="input pl-9" />
        </div>
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value as TicketStatus | ''); setPage(1) }} className="input w-40">
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={priorityFilter} onChange={e => { setPriorityFilter(e.target.value as TicketPriority | ''); setPage(1) }} className="input w-36">
          <option value="">All priorities</option>
          {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        {(search || statusFilter || priorityFilter) && (
          <button onClick={() => { setSearch(''); setStatusFilter(''); setPriorityFilter(''); setPage(1) }} className="btn-ghost text-xs">Clear</button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <th className="text-left px-5 py-3">Title</th>
              {showRequester && <th className="text-left px-5 py-3">Requester</th>}
              {showAssignee && <th className="text-left px-5 py-3">Assigned to</th>}
              <th className="text-left px-5 py-3">Status</th>
              <th className="text-left px-5 py-3">Priority</th>
              <th className="text-left px-5 py-3">Created</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {paged.length === 0 ? (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-400">No tickets found</td></tr>
            ) : paged.map(t => (
              <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-5 py-3 font-medium text-gray-800 max-w-xs">
                  <span className="truncate block">{t.title}</span>
                  <span className="text-xs text-gray-400">{getCaseType(t.case_type_id ?? '')?.title ?? 'General'}</span>
                </td>
                {showRequester && <td className="px-5 py-3 text-gray-600 text-xs">{getProfile(t.created_by) ? `${getProfile(t.created_by)!.first_name} ${getProfile(t.created_by)!.last_name}` : 'Unknown'}</td>}
                {showAssignee && <td className="px-5 py-3 text-gray-600 text-xs">{t.assigned_to ? `${getProfile(t.assigned_to)?.first_name} ${getProfile(t.assigned_to)?.last_name}` : <span className="text-gray-400 italic">Unassigned</span>}</td>}
                <td className="px-5 py-3"><span className={`badge ${statusColor[t.status]}`}>{t.status}</span></td>
                <td className="px-5 py-3"><span className={`badge ${priorityColor[t.priority]}`}>{t.priority}</span></td>
                <td className="px-5 py-3 text-gray-500 text-xs">{formatDate(t.created_at)}</td>
                <td className="px-5 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => navigate(`/tickets/${t.id}`)} title="View" className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                      <Eye size={15} />
                    </button>
                    {actions?.(t)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <span>Rows:</span>
          {[10, 25, 50].map(n => (
            <button key={n} onClick={() => { setPageSize(n); setPage(1) }} className={`px-2 py-1 rounded ${pageSize === n ? 'bg-lra-navy text-white' : 'hover:bg-gray-100'}`}>{n}</button>
          ))}
        </div>
        <span>Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length}</span>
        <div className="flex items-center gap-1">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage === 1} className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"><ChevronLeft size={15} /></button>
          <span>Page {safePage}/{totalPages}</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage === totalPages} className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"><ChevronRight size={15} /></button>
        </div>
      </div>
    </div>
  )
}
