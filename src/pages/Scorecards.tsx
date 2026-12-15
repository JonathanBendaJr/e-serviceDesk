import { useMemo, useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, RadarChart,
  Radar, PolarGrid, PolarAngleAxis,
} from 'recharts'
import { useTickets } from '../context/TicketContext'
import { profiles, teams, teamMembers, fullName, getProfile } from '../data/mock'
import { calcScore, BASE_POINTS, getSLATargets, elapsedHours, formatDuration, isBreach } from '../utils'
import type { Ticket, TicketPriority } from '../types'
import { Pagination } from '../components/ui/Pagination'
import {
  Trophy, Calendar, Download, ChevronUp, ChevronDown, Minus,
  Star, Zap, Target, TrendingUp, Users, User, BarChart2, Award,
} from 'lucide-react'

// ── Period types ───────────────────────────────────────────────────────────────
type ScorePeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom'
type ScoreView   = 'leaderboard' | 'teams' | 'individual' | 'trends' | 'comparison' | 'custom'
type SortDir     = 'asc' | 'desc'

const PERIOD_OPTIONS: { value: ScorePeriod; label: string; days: number | null }[] = [
  { value: 'weekly',     label: 'Weekly (7 d)',        days: 7   },
  { value: 'biweekly',   label: 'Bi-weekly (14 d)',    days: 14  },
  { value: 'monthly',    label: 'Monthly (30 d)',       days: 30  },
  { value: 'quarterly',  label: 'Quarterly (90 d)',     days: 90  },
  { value: 'semiannual', label: 'Semi-annual (180 d)',  days: 180 },
  { value: 'annual',     label: 'Annual (365 d)',       days: 365 },
  { value: 'custom',     label: 'Custom Range',         days: null },
]

const TABS: { id: ScoreView; label: string }[] = [
  { id: 'leaderboard', label: '🏆 Leaderboard'     },
  { id: 'teams',       label: 'By Team'            },
  { id: 'individual',  label: 'Individual Detail'  },
  { id: 'trends',      label: 'Score Trends'       },
  { id: 'comparison',  label: 'Period Comparison'  },
  { id: 'custom',      label: 'Custom Report'      },
]

const PRIORITIES: TicketPriority[] = ['Critical', 'High', 'Medium', 'Low']
const PRI_COLOR: Record<TicketPriority, string> = {
  Critical: '#ef4444', High: '#f97316', Medium: '#eab308', Low: '#22c55e',
}
const TECH_PALETTE = ['#1a237e','#7c3aed','#059669','#dc2626','#d97706','#0891b2','#be185d']

// ── Utilities ─────────────────────────────────────────────────────────────────
function getDateRange(period: ScorePeriod, cStart: string, cEnd: string) {
  const end = new Date(); end.setHours(23, 59, 59, 999)
  if (period === 'custom') {
    return { start: cStart ? new Date(cStart + 'T00:00:00') : new Date(0), end: cEnd ? new Date(cEnd + 'T23:59:59') : end }
  }
  const start = new Date(); start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (PERIOD_OPTIONS.find(p => p.value === period)!.days! - 1))
  return { start, end }
}

function filterPeriod(tickets: Ticket[], start: Date, end: Date) {
  const s = start.getTime(); const e = end.getTime()
  return tickets.filter(t => { const ts = new Date(t.created_at).getTime(); return ts >= s && ts <= e })
}

/** Score a ticket for a specific technician.
 *  Multi-team pipeline: uses that tech's allocation_pct share as base points.
 *  Single-team or no techId: uses full base points. */
function ticketScore(t: Ticket, techId?: string): number {
  const base   = BASE_POINTS[t.priority] ?? 4
  const tat    = elapsedHours(t.created_at, t.updated_at)
  const target = getSLATargets(t).resolve

  if (techId && t.pipeline && t.pipeline.length > 1) {
    const mySteps = t.pipeline.filter(s => s.assigned_to === techId)
    if (mySteps.length) {
      const alloc = mySteps.reduce((sum, s) => sum + s.allocation_pct, 0)
      return calcScore(base * (alloc / 100), tat, target)
    }
  }
  return calcScore(base, tat, target)
}

function isSuperFast(t: Ticket): boolean {
  return elapsedHours(t.created_at, t.updated_at) <= getSLATargets(t).resolve / 2
}

// ── Core data model ────────────────────────────────────────────────────────────
interface TechScore {
  techId: string; name: string; teamName: string; isLead: boolean
  totalScore: number; totalTickets: number; resolved: number
  slaMetCount: number; slaBreachedCount: number; slaRate: number
  avgTAT: number; efficiency: number; superFastCount: number
  ptsByPriority: Record<TicketPriority, number>
  resolvedByPriority: Record<TicketPriority, number>
  achievements: string[]
}

interface TeamScore {
  teamId: string; teamName: string; spec: string; techCount: number
  totalScore: number; avgScore: number; totalResolved: number
  slaRate: number; topPerformer: string; breaches: number
}

function computeTechScores(tickets: Ticket[]): TechScore[] {
  const resolved = tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved')
  const techs    = profiles.filter(p => p.role === 'technician' && p.is_active)

  return techs.map(tech => {
    // Include tickets where tech is the main assignee OR handled any pipeline step
    const isMyTicket = (t: Ticket) =>
      t.assigned_to === tech.id ||
      (t.pipeline ?? []).some(s => s.assigned_to === tech.id)

    const mine     = tickets.filter(isMyTicket)
    const myRes    = resolved.filter(isMyTicket)
    const slaMet   = myRes.filter(t => !isBreach(t, 'resolve')).length
    const slaBreached = myRes.filter(t => isBreach(t, 'resolve')).length
    const slaRate  = myRes.length ? Math.round((slaMet / myRes.length) * 100) : 100
    const score    = myRes.reduce((acc, t) => acc + ticketScore(t, tech.id), 0)
    const roundScore = Math.round(score)
    const resTimes = myRes.map(t => elapsedHours(t.created_at, t.updated_at))
    const avgTAT   = resTimes.length ? resTimes.reduce((a, b) => a + b, 0) / resTimes.length : 0
    const teamName = (tech.team_ids ?? []).map(tid => teams.find(t => t.id === tid)?.name).filter(Boolean).join(', ') || '—'

    const ptsByPriority   = { Critical: 0, High: 0, Medium: 0, Low: 0 } as Record<TicketPriority, number>
    const resolvedByPri   = { Critical: 0, High: 0, Medium: 0, Low: 0 } as Record<TicketPriority, number>
    myRes.forEach(t => {
      ptsByPriority[t.priority]  = (ptsByPriority[t.priority]  || 0) + ticketScore(t, tech.id)
      resolvedByPri[t.priority]  = (resolvedByPri[t.priority]  || 0) + 1
    })

    const superFastCount = myRes.filter(isSuperFast).length
    const achievements: string[] = []
    if (slaRate === 100 && myRes.length >= 3) achievements.push('🎯 Perfect SLA')
    if (superFastCount >= 3)                  achievements.push('⚡ Speed Demon')
    if (resolvedByPri.Critical >= 2)          achievements.push('🔥 Critical Hero')
    if (myRes.length >= 5)                    achievements.push('💪 High Volume')

    return {
      techId: tech.id, name: fullName(tech), teamName, isLead: tech.is_team_lead ?? false,
      totalScore: roundScore, totalTickets: mine.length, resolved: myRes.length,
      slaMetCount: slaMet, slaBreachedCount: slaBreached, slaRate, avgTAT,
      efficiency: myRes.length ? +(roundScore / myRes.length).toFixed(1) : 0,
      superFastCount, ptsByPriority, resolvedByPriority: resolvedByPri,
      achievements,
    }
  }).filter(s => s.totalTickets > 0).sort((a, b) => b.totalScore - a.totalScore)
}

