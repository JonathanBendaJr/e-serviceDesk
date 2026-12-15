import { useMemo } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Ticket, Users, CheckCircle, Clock, AlertTriangle, TrendingUp, UserCheck, Award } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTickets } from '../context/TicketContext'
import { profiles, teams, getProfile, fullName } from '../data/mock'
import { priorityColor, statusColor, formatDate, isBreach, ticketSLAHours, getSLATargets, calcScore, BASE_POINTS, formatDuration } from '../utils'
import type { TicketStatus, TicketPriority } from '../types'

const STATUS_COLORS = ['#3b82f6','#a855f7','#f59e0b','#22c55e','#6b7280']
const STATUSES: TicketStatus[] = ['Open','Assigned','In Progress','Resolved','Closed']
const PRIORITIES: TicketPriority[] = ['Low','Medium','High','Critical']
const PRI_COLORS = ['#22c55e','#f59e0b','#f97316','#ef4444']

function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: number | string; sub?: string; color: string }) {
  return (
    <div className="card p-5 flex items-start gap-4">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>{icon}</div>
      <div>
        <div className="text-2xl font-bold text-gray-800">{value}</div>
        <div className="text-sm text-gray-500">{label}</div>
        {sub && <div className="text-xs text-gray-400 mt-0.5">{sub}</div>}
      </div>
    </div>
  )
}

function SlaBar({ rate, sm }: { rate: number; sm?: boolean }) {
  const color = rate >= 90 ? 'bg-green-500' : rate >= 70 ? 'bg-amber-400' : 'bg-red-500'
  return (
    <div className="flex items-center gap-2">
      <div className={`flex-1 bg-gray-100 rounded-full ${sm ? 'h-1.5' : 'h-2'}`}>
        <div className={`${color} ${sm ? 'h-1.5' : 'h-2'} rounded-full transition-all`} style={{ width: `${rate}%` }} />
      </div>
      <span className={`font-semibold ${sm ? 'text-xs w-8' : 'text-sm w-10'} text-right ${rate >= 90 ? 'text-green-700' : rate >= 70 ? 'text-amber-700' : 'text-red-700'}`}>{rate}%</span>
    </div>
  )
}

