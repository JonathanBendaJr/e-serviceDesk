import { Search } from 'lucide-react'
import { useState } from 'react'
import { profiles, getTeam, getDept } from '../data/mock'
import { fuzzyMatch } from '../utils'
import { Pagination } from '../components/ui/Pagination'

const PAGE_SIZE = 12

export function TeamMembers() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const technicians = profiles.filter(p => p.role === 'technician')
  const filtered = technicians.filter(p => !search || fuzzyMatch(`${p.first_name} ${p.last_name} ${p.email}`, search))
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="space-y-5">
      <div className="relative max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Search team members…" className="input pl-9" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {paged.map(p => {
          const team = getTeam(p.team_ids?.[0] ?? '')
          const dept = getDept(p.department_id ?? '')
          return (
            <div key={p.id} className="card p-5 flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-lra-navy text-white font-bold text-sm flex items-center justify-center shrink-0">
                {p.first_name[0]}{p.last_name[0]}
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-gray-800">{p.first_name} {p.last_name}</p>
                {p.is_team_lead && <span className="badge bg-purple-100 text-purple-700 text-[10px] mb-1">Team Lead</span>}
                <p className="text-xs text-gray-500 truncate">{p.email}</p>
                {p.phone && <p className="text-xs text-gray-400">{p.phone}</p>}
                {team && <p className="text-xs text-blue-600 mt-1">{team.name} Team</p>}
                {dept && <p className="text-xs text-gray-400">{dept.name}</p>}
                <span className={`badge mt-2 ${p.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{p.is_active ? 'Available' : 'Inactive'}</span>
              </div>
            </div>
          )
        })}
        {filtered.length === 0 && (
          <div className="sm:col-span-2 lg:col-span-3 card p-10 text-center text-gray-400">No technicians found.</div>
        )}
      </div>

      {filtered.length > PAGE_SIZE && (
        <Pagination
          total={filtered.length} page={page} pageSize={PAGE_SIZE}
          onPageChange={setPage}
          className="card"
        />
      )}
    </div>
  )
}