function computeTeamScores(tickets: Ticket[]): TeamScore[] {
  const techScores = computeTechScores(tickets)
  return teams.map(team => {
    const members    = teamMembers.filter(tm => tm.team_id === team.id)
    const memberIds  = members.map(m => m.user_id)
    const myScores   = techScores.filter(s => memberIds.includes(s.techId))
    const totalScore = myScores.reduce((a, b) => a + b.totalScore, 0)
    const totalRes   = myScores.reduce((a, b) => a + b.resolved, 0)
    const slaMet     = myScores.reduce((a, b) => a + b.slaMetCount, 0)
    const slaTotal   = myScores.reduce((a, b) => a + b.resolved, 0)
    const top        = myScores[0]
    return {
      teamId: team.id, teamName: team.name, spec: team.specialization,
      techCount: members.length,
      totalScore: Math.round(totalScore),
      avgScore:   myScores.length ? Math.round(totalScore / myScores.length) : 0,
      totalResolved: totalRes,
      slaRate: slaTotal ? Math.round((slaMet / slaTotal) * 100) : 100,
      topPerformer: top?.name ?? '—',
      breaches: myScores.reduce((a, b) => a + b.slaBreachedCount, 0),
    }
  })
}

function granularity(period: ScorePeriod, cStart: string, cEnd: string): 'week' | 'month' {
  if (period === 'custom') {
    const { start, end } = getDateRange(period, cStart, cEnd)
    return (end.getTime() - start.getTime()) / 86_400_000 <= 60 ? 'week' : 'month'
  }
  return (period === 'weekly' || period === 'biweekly' || period === 'monthly' || period === 'quarterly') ? 'week' : 'month'
}

function buildTrendData(allTickets: Ticket[], start: Date, end: Date, gran: 'week' | 'month') {
  const resolved = allTickets.filter(t => (t.status === 'Closed' || t.status === 'Resolved'))
  const techs    = profiles.filter(p => p.role === 'technician' && p.is_active)
  const topTechIds = computeTechScores(filterPeriod(allTickets, start, end)).slice(0, 5).map(s => s.techId)
  const topTechs   = techs.filter(t => topTechIds.includes(t.id))

  const points: Record<string, number | string>[] = []

  if (gran === 'week') {
    const d = new Date(start)
    while (d <= end) {
      const ws = new Date(d); const we = new Date(d); we.setDate(we.getDate() + 6); if (we > end) we.setTime(end.getTime())
      const bucket: Record<string, number | string> = { label: ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
      topTechs.forEach(tech => {
        const myRes = resolved
          .filter(t => t.assigned_to === tech.id || (t.pipeline ?? []).some(s => s.assigned_to === tech.id))
          .filter(t => { const ts = new Date(t.updated_at).getTime(); return ts >= ws.getTime() && ts <= we.getTime() })
        bucket[tech.first_name] = Math.round(myRes.reduce((acc, t) => acc + ticketScore(t, tech.id), 0))
      })
      points.push(bucket)
      d.setDate(d.getDate() + 7)
    }
  } else {
    const d = new Date(start.getFullYear(), start.getMonth(), 1)
    while (d <= end) {
      const ms = new Date(d.getFullYear(), d.getMonth(), 1)
      const me = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
      const bucket: Record<string, number | string> = { label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }) }
      topTechs.forEach(tech => {
        const myRes = resolved
          .filter(t => t.assigned_to === tech.id || (t.pipeline ?? []).some(s => s.assigned_to === tech.id))
          .filter(t => { const ts = new Date(t.updated_at).getTime(); return ts >= ms.getTime() && ts <= me.getTime() })
        bucket[tech.first_name] = Math.round(myRes.reduce((acc, t) => acc + ticketScore(t, tech.id), 0))
      })
      points.push(bucket)
      d.setMonth(d.getMonth() + 1)
    }
  }
  return { points, techNames: topTechs.map(t => t.first_name) }
}