// ── Admin Dashboard ───────────────────────────────────────────────────────────
function AdminDashboard() {
  const { tickets } = useTickets()
  const navigate = useNavigate()

  const statusData = STATUSES.map((s, i) => ({
    name: s, value: tickets.filter(t => t.status === s).length, color: STATUS_COLORS[i]
  })).filter(d => d.value > 0)

  const priorityData = PRIORITIES.map((p, i) => ({
    name: p, value: tickets.filter(t => t.priority === p).length, fill: PRI_COLORS[i]
  }))

  const breached = tickets.filter(t => isBreach(t, 'resolve') && t.status !== 'Closed').length
  const resolved = tickets.filter(t => t.status === 'Resolved' || t.status === 'Closed').length
  const active   = tickets.filter(t => !['Resolved', 'Awaiting Confirmation', 'Closed'].includes(t.status)).length
  const recent   = [...tickets].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 7)

  const teamData = teams.map(tm => ({
    name: tm.name.replace(' Support',''),
    total: tickets.filter(t => t.team_id === tm.id).length,
    resolved: tickets.filter(t => t.team_id === tm.id && (t.status === 'Resolved' || t.status === 'Closed')).length,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<Ticket size={20} className="text-blue-600" />}   label="Total Tickets"  value={tickets.length} color="bg-blue-100" />
        <StatCard icon={<Clock size={20} className="text-purple-600" />}  label="Active"         value={active}         color="bg-purple-100" />
        <StatCard icon={<CheckCircle size={20} className="text-green-600" />} label="Resolved"   value={resolved}       color="bg-green-100" />
        <StatCard icon={<Users size={20} className="text-indigo-600" />}  label="Total Users"    value={profiles.length} color="bg-indigo-100" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Status Distribution</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label={({ name, value }) => `${name}: ${value}`}>
                {statusData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Priority Breakdown</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={priorityData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" radius={[4,4,0,0]}>
                {priorityData.map((d, i) => <Cell key={i} fill={d.fill} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Team Volume</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={teamData} margin={{ top: 0, right: 10, left: -20, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="total" fill="#3b82f6" radius={[4,4,0,0]} name="Total" />
              <Bar dataKey="resolved" fill="#22c55e" radius={[4,4,0,0]} name="Resolved" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-red-600">{breached}</div>
          <div className="text-xs text-gray-500 mt-1">SLA Breached</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-amber-600">{tickets.filter(t => t.status === 'Pending').length}</div>
          <div className="text-xs text-gray-500 mt-1">Pending (paused)</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-blue-600">{tickets.filter(t => t.status === 'Open' || t.status === 'Submitted').length}</div>
          <div className="text-xs text-gray-500 mt-1">Awaiting Assignment</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-3xl font-bold text-green-600">{tickets.length ? Math.round(resolved / tickets.length * 100) : 0}%</div>
          <div className="text-xs text-gray-500 mt-1">Resolution Rate</div>
        </div>
      </div>

      <div className="card">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-700 text-sm">Recent Tickets</h3>
          <button onClick={() => navigate('/tickets')} className="text-xs text-lra-navy hover:underline">View all</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="text-left px-6 py-3">Ticket</th>
                <th className="text-left px-6 py-3">Status</th>
                <th className="text-left px-6 py-3">Priority</th>
                <th className="text-left px-6 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {recent.map(t => (
                <tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)} className="hover:bg-gray-50 cursor-pointer transition-colors">
                  <td className="px-6 py-3 font-medium text-gray-800">{t.title}</td>
                  <td className="px-6 py-3"><span className={`badge ${statusColor[t.status]}`}>{t.status}</span></td>
                  <td className="px-6 py-3"><span className={`badge ${priorityColor[t.priority]}`}>{t.priority}</span></td>
                  <td className="px-6 py-3 text-gray-500">{formatDate(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ── Team Lead Dashboard ───────────────────────────────────────────────────────
function TeamLeadDashboard() {
  const { user } = useAuth()
  const { tickets } = useTickets()
  const navigate = useNavigate()

  const ledTeamIds = user?.led_team_ids ?? []
  const myTeamTickets = useMemo(() =>
    tickets.filter(t => ledTeamIds.includes(t.team_id ?? '')),
    [tickets, ledTeamIds])

  const myPersonalTickets = useMemo(() =>
    tickets.filter(t => t.assigned_to === user?.id),
    [tickets, user])

  const myActive   = myPersonalTickets.filter(t => !['Resolved','Awaiting Confirmation','Closed'].includes(t.status))
  const myResolved = myPersonalTickets.filter(t => t.status === 'Resolved' || t.status === 'Closed')
  const myBreached = myPersonalTickets.filter(t => isBreach(t, 'resolve'))
  const mySlaRate  = myPersonalTickets.length ? Math.round(100 - myBreached.length / myPersonalTickets.length * 100) : 100

  const teamActive   = myTeamTickets.filter(t => !['Resolved','Awaiting Confirmation','Closed'].includes(t.status))
  const teamResolved = myTeamTickets.filter(t => t.status === 'Resolved' || t.status === 'Closed')
  const teamBreached = myTeamTickets.filter(t => isBreach(t, 'resolve'))
  const teamSlaRate  = myTeamTickets.length ? Math.round(100 - teamBreached.length / myTeamTickets.length * 100) : 100

  // Members of my led team(s)
  const teamMembers = profiles.filter(p => p.role === 'technician' && p.team_ids?.some(tid => ledTeamIds.includes(tid)))
  const memberStats = teamMembers.map(m => {
    const mTickets = tickets.filter(t => t.assigned_to === m.id)
    const mActive  = mTickets.filter(t => !['Resolved','Awaiting Confirmation','Closed'].includes(t.status))
    const mResolved = mTickets.filter(t => t.status === 'Resolved' || t.status === 'Closed')
    const mBreached = mTickets.filter(t => isBreach(t, 'resolve'))
    const slaRate = mTickets.length ? Math.round(100 - mBreached.length / mTickets.length * 100) : 100
    const score = Math.round(mResolved.reduce((acc, t) => {
      const tat = ticketSLAHours(t)
      return acc + calcScore(BASE_POINTS[t.priority], tat, getSLATargets(t).resolve)
    }, 0))
    return { id: m.id, name: fullName(m), isLead: m.is_team_lead, active: mActive.length, resolved: mResolved.length, slaRate, score }
  }).sort((a, b) => b.score - a.score)

  const teamPriorityData = PRIORITIES.map((p, i) => ({
    name: p, value: teamActive.filter(t => t.priority === p).length, fill: PRI_COLORS[i]
  })).filter(d => d.value > 0)

  const recentTeam = [...myTeamTickets].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6)

  return (
    <div className="space-y-6">

      {/* Personal + Team KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Personal */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <UserCheck size={16} className="text-indigo-500" />
            <h3 className="font-semibold text-gray-700">My Work Summary</h3>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="text-center bg-blue-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-blue-600">{myActive.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Active</div>
            </div>
            <div className="text-center bg-green-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-green-600">{myResolved.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Resolved</div>
            </div>
            <div className="text-center bg-red-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-red-600">{myBreached.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Breached</div>
            </div>
          </div>
          <div className="text-xs text-gray-500 mb-1">My SLA Compliance</div>
          <SlaBar rate={mySlaRate} />
          <button onClick={() => navigate('/assigned-tickets')} className="btn-secondary w-full text-xs mt-4">View My Tickets</button>
        </div>

        {/* Team */}
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Users size={16} className="text-purple-500" />
            <h3 className="font-semibold text-gray-700">Team Summary</h3>
          </div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="text-center bg-blue-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-blue-600">{teamActive.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Active</div>
            </div>
            <div className="text-center bg-green-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-green-600">{teamResolved.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Resolved</div>
            </div>
            <div className="text-center bg-red-50 rounded-xl py-3">
              <div className="text-2xl font-bold text-red-600">{teamBreached.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">Breached</div>
            </div>
          </div>
          <div className="text-xs text-gray-500 mb-1">Team SLA Compliance</div>
          <SlaBar rate={teamSlaRate} />
          <button onClick={() => navigate('/team-tickets')} className="btn-secondary w-full text-xs mt-4">View Team Tickets</button>
        </div>
      </div>

      {/* Team member performance */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <Award size={15} className="text-amber-500" />
          <h3 className="font-semibold text-gray-700 text-sm">Team Member Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <tr>
                <th className="text-left px-5 py-3">Member</th>
                <th className="text-right px-4 py-3">Active</th>
                <th className="text-right px-4 py-3">Resolved</th>
                <th className="px-4 py-3">SLA</th>
                <th className="text-right px-4 py-3">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {memberStats.map((m, i) => (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-lra-navy text-white text-xs font-bold flex items-center justify-center">
                        {m.name.split(' ').map(n => n[0]).join('').slice(0,2)}
                      </div>
                      <div>
                        <div className="font-medium text-gray-800">{m.name}</div>
                        {m.isLead && <span className="text-[10px] text-purple-600">Team Lead</span>}
                      </div>
                      {i === 0 && <span className="text-xs">🥇</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-blue-600 font-medium">{m.active}</td>
                  <td className="px-4 py-3 text-right text-green-600 font-medium">{m.resolved}</td>
                  <td className="px-4 py-3 w-32"><SlaBar rate={m.slaRate} sm /></td>
                  <td className="px-4 py-3 text-right font-semibold text-indigo-600">{m.score}</td>
                </tr>
              ))}
              {memberStats.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-6 text-center text-gray-400">No team members found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts + Recent */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Active Tickets by Priority</h3>
          {teamPriorityData.length === 0
            ? <div className="text-center text-gray-400 py-10">No active tickets</div>
            : <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={teamPriorityData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={65} label={({ name, value }) => `${name}: ${value}`}>
                    {teamPriorityData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
          }
        </div>

        <div className="lg:col-span-2 card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-700 text-sm">Recent Team Tickets</h3>
            <button onClick={() => navigate('/team-tickets')} className="text-xs text-lra-navy hover:underline">View all</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
                <tr>
                  <th className="text-left px-5 py-2">Ticket</th>
                  <th className="text-left px-4 py-2">Assignee</th>
                  <th className="text-left px-4 py-2">Status</th>
                  <th className="text-left px-4 py-2">Priority</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentTeam.map(t => {
                  const assignee = t.assigned_to ? getProfile(t.assigned_to) : null
                  return (
                    <tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)} className="hover:bg-gray-50 cursor-pointer">
                      <td className="px-5 py-2.5 font-medium text-gray-800 max-w-[180px] truncate">{t.title}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">{assignee ? `${assignee.first_name} ${assignee.last_name[0]}.` : '—'}</td>
                      <td className="px-4 py-2.5"><span className={`badge text-xs ${statusColor[t.status]}`}>{t.status}</span></td>
                      <td className="px-4 py-2.5"><span className={`badge text-xs ${priorityColor[t.priority]}`}>{t.priority}</span></td>
                    </tr>
                  )
                })}
                {recentTeam.length === 0 && <tr><td colSpan={4} className="px-5 py-6 text-center text-gray-400">No team tickets yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  )
}

// ── Technician Dashboard ──────────────────────────────────────────────────────
function TechnicianDashboard() {
  const { user } = useAuth()
  const { tickets } = useTickets()
  const navigate = useNavigate()

  const mine = useMemo(() => tickets.filter(t => t.assigned_to === user?.id), [tickets, user])
  const active   = mine.filter(t => !['Resolved','Awaiting Confirmation','Closed'].includes(t.status))
  const resolved = mine.filter(t => t.status === 'Resolved' || t.status === 'Closed')
  const breached = mine.filter(t => isBreach(t, 'resolve'))
  const slaRate  = mine.length ? Math.round(100 - breached.length / mine.length * 100) : 100

  const score = Math.round(resolved.reduce((acc, t) => {
    const tat = ticketSLAHours(t)
    return acc + calcScore(BASE_POINTS[t.priority], tat, getSLATargets(t).resolve)
  }, 0))

  // SLA upcoming deadlines (active tickets sorted by urgency)
  const upcoming = [...active].sort((a, b) => {
    const tA = getSLATargets(a).resolve - ticketSLAHours(a)
    const tB = getSLATargets(b).resolve - ticketSLAHours(b)
    return tA - tB
  }).slice(0, 5)

  const priorityData = PRIORITIES.map((p, i) => ({
    name: p, value: active.filter(t => t.priority === p).length, fill: PRI_COLORS[i]
  })).filter(d => d.value > 0)

  const statusData = useMemo(() => {
    const counts: Record<string, number> = {}
    mine.forEach(t => { counts[t.status] = (counts[t.status] ?? 0) + 1 })
    return Object.entries(counts).map(([name, value]) => ({ name, value }))
  }, [mine])

  return (
    <div className="space-y-6">

      {/* KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard icon={<Clock size={20} className="text-blue-600" />}       label="Active Tickets"  value={active.length}   color="bg-blue-100" />
        <StatCard icon={<CheckCircle size={20} className="text-green-600" />} label="Resolved"        value={resolved.length} color="bg-green-100" />
        <StatCard icon={<AlertTriangle size={20} className="text-red-500" />} label="SLA Breached"    value={breached.length} color="bg-red-100" />
        <StatCard icon={<Award size={20} className="text-amber-500" />}       label="My Score"        value={score} sub="performance points" color="bg-amber-100" />
      </div>

      {/* SLA bar + priority chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">My SLA Compliance</h3>
          <div className={`text-4xl font-bold mb-3 ${slaRate >= 90 ? 'text-green-600' : slaRate >= 70 ? 'text-amber-500' : 'text-red-600'}`}>{slaRate}%</div>
          <SlaBar rate={slaRate} />
          <div className="text-xs text-gray-400 mt-2">{resolved.length} resolved · {breached.length} breached</div>
          <div className={`mt-3 text-xs font-medium px-3 py-1.5 rounded-lg w-fit ${slaRate >= 90 ? 'bg-green-50 text-green-700' : slaRate >= 70 ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'}`}>
            {slaRate >= 90 ? '✓ Excellent performance' : slaRate >= 70 ? '⚠ Needs improvement' : '✗ Below target'}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Active by Priority</h3>
          {priorityData.length === 0
            ? <div className="text-center text-gray-400 py-10 text-sm">No active tickets 🎉</div>
            : <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={priorityData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={65} label={({ name, value }) => `${name}: ${value}`}>
                    {priorityData.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
          }
        </div>

        {/* SLA countdown */}
        <div className="card p-5">
          <h3 className="font-semibold text-gray-700 text-sm mb-4">Upcoming SLA Deadlines</h3>
          <div className="space-y-3">
            {upcoming.length === 0 && <div className="text-gray-400 text-sm">No active tickets.</div>}
            {upcoming.map(t => {
              const remaining = getSLATargets(t).resolve - ticketSLAHours(t)
              const breachNow = remaining <= 0
              return (
                <div key={t.id} onClick={() => navigate(`/tickets/${t.id}`)} className="cursor-pointer hover:bg-gray-50 rounded-lg p-2 -mx-2 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-gray-700 truncate max-w-[65%]">{t.title}</span>
                    <span className={`text-xs font-bold ${breachNow ? 'text-red-600' : remaining < 4 ? 'text-amber-600' : 'text-green-600'}`}>
                      {breachNow ? '⚠ Overdue' : formatDuration(remaining) + ' left'}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${breachNow ? 'bg-red-500' : remaining < 4 ? 'bg-amber-400' : 'bg-green-400'}`}
                      style={{ width: `${Math.min(100, (ticketSLAHours(t) / getSLATargets(t).resolve) * 100)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Recent assigned tickets */}
      <div className="card">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-700 text-sm">My Assigned Tickets</h3>
          <button onClick={() => navigate('/assigned-tickets')} className="text-xs text-lra-navy hover:underline">View all</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                <th className="text-left px-6 py-3">Ticket</th>
                <th className="text-left px-6 py-3">Status</th>
                <th className="text-left px-6 py-3">Priority</th>
                <th className="text-left px-6 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {mine.length === 0
                ? <tr><td colSpan={4} className="px-6 py-8 text-center text-gray-400">No tickets assigned</td></tr>
                : [...mine].sort((a,b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0,7).map(t => (
                  <tr key={t.id} onClick={() => navigate(`/tickets/${t.id}`)} className="hover:bg-gray-50 cursor-pointer transition-colors">
                    <td className="px-6 py-3 font-medium text-gray-800">{t.title}</td>
                    <td className="px-6 py-3"><span className={`badge ${statusColor[t.status]}`}>{t.status}</span></td>
                    <td className="px-6 py-3"><span className={`badge ${priorityColor[t.priority]}`}>{t.priority}</span></td>
                    <td className="px-6 py-3 text-gray-500">{formatDate(t.created_at)}</td>
                  </tr>
                ))
              }
            </tbody>
          </table>
        </div>
      </div>

    </div>
  )
}

// ── Root router ───────────────────────────────────────────────────────────────
export function Dashboard() {
  const { user } = useAuth()

  if (!user) return null
  if (user.role === 'viewer') return <Navigate to="/dashboard-reports" replace />
  if (user.role === 'admin')  return <AdminDashboard />
  if (user.is_team_lead)      return <TeamLeadDashboard />
  return <TechnicianDashboard />
}