// ── Shared UI ──────────────────────────────────────────────────────────────────
function PeriodSel({ period, onChange, cStart, cEnd, onCS, onCE, label = 'Period' }: {
  period: ScorePeriod; onChange: (p: ScorePeriod) => void
  cStart: string; cEnd: string; onCS: (s: string) => void; onCE: (s: string) => void; label?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1">
        <Calendar size={13} />{label}
      </span>
      <select value={period} onChange={e => onChange(e.target.value as ScorePeriod)}
        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:ring-2 focus:ring-lra-navy/20 focus:border-lra-navy">
        {PERIOD_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {period === 'custom' && <>
        <input type="date" value={cStart} onChange={e => onCS(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white" />
        <span className="text-gray-400 text-xs">to</span>
        <input type="date" value={cEnd} onChange={e => onCE(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white" />
      </>}
    </div>
  )
}

function KPI({ label, value, sub, cls = 'text-lra-navy', icon }: {
  label: string; value: string | number; sub?: string; cls?: string; icon?: React.ReactNode
}) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-1">
        <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
        {icon && <span className="text-gray-300">{icon}</span>}
      </div>
      <p className={`text-3xl font-bold ${cls}`}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
    </div>
  )
}

function SortTh<T extends string>({ label, field, sort, dir, onSort }: {
  label: string; field: T; sort: T; dir: SortDir; onSort: (f: T) => void
}) {
  const active = sort === field
  return (
    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-lra-navy select-none"
      onClick={() => onSort(field)}>
      <span className="flex items-center gap-1">{label}
        {active ? (dir === 'asc' ? <ChevronUp size={12} className="text-lra-navy" /> : <ChevronDown size={12} className="text-lra-navy" />)
                : <ChevronDown size={12} className="opacity-20" />}
      </span>
    </th>
  )
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 0) return <span className="text-xl">🥇</span>
  if (rank === 1) return <span className="text-xl">🥈</span>
  if (rank === 2) return <span className="text-xl">🥉</span>
  return <span className="text-sm font-bold text-gray-500">#{rank + 1}</span>
}

function CompBadge({ rate }: { rate: number }) {
  const cls = rate >= 90 ? 'bg-green-100 text-green-700' : rate >= 70 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
  return <span className={`badge ${cls} font-semibold`}>{rate}%</span>
}

function Delta({ a, b, inverse = false }: { a: number; b: number; inverse?: boolean }) {
  if (a === 0 && b === 0) return <span className="text-gray-400 text-xs">—</span>
  if (a === 0) return <span className="text-blue-500 text-xs">New</span>
  const pct  = (b - a) / a * 100
  const good = inverse ? pct < 0 : pct > 0
  const cls  = pct === 0 ? 'text-gray-400' : good ? 'text-green-600' : 'text-red-600'
  const Icon = pct === 0 ? Minus : good ? ChevronUp : ChevronDown
  return <span className={`text-xs flex items-center gap-0.5 font-medium ${cls}`}><Icon size={12} />{Math.abs(pct).toFixed(1)}%</span>
}

function Empty() {
  return (
    <div className="card p-12 text-center text-gray-400">
      <Trophy size={36} className="mx-auto mb-3 opacity-30" />
      <p className="font-medium">No scorecard data for this period</p>
      <p className="text-sm mt-1">Adjust the period selector above.</p>
    </div>
  )
}

function exportCSV(scores: TechScore[], label: string) {
  const rows = [
    ['Rank','Technician','Team','Score','Resolved','SLA %','Avg TAT (h)','Efficiency','Super Fast','Achievements'],
    ...scores.map((s, i) => [
      `${i+1}`, s.name, s.teamName, `${s.totalScore}`, `${s.resolved}`,
      `${s.slaRate}%`, s.avgTAT.toFixed(1), `${s.efficiency}`, `${s.superFastCount}`,
      s.achievements.join(' | '),
    ]),
  ]
  const csv  = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement('a')
  a.href = url; a.download = `scorecard-${label}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click(); URL.revokeObjectURL(url)
}

// ══════════════════════════════════════════════════════════════════════════════
// LEADERBOARD TAB
// ══════════════════════════════════════════════════════════════════════════════
function LeaderboardTab({ tickets, period }: { tickets: Ticket[]; period: ScorePeriod }) {
  const [lbPage, setLbPage] = useState(1)
  const [lbPageSize, setLbPageSize] = useState(10)
  const scores = useMemo(() => computeTechScores(tickets), [tickets])
  if (!scores.length) return <Empty />
  const pagedScores = scores.slice((lbPage-1)*lbPageSize, lbPage*lbPageSize)

  const totalPts    = scores.reduce((a, b) => a + b.totalScore, 0)
  const totalRes    = scores.reduce((a, b) => a + b.resolved, 0)
  const avgSLA      = scores.length ? Math.round(scores.reduce((a, b) => a + b.slaRate, 0) / scores.length) : 0
  const avgEff      = scores.length ? +(scores.reduce((a, b) => a + b.efficiency, 0) / scores.length).toFixed(1) : 0

  const priChartData = scores.map(s => ({
    name: s.name.split(' ')[0],
    Critical: Math.round(s.ptsByPriority.Critical),
    High:     Math.round(s.ptsByPriority.High),
    Medium:   Math.round(s.ptsByPriority.Medium),
    Low:      Math.round(s.ptsByPriority.Low),
    Total:    s.totalScore,
  }))

  const topPerformer = scores[0]

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Total Points Awarded" value={totalPts}  sub={`across ${scores.length} technicians`} icon={<Trophy size={18}/>}/>
        <KPI label="Avg SLA Compliance"   value={`${avgSLA}%`}
          cls={avgSLA>=90?'text-green-600':avgSLA>=70?'text-yellow-600':'text-red-600'} sub="team average" icon={<Target size={18}/>}/>
        <KPI label="Total Tickets Resolved" value={totalRes} sub="in this period" icon={<BarChart2 size={18}/>}/>
        <KPI label="Avg Points/Ticket"    value={avgEff}    sub="efficiency score" icon={<Zap size={18}/>}/>
      </div>

      {/* Top performer spotlight */}
      {topPerformer && (
        <div className="card p-5 border-2 border-lra-accent/50 bg-gradient-to-r from-yellow-50 to-white">
          <div className="flex items-center gap-4">
            <div className="text-4xl">🏆</div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Top Performer — {period}</p>
              <p className="text-xl font-bold text-gray-800">{topPerformer.name}</p>
              <p className="text-sm text-gray-500">{topPerformer.teamName}{topPerformer.isLead ? ' · Team Lead' : ''}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-4xl font-black text-lra-navy">{topPerformer.totalScore}</p>
              <p className="text-xs text-gray-400">points</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-green-600">{topPerformer.resolved}</p>
              <p className="text-xs text-gray-400">resolved</p>
            </div>
            <div className="text-right">
              <CompBadge rate={topPerformer.slaRate} />
              <p className="text-xs text-gray-400 mt-1">SLA rate</p>
            </div>
            <div className="flex flex-col gap-1 max-w-[160px]">
              {topPerformer.achievements.map(a => (
                <span key={a} className="text-xs badge bg-yellow-100 text-yellow-800 font-medium">{a}</span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Score bar chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Points by Technician — Breakdown by Priority</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={priChartData} barSize={28}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Critical" stackId="a" fill={PRI_COLOR.Critical} />
            <Bar dataKey="High"     stackId="a" fill={PRI_COLOR.High} />
            <Bar dataKey="Medium"   stackId="a" fill={PRI_COLOR.Medium} />
            <Bar dataKey="Low"      stackId="a" fill={PRI_COLOR.Low} radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* SLA & Efficiency charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance % by Technician</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={scores.map(s => ({ name: s.name.split(' ')[0], 'SLA %': s.slaRate }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v: number) => `${v}%`} />
              <Bar dataKey="SLA %" radius={[3, 3, 0, 0]}>
                {scores.map((s, i) => <Cell key={i} fill={s.slaRate >= 90 ? '#22c55e' : s.slaRate >= 70 ? '#f97316' : '#ef4444'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Points per Ticket (Efficiency)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={scores.map(s => ({ name: s.name.split(' ')[0], Efficiency: s.efficiency }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="Efficiency" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Full leaderboard table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <Trophy size={15} className="text-lra-accent" />
          <h3 className="text-sm font-semibold text-gray-700 capitalize">Leaderboard</h3>
          <button onClick={() => exportCSV(scores, period)} className="ml-auto btn-secondary text-xs flex items-center gap-1.5">
            <Download size={12} /> Export CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['Rank', 'Technician', 'Score', 'Resolved', 'SLA %', 'Avg TAT', 'Efficiency', '⚡ Super Fast', 'Achievements'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pagedScores.map((s, i) => { const rank=(lbPage-1)*lbPageSize+i; return (
                <tr key={s.techId} className={`hover:bg-gray-50 ${rank === 0 ? 'bg-yellow-50/40' : ''}`}>
                  <td className="px-4 py-3 w-14 text-center"><RankBadge rank={rank} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-lra-navy text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                        {s.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </div>
                      <div>
                        <div className="font-medium text-gray-800">{s.name}
                          {s.isLead && <span className="ml-1 badge bg-purple-100 text-purple-700 text-[10px]">Lead</span>}
                        </div>
                        <div className="text-xs text-gray-400">{s.teamName}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-xl font-black text-lra-navy">{s.totalScore}</div>
                    <div className="text-[10px] text-gray-400">{s.totalTickets} assigned</div>
                  </td>
                  <td className="px-4 py-3 text-green-700 font-semibold text-lg">{s.resolved}</td>
                  <td className="px-4 py-3"><CompBadge rate={s.slaRate} /></td>
                  <td className="px-4 py-3 text-gray-600">{s.avgTAT > 0 ? formatDuration(s.avgTAT) : '—'}</td>
                  <td className="px-4 py-3 font-semibold text-purple-700">{s.efficiency}</td>
                  <td className="px-4 py-3 text-blue-600 font-semibold">{s.superFastCount}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5">
                      {s.achievements.map(a => (
                        <span key={a} className="text-[10px] badge bg-yellow-50 text-yellow-700 font-medium whitespace-nowrap">{a}</span>
                      ))}
                      {!s.achievements.length && <span className="text-xs text-gray-300">—</span>}
                    </div>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
        <Pagination total={scores.length} page={lbPage} pageSize={lbPageSize} onPageChange={setLbPage} onPageSizeChange={s=>{setLbPageSize(s);setLbPage(1)}} className="px-4 py-3 border-t border-gray-100"/>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// TEAMS TAB
// ══════════════════════════════════════════════════════════════════════════════
type TeamSortKey = keyof TeamScore
function TeamsTab({ tickets }: { tickets: Ticket[] }) {
  const [sort, setSort] = useState<TeamSortKey>('totalScore')
  const [dir,  setDir]  = useState<SortDir>('desc')
  const rows = useMemo(() => computeTeamScores(tickets), [tickets])
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const av = a[sort] as number; const bv = b[sort] as number
    return dir === 'asc' ? av - bv : bv - av
  }), [rows, sort, dir])
  function onSort(f: TeamSortKey) { if (sort === f) setDir(d => d === 'asc' ? 'desc' : 'asc'); else { setSort(f); setDir('desc') } }

  const radarData = rows.map(team => ({
    name: team.teamName.replace(' Support', ''),
    Score:    team.totalScore,
    Resolved: team.totalResolved * 10,
    'SLA %':  team.slaRate,
  }))

  if (!rows.some(r => r.totalScore > 0)) return <Empty />
  return (
    <div className="space-y-5">
      {/* Team KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {rows.slice(0, 4).map((r, i) => (
          <div key={r.teamId} className="card p-5">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-3 h-3 rounded-full" style={{ background: TECH_PALETTE[i] }} />
              <p className="text-xs text-gray-500 font-semibold truncate">{r.teamName}</p>
            </div>
            <p className="text-3xl font-black text-lra-navy">{r.totalScore}</p>
            <p className="text-xs text-gray-400 mt-1">{r.totalResolved} resolved · <CompBadge rate={r.slaRate} /></p>
          </div>
        ))}
      </div>

      {/* Team comparison chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Team Score Comparison</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={rows.map((r, i) => ({ name: r.teamName.replace(' Support', ''), Score: r.totalScore, color: TECH_PALETTE[i] }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="Score" radius={[3, 3, 0, 0]}>
                {rows.map((_, i) => <Cell key={i} fill={TECH_PALETTE[i % TECH_PALETTE.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Team SLA Compliance</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={rows.map((r, i) => ({ name: r.teamName.replace(' Support', ''), 'SLA %': r.slaRate }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v: number) => `${v}%`} />
              <Bar dataKey="SLA %" radius={[3, 3, 0, 0]}>
                {rows.map((r, i) => <Cell key={i} fill={r.slaRate >= 90 ? '#22c55e' : r.slaRate >= 70 ? '#f97316' : '#ef4444'} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Avg score per tech & resolved */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Avg Score per Technician</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={rows.map(r => ({ name: r.teamName.replace(' Support', ''), Avg: r.avgScore }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="Avg" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Tickets Resolved by Team</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={rows.map(r => ({ name: r.teamName.replace(' Support', ''), value: r.totalResolved }))}
                cx="50%" cy="50%" outerRadius={80} dataKey="value"
                label={({ name, value }) => `${name}: ${value}`} labelLine={false}>
                {rows.map((_, i) => <Cell key={i} fill={TECH_PALETTE[i % TECH_PALETTE.length]} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Sortable table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Team Scorecard Detail</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Team</th>
                <SortTh label="Total Score"  field="totalScore"    sort={sort} dir={dir} onSort={onSort} />
                <SortTh label="Avg / Tech"   field="avgScore"      sort={sort} dir={dir} onSort={onSort} />
                <SortTh label="Resolved"     field="totalResolved" sort={sort} dir={dir} onSort={onSort} />
                <SortTh label="SLA %"        field="slaRate"       sort={sort} dir={dir} onSort={onSort} />
                <SortTh label="Breaches"     field="breaches"      sort={sort} dir={dir} onSort={onSort} />
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Top Performer</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Techs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map((r, i) => (
                <tr key={r.teamId} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-10 rounded-sm" style={{ background: TECH_PALETTE[teams.findIndex(t => t.id === r.teamId) % TECH_PALETTE.length] }} />
                      <div>
                        <div className="font-medium text-gray-800">{r.teamName}</div>
                        <div className="text-xs text-gray-400">{r.spec}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-2xl font-black text-lra-navy">{r.totalScore}</td>
                  <td className="px-4 py-3 font-semibold text-purple-700">{r.avgScore}</td>
                  <td className="px-4 py-3 text-green-700 font-semibold">{r.totalResolved}</td>
                  <td className="px-4 py-3"><CompBadge rate={r.slaRate} /></td>
                  <td className="px-4 py-3">{r.breaches > 0 ? <span className="badge bg-red-100 text-red-700">{r.breaches}</span> : <span className="text-green-600 text-xs">✓ 0</span>}</td>
                  <td className="px-4 py-3 text-sm font-medium text-gray-700">⭐ {r.topPerformer}</td>
                  <td className="px-4 py-3 text-gray-500">{r.techCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// INDIVIDUAL DETAIL TAB
// ══════════════════════════════════════════════════════════════════════════════
function IndividualTab({ tickets, allTickets }: { tickets: Ticket[]; allTickets: Ticket[] }) {
  const techs  = profiles.filter(p => p.role === 'technician' && p.is_active)
  const [techId, setTechId] = useState(techs[0]?.id ?? '')
  const [histPage, setHistPage] = useState(1)
  const [histPageSize, setHistPageSize] = useState(10)

  const myTickets  = useMemo(() => tickets.filter(t =>
    t.assigned_to === techId || (t.pipeline ?? []).some(s => s.assigned_to === techId)
  ), [tickets, techId])
  const myResolved = useMemo(() => myTickets.filter(t => t.status === 'Closed' || t.status === 'Resolved'), [myTickets])

  const score   = Math.round(myResolved.reduce((acc, t) => acc + ticketScore(t, techId), 0))
  const slaMet  = myResolved.filter(t => !isBreach(t, 'resolve')).length
  const slaRate = myResolved.length ? Math.round((slaMet / myResolved.length) * 100) : 100
  const avgTAT  = myResolved.length ? myResolved.reduce((a, t) => a + elapsedHours(t.created_at, t.updated_at), 0) / myResolved.length : 0
  const efficiency = myResolved.length ? +(score / myResolved.length).toFixed(1) : 0

  const priData = PRIORITIES.map(p => ({
    priority: p,
    resolved: myResolved.filter(t => t.priority === p).length,
    points:   Math.round(myResolved.filter(t => t.priority === p).reduce((acc, t) => acc + ticketScore(t, techId), 0)),
  }))

  const radarData = PRIORITIES.map(p => ({
    subject: p,
    value: myResolved.filter(t => t.priority === p).length,
  }))

  const ticketDetail = [...myResolved].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())

  const tech = techs.find(t => t.id === techId)

  return (
    <div className="space-y-5">
      {/* Tech selector */}
      <div className="card p-4 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <User size={15} className="text-gray-400" />
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Technician</span>
        </div>
        <select value={techId} onChange={e => setTechId(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:ring-2 focus:ring-lra-navy/20">
          {techs.map(t => <option key={t.id} value={t.id}>{fullName(t)}{t.is_team_lead ? ' (Lead)' : ''}</option>)}
        </select>
        {tech && (
          <span className="text-xs text-gray-400">
            Team: {(tech.team_ids ?? []).map(tid => teams.find(t => t.id === tid)?.name).filter(Boolean).join(', ') || '—'}
          </span>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Total Score"      value={score}            sub={`${myTickets.length} tickets assigned`}     icon={<Trophy size={18}/>}/>
        <KPI label="SLA Compliance"   value={`${slaRate}%`}
          cls={slaRate>=90?'text-green-600':slaRate>=70?'text-yellow-600':'text-red-600'}
          sub={`${slaMet}/${myResolved.length} within target`}                                                  icon={<Target size={18}/>}/>
        <KPI label="Avg Resolution"   value={avgTAT>0?formatDuration(avgTAT):'—'}  sub={`${myResolved.length} resolved`} icon={<TrendingUp size={18}/>}/>
        <KPI label="Efficiency"       value={efficiency}        sub="points per ticket"                          icon={<Zap size={18}/>}/>
      </div>

      {/* Additional stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Super Fast"       value={myResolved.filter(isSuperFast).length}      sub="resolved ≤ 50% of SLA" cls="text-blue-600"/>
        <KPI label="SLA Breaches"     value={myResolved.length - slaMet}
          cls={(myResolved.length-slaMet)>0?'text-red-600':'text-green-600'}             sub="resolution breaches"/>
        <KPI label="Critical Resolved" value={myResolved.filter(t=>t.priority==='Critical').length} sub="highest priority" cls="text-red-700"/>
        <KPI label="High Priority"    value={myResolved.filter(t=>t.priority==='High').length}       sub="resolved" cls="text-orange-600"/>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Points by Priority</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={priData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 12 }} allowDecimals={false} />
              <YAxis type="category" dataKey="priority" tick={{ fontSize: 12 }} width={60} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="resolved" name="Tickets" fill="#3b82f6" radius={[0, 2, 2, 0]} />
              <Bar dataKey="points"   name="Points"  fill="#1a237e" radius={[0, 2, 2, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Work Distribution (by Priority)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <RadarChart data={radarData} cx="50%" cy="50%" outerRadius={80}>
              <PolarGrid />
              <PolarAngleAxis dataKey="subject" tick={{ fontSize: 11 }} />
              <Radar name="Resolved" dataKey="value" stroke="#1a237e" fill="#1a237e" fillOpacity={0.3} />
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Score breakdown */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Score Breakdown by Priority</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {priData.map(p => (
            <div key={p.priority} className="rounded-xl p-4 text-center" style={{ background: PRI_COLOR[p.priority] + '18', border: `1px solid ${PRI_COLOR[p.priority]}33` }}>
              <div className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: PRI_COLOR[p.priority] }}>{p.priority}</div>
              <div className="text-2xl font-black" style={{ color: PRI_COLOR[p.priority] }}>{p.points}</div>
              <div className="text-xs text-gray-500 mt-1">pts · {p.resolved} tickets</div>
            </div>
          ))}
        </div>
      </div>

      {/* Ticket history */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Resolved Ticket History</h3></div>
        {!ticketDetail.length ? (
          <div className="p-8 text-center text-gray-400 text-sm">No resolved tickets in this period.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['#','Title','Priority','Closed','Elapsed','SLA Target','Points','Status'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ticketDetail.slice((histPage-1)*histPageSize, histPage*histPageSize).map(t => {
                  const pts     = ticketScore(t, techId)
                  const tat     = elapsedHours(t.created_at, t.updated_at)
                  const target  = getSLATargets(t).resolve
                  const breach  = tat > target
                  const sf      = isSuperFast(t)
                  return (
                    <tr key={t.id} className={breach ? 'bg-red-50/30' : sf ? 'bg-green-50/30' : ''}>
                      <td className="px-4 py-2 font-mono text-xs text-gray-500">#{t.id.slice(-4)}</td>
                      <td className="px-4 py-2 font-medium text-gray-800 max-w-xs truncate">{t.title}</td>
                      <td className="px-4 py-2"><span className={`badge ${t.priority==='Critical'?'bg-red-100 text-red-700':t.priority==='High'?'bg-orange-100 text-orange-700':t.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{t.priority}</span></td>
                      <td className="px-4 py-2 text-xs text-gray-500 whitespace-nowrap">{new Date(t.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</td>
                      <td className={`px-4 py-2 font-semibold text-xs ${breach?'text-red-600':sf?'text-green-600':'text-gray-700'}`}>{formatDuration(tat)}</td>
                      <td className="px-4 py-2 text-xs text-gray-500">{formatDuration(target)}</td>
                      <td className="px-4 py-2">
                        <span className={`font-bold ${sf?'text-green-600':breach?'text-red-500':'text-lra-navy'}`}>{pts.toFixed(1)}</span>
                        {sf && <span className="ml-1 text-[10px] badge bg-green-100 text-green-700">⚡ Fast</span>}
                      </td>
                      <td className="px-4 py-2">{breach?<span className="badge bg-red-100 text-red-700 text-xs">Breach</span>:sf?<span className="badge bg-green-100 text-green-700 text-xs">Super Fast</span>:<span className="badge bg-blue-50 text-blue-700 text-xs">Met</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {ticketDetail.length > histPageSize && (
              <Pagination total={ticketDetail.length} page={histPage} pageSize={histPageSize} onPageChange={setHistPage} onPageSizeChange={s=>{setHistPageSize(s);setHistPage(1)}} className="px-4 py-3 border-t border-gray-100"/>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// TRENDS TAB
// ══════════════════════════════════════════════════════════════════════════════
function TrendsTab({ allTickets, start, end, period, cStart, cEnd }: {
  allTickets: Ticket[]; start: Date; end: Date; period: ScorePeriod; cStart: string; cEnd: string
}) {
  const gran = granularity(period, cStart, cEnd)
  const { points, techNames } = useMemo(() => buildTrendData(allTickets, start, end, gran), [allTickets, start, end, gran])

  const teamTrend = useMemo(() => {
    const resolved = allTickets.filter(t => t.status === 'Closed' || t.status === 'Resolved')
    const result: Record<string, number | string>[] = []
    const d = gran === 'week' ? new Date(start) : new Date(start.getFullYear(), start.getMonth(), 1)
    while (d <= end) {
      const ws = new Date(d)
      const we = gran === 'week' ? new Date(d) : new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
      if (gran === 'week') we.setDate(we.getDate() + 6)
      const bucket: Record<string, number | string> = { label: ws.toLocaleDateString('en-US', gran === 'week' ? { month: 'short', day: 'numeric' } : { month: 'short', year: '2-digit' }) }
      teams.forEach(team => {
        const memberIds = teamMembers.filter(tm => tm.team_id === team.id).map(tm => tm.user_id)
        const myRes     = resolved.filter(t => memberIds.includes(t.assigned_to ?? '') && new Date(t.updated_at).getTime() >= ws.getTime() && new Date(t.updated_at).getTime() <= we.getTime())
        bucket[team.name.replace(' Support', '')] = Math.round(myRes.reduce((acc, t) => acc + ticketScore(t), 0))
      })
      result.push(bucket)
      if (gran === 'week') d.setDate(d.getDate() + 7); else d.setMonth(d.getMonth() + 1)
    }
    return result
  }, [allTickets, start, end, gran])

  if (!allTickets.length) return <Empty />
  return (
    <div className="space-y-5">
      {/* Individual score trends */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Score Trend — Top Technicians</h3>
        <p className="text-xs text-gray-400 mb-4">Points earned per {gran} (top 5 by total score in period)</p>
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={points}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {techNames.map((name, i) => (
              <Line key={name} type="monotone" dataKey={name} stroke={TECH_PALETTE[i % TECH_PALETTE.length]}
                strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Team score trends */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Score Trend — By Team</h3>
        <p className="text-xs text-gray-400 mb-4">Team total points per {gran}</p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={teamTrend}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {teams.map((team, i) => (
              <Bar key={team.id} dataKey={team.name.replace(' Support', '')} stackId="a"
                fill={TECH_PALETTE[i % TECH_PALETTE.length]} radius={i === teams.length - 1 ? [3, 3, 0, 0] : undefined} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// COMPARISON TAB
// ══════════════════════════════════════════════════════════════════════════════
function ComparisonTab({ allTickets }: { allTickets: Ticket[] }) {
  const [aP, setAP] = useState<ScorePeriod>('monthly')
  const [aCS, setACS] = useState(''); const [aCE, setACE] = useState('')
  const [bP, setBP] = useState<ScorePeriod>('monthly')
  const [bCS, setBCS] = useState(''); const [bCE, setBCE] = useState('')

  const { start: aStart, end: aEnd } = useMemo(() => getDateRange(aP, aCS, aCE), [aP, aCS, aCE])
  const { start: bStart, end: bEnd } = useMemo(() => {
    if (bP === 'monthly' && bCS === '') {
      const e = new Date(aStart); e.setDate(e.getDate() - 1); e.setHours(23, 59, 59, 999)
      const s = new Date(e); s.setDate(s.getDate() - 29); s.setHours(0, 0, 0, 0)
      return { start: s, end: e }
    }
    return getDateRange(bP, bCS, bCE)
  }, [bP, bCS, bCE, aStart])

  const aT = useMemo(() => filterPeriod(allTickets, aStart, aEnd), [allTickets, aStart, aEnd])
  const bT = useMemo(() => filterPeriod(allTickets, bStart, bEnd), [allTickets, bStart, bEnd])
  const aS = useMemo(() => computeTechScores(aT), [aT])
  const bS = useMemo(() => computeTechScores(bT), [bT])

  const aLabel = `${aStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${aEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
  const bLabel = `${bStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${bEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`

  const aTotals = { score: aS.reduce((a, b) => a + b.totalScore, 0), resolved: aS.reduce((a, b) => a + b.resolved, 0), avgSLA: aS.length ? Math.round(aS.reduce((a, b) => a + b.slaRate, 0) / aS.length) : 0 }
  const bTotals = { score: bS.reduce((a, b) => a + b.totalScore, 0), resolved: bS.reduce((a, b) => a + b.resolved, 0), avgSLA: bS.length ? Math.round(bS.reduce((a, b) => a + b.slaRate, 0) / bS.length) : 0 }

  const compData = aS.map(a => {
    const b = bS.find(x => x.techId === a.techId)
    return { name: a.name.split(' ')[0], A: a.totalScore, B: b?.totalScore ?? 0 }
  })

  const rankChange = aS.map((a, i) => {
    const bRank = bS.findIndex(x => x.techId === a.techId)
    const change = bRank === -1 ? null : bRank - i
    return { ...a, rank: i + 1, prevRank: bRank === -1 ? null : bRank + 1, change }
  })

  return (
    <div className="space-y-5">
      {/* Period selectors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-4 border-2 border-lra-navy/20">
          <h3 className="text-sm font-semibold text-lra-navy mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-lra-navy text-white text-xs flex items-center justify-center font-bold">A</span>
            Period A — Current
          </h3>
          <PeriodSel period={aP} onChange={setAP} cStart={aCS} cEnd={aCE} onCS={setACS} onCE={setACE} />
          <p className="text-xs text-gray-400 mt-2">{aLabel} · {aT.length} tickets</p>
        </div>
        <div className="card p-4 border-2 border-amber-200">
          <h3 className="text-sm font-semibold text-amber-700 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-400 text-gray-800 text-xs flex items-center justify-center font-bold">B</span>
            Period B — Comparison
          </h3>
          <PeriodSel period={bP} onChange={setBP} cStart={bCS} cEnd={bCE} onCS={setBCS} onCE={setBCE} />
          <p className="text-xs text-gray-400 mt-2">{bLabel} · {bT.length} tickets</p>
        </div>
      </div>

      {/* Total comparison KPIs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          { label: 'Total Points',    aV: aTotals.score,   bV: bTotals.score,   inv: false },
          { label: 'Tickets Resolved',aV: aTotals.resolved,bV: bTotals.resolved,inv: false },
          { label: 'Avg SLA Rate',    aV: aTotals.avgSLA,  bV: bTotals.avgSLA,  inv: false, suffix: '%' },
        ].map(c => (
          <div key={c.label} className="card p-5">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">{c.label}</p>
            <div className="flex items-end gap-5">
              <div><span className="text-xs font-bold text-lra-navy block">A</span>
                <div className="text-3xl font-black text-lra-navy">{c.aV}{c.suffix ?? ''}</div></div>
              <div><span className="text-xs font-bold text-amber-600 block">B</span>
                <div className="text-3xl font-black text-amber-600">{c.bV}{c.suffix ?? ''}</div></div>
              <div className="mb-1"><Delta a={c.aV} b={c.bV} inverse={c.inv} /></div>
            </div>
          </div>
        ))}
      </div>

      {/* Score comparison chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Score by Technician — A vs B</h3>
        <p className="text-xs text-gray-400 mb-4">
          <span className="font-semibold text-lra-navy">A:</span> {aLabel} &nbsp;·&nbsp;
          <span className="font-semibold text-amber-600">B:</span> {bLabel}
        </p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={compData} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="A" name={`A: ${aLabel}`} fill="#1a237e" radius={[3, 3, 0, 0]} />
            <Bar dataKey="B" name={`B: ${bLabel}`} fill="#d97706" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Ranking comparison table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Ranking & Score Comparison</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Rank (A)</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Technician</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-lra-navy uppercase tracking-wide">Score A</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-amber-600 uppercase tracking-wide">Score B</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Δ Score</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-lra-navy uppercase tracking-wide">SLA A</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-amber-600 uppercase tracking-wide">SLA B</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Rank Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rankChange.map(a => {
                const b = bS.find(x => x.techId === a.techId)
                return (
                  <tr key={a.techId} className="hover:bg-gray-50">
                    <td className="px-4 py-3"><RankBadge rank={a.rank - 1} /></td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-gray-800">{a.name}
                        {a.isLead && <span className="ml-1 badge bg-purple-100 text-purple-700 text-[10px]">Lead</span>}
                      </div>
                      <div className="text-xs text-gray-400">{a.teamName}</div>
                    </td>
                    <td className="px-4 py-3 text-xl font-black text-lra-navy">{a.totalScore}</td>
                    <td className="px-4 py-3 text-xl font-black text-amber-600">{b?.totalScore ?? '—'}</td>
                    <td className="px-4 py-3"><Delta a={b?.totalScore ?? 0} b={a.totalScore} /></td>
                    <td className="px-4 py-3"><CompBadge rate={a.slaRate} /></td>
                    <td className="px-4 py-3">{b ? <CompBadge rate={b.slaRate} /> : <span className="text-gray-400 text-xs">—</span>}</td>
                    <td className="px-4 py-3">
                      {a.change === null ? <span className="text-blue-500 text-xs">New</span>
                        : a.change < 0 ? <span className="text-green-600 text-xs flex items-center gap-0.5"><ChevronUp size={12} />+{Math.abs(a.change)}</span>
                        : a.change > 0 ? <span className="text-red-600 text-xs flex items-center gap-0.5"><ChevronDown size={12} />-{a.change}</span>
                        : <span className="text-gray-400 text-xs">—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOM REPORT TAB
// ══════════════════════════════════════════════════════════════════════════════
function CustomTab({ allTickets }: { allTickets: Ticket[] }) {
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo,   setDateTo]   = useState('')
  const [techF,    setTechF]    = useState('')
  const [priF,     setPriF]     = useState('')
  const [slaF,     setSlaF]     = useState<'all' | 'met' | 'breached'>('all')
  const [cPage, setCPage] = useState(1)
  const [cPageSize, setCPageSize] = useState(25)

  const techs = profiles.filter(p => p.role === 'technician' && p.is_active)

  const filtered = useMemo(() => {
    let r = allTickets.filter(t => t.status === 'Closed' || t.status === 'Resolved')
    if (dateFrom) r = r.filter(t => new Date(t.created_at).getTime() >= new Date(dateFrom + 'T00:00:00').getTime())
    if (dateTo)   r = r.filter(t => new Date(t.created_at).getTime() <= new Date(dateTo + 'T23:59:59').getTime())
    if (techF)    r = r.filter(t => t.assigned_to === techF)
    if (priF)     r = r.filter(t => t.priority === priF)
    if (slaF === 'met')     r = r.filter(t => !isBreach(t, 'resolve'))
    if (slaF === 'breached') r = r.filter(t => isBreach(t, 'resolve'))
    return r.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
  }, [allTickets, dateFrom, dateTo, techF, priF, slaF])

  const totPts    = Math.round(filtered.reduce((acc, t) => acc + ticketScore(t), 0))
  const sfCount   = filtered.filter(isSuperFast).length
  const breachCt  = filtered.filter(t => isBreach(t, 'resolve')).length
  const slaRate   = filtered.length ? Math.round(((filtered.length - breachCt) / filtered.length) * 100) : 100

  function doExport() {
    const rows = [
      ['#','Title','Priority','Technician','Team','Created','Closed','Elapsed (h)','SLA Target (h)','Points','SLA Status'],
      ...filtered.map(t => {
        const tech = getProfile(t.assigned_to ?? '')
        const team = teams.find(te => te.id === t.team_id)
        const tat  = elapsedHours(t.created_at, t.updated_at)
        const pts  = ticketScore(t)
        return [t.id.slice(-6), t.title, t.priority, tech ? fullName(tech) : '—', team?.name ?? '—',
          new Date(t.created_at).toLocaleDateString(), new Date(t.updated_at).toLocaleDateString(),
          tat.toFixed(1), getSLATargets(t).resolve, pts.toFixed(1),
          isBreach(t, 'resolve') ? 'Breached' : isSuperFast(t) ? 'Super Fast' : 'Met']
      }),
    ]
    const csv  = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url; a.download = `scorecard-custom-${new Date().toISOString().slice(0, 10)}.csv`
    a.click(); URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4"><Star size={15} className="text-gray-400" /><h3 className="text-sm font-semibold text-gray-700">Report Filters</h3></div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div><label className="label">From Date</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="input text-sm" /></div>
          <div><label className="label">To Date</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="input text-sm" /></div>
          <div><label className="label">Technician</label>
            <select value={techF} onChange={e => setTechF(e.target.value)} className="input text-sm">
              <option value="">All Technicians</option>
              {techs.map(t => <option key={t.id} value={t.id}>{fullName(t)}</option>)}
            </select></div>
          <div><label className="label">Priority</label>
            <select value={priF} onChange={e => setPriF(e.target.value)} className="input text-sm">
              <option value="">All Priorities</option>
              {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
            </select></div>
          <div><label className="label">SLA Status</label>
            <select value={slaF} onChange={e => setSlaF(e.target.value as typeof slaF)} className="input text-sm">
              <option value="all">All</option>
              <option value="met">SLA Met</option>
              <option value="breached">Breached</option>
            </select></div>
        </div>
        <div className="flex items-center gap-3 mt-3">
          <button onClick={() => { setDateFrom(''); setDateTo(''); setTechF(''); setPriF(''); setSlaF('all'); setCPage(1) }}
            className="btn-secondary text-xs">Clear Filters</button>
          <button onClick={doExport} className="btn-secondary text-xs flex items-center gap-1.5">
            <Download size={12} /> Export CSV
          </button>
          <span className="text-xs text-gray-400">{filtered.length} resolved ticket{filtered.length !== 1 ? 's' : ''} matched</span>
        </div>
      </div>

      {/* Quick stats */}
      {filtered.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="Total Points"    value={totPts}            sub={`${filtered.length} tickets`} icon={<Trophy size={18}/>}/>
          <KPI label="SLA Compliance"  value={`${slaRate}%`}
            cls={slaRate>=90?'text-green-600':slaRate>=70?'text-yellow-600':'text-red-600'} sub={`${breachCt} breached`}/>
          <KPI label="Super Fast"      value={sfCount}           sub="resolved ≤ 50% of SLA" cls="text-green-600"/>
          <KPI label="Avg Pts/Ticket"  value={filtered.length?+(totPts/filtered.length).toFixed(1):0} sub="efficiency"/>
        </div>
      )}

      {/* Results table */}
      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{['#','Title','Priority','Technician','Team','Closed','Elapsed','Target','Points','Status'].map(h => (
                <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-400 text-sm">No resolved tickets match the filters.</td></tr>
              ) : filtered.slice((cPage-1)*cPageSize, cPage*cPageSize).map(t => {
                const tech   = getProfile(t.assigned_to ?? '')
                const team   = teams.find(te => te.id === t.team_id)
                const tat    = elapsedHours(t.created_at, t.updated_at)
                const target = getSLATargets(t).resolve
                const pts    = ticketScore(t)
                const breach = tat > target
                const sf     = isSuperFast(t)
                return (
                  <tr key={t.id} className={breach ? 'bg-red-50/30' : sf ? 'bg-green-50/20' : ''}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500">#{t.id.slice(-4)}</td>
                    <td className="px-3 py-2 font-medium text-gray-800 max-w-[180px] truncate" title={t.title}>{t.title}</td>
                    <td className="px-3 py-2"><span className={`badge ${t.priority==='Critical'?'bg-red-100 text-red-700':t.priority==='High'?'bg-orange-100 text-orange-700':t.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{t.priority}</span></td>
                    <td className="px-3 py-2 text-xs font-medium text-gray-700">{tech ? fullName(tech) : '—'}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{team?.name.replace(' Support', '') ?? '—'}</td>
                    <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">{new Date(t.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'2-digit'})}</td>
                    <td className={`px-3 py-2 text-xs font-semibold ${breach?'text-red-600':sf?'text-green-600':'text-gray-700'}`}>{formatDuration(tat)}</td>
                    <td className="px-3 py-2 text-xs text-gray-400">{formatDuration(target)}</td>
                    <td className="px-3 py-2">
                      <span className={`font-bold ${sf?'text-green-600':breach?'text-red-500':'text-lra-navy'}`}>{pts.toFixed(1)}</span>
                    </td>
                    <td className="px-3 py-2">{breach?<span className="badge bg-red-100 text-red-700 text-xs">Breach</span>:sf?<span className="badge bg-green-100 text-green-700 text-xs">⚡ Fast</span>:<span className="badge bg-blue-50 text-blue-700 text-xs">Met</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {filtered.length > 0 && (
            <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-400 flex items-center gap-4">
              <span>{filtered.length} tickets · Total: <strong>{totPts} pts</strong></span>
              <button onClick={() => window.print()} className="text-lra-navy underline hover:no-underline">Print</button>
            </div>
          )}
          {filtered.length > cPageSize && (
            <Pagination total={filtered.length} page={cPage} pageSize={cPageSize} onPageChange={setCPage} onPageSizeChange={s=>{setCPageSize(s);setCPage(1)}} className="border-t border-gray-100"/>
          )}
        </div>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════════════════
export function Scorecards() {
  const { tickets }         = useTickets()
  const [tab, setTab]       = useState<ScoreView>('leaderboard')
  const [period, setPeriod] = useState<ScorePeriod>('monthly')
  const [cStart, setCStart] = useState('')
  const [cEnd,   setCEnd]   = useState('')

  const { start, end } = useMemo(() => getDateRange(period, cStart, cEnd), [period, cStart, cEnd])
  const filtered       = useMemo(() => filterPeriod(tickets, start, end), [tickets, start, end])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2"><Trophy size={22} className="text-lra-accent"/> Scorecards &amp; Performance</h1>
        <p className="text-sm text-gray-500 mt-0.5">Points-based technician and team performance tracking</p>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap
              ${tab === t.id ? 'bg-white shadow-sm text-lra-navy' : 'text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Period selector */}
      {tab !== 'comparison' && tab !== 'custom' && (
        <div className="card px-4 py-3">
          <PeriodSel period={period} onChange={setPeriod} cStart={cStart} cEnd={cEnd} onCS={setCStart} onCE={setCEnd} />
          {filtered.length > 0 && (
            <p className="text-xs text-gray-400 mt-2">
              {start.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} — {end.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} · <strong>{filtered.length}</strong> ticket{filtered.length !== 1 ? 's' : ''}
            </p>
          )}
        </div>
      )}

      {/* Scoring key */}
      {(tab === 'leaderboard' || tab === 'individual') && (
        <div className="card px-4 py-3 flex flex-wrap gap-4 text-xs text-gray-500">
          <span className="font-semibold text-gray-600">Scoring:</span>
          {PRIORITIES.map(p => (
            <span key={p} className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ background: PRI_COLOR[p] }} />
              {p}: <strong className="text-gray-700">{BASE_POINTS[p]} pts base</strong>
            </span>
          ))}
          <span className="text-gray-400">· ≤50% of SLA → ×1.5 &nbsp;· within SLA → ×1.0 &nbsp;· over SLA (breach) → ×0.7 (70% of allocated)</span>
        </div>
      )}

      {/* Tab content */}
      {tab === 'leaderboard' && <LeaderboardTab tickets={filtered} period={period} />}
      {tab === 'teams'       && <TeamsTab       tickets={filtered} />}
      {tab === 'individual'  && <IndividualTab  tickets={filtered} allTickets={tickets} />}
      {tab === 'trends'      && <TrendsTab      allTickets={tickets} start={start} end={end} period={period} cStart={cStart} cEnd={cEnd} />}
      {tab === 'comparison'  && <ComparisonTab  allTickets={tickets} />}
      {tab === 'custom'      && <CustomTab      allTickets={tickets} />}
    </div>
  )
}
