import { useMemo, useState } from 'react'
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, RadarChart,
  Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from 'recharts'
import {
  BarChart3, TrendingUp, Users, Clock, CheckCircle2,
  AlertTriangle, Download, Printer, Calendar,
  ArrowUpRight, ArrowDownRight, Minus,
  Filter, ChevronDown,
} from 'lucide-react'
import { Pagination } from '../components/ui/Pagination'
import { useTickets } from '../context/TicketContext'
import { teams, caseTypes, profiles } from '../data/mock'
import { isBreach, getSLATargets, ticketSLAHours, formatDate, calcScore, BASE_POINTS } from '../utils'
import type { Ticket, TicketPriority } from '../types'

// ── Types ──────────────────────────────────────────────────────────────────
type PeriodOption = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom'
type Tab = 'overview' | 'teams' | 'trends' | 'comparison' | 'casetypes' | 'custom'

const PERIOD_LABELS: Record<PeriodOption, string> = {
  weekly: 'This Week', biweekly: 'Last 2 Weeks', monthly: 'This Month',
  quarterly: 'This Quarter', semiannual: 'Last 6 Months', annual: 'This Year', custom: 'Custom Range',
}
const PERIOD_DAYS: Partial<Record<PeriodOption, number>> = {
  weekly: 7, biweekly: 14, monthly: 30, quarterly: 90, semiannual: 180, annual: 365,
}

const TEAM_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4']
const PRI_COLORS: Record<TicketPriority, string> = { Low: '#22c55e', Medium: '#f59e0b', High: '#f97316', Critical: '#ef4444' }
const STATUS_COLORS: Record<string, string> = {
  Open: '#3b82f6', Assigned: '#8b5cf6', 'In Progress': '#f59e0b',
  Pending: '#f97316', Resolved: '#22c55e', 'Awaiting Confirmation': '#14b8a6', Closed: '#6b7280',
}

// ── Helpers ────────────────────────────────────────────────────────────────
function getPeriodRange(p: PeriodOption, cs: string, ce: string): [Date, Date] {
  const end = new Date(); end.setHours(23, 59, 59, 999)
  if (p === 'custom' && cs && ce) {
    const s = new Date(cs); s.setHours(0, 0, 0, 0)
    const e = new Date(ce); e.setHours(23, 59, 59, 999)
    return [s, e]
  }
  const days = PERIOD_DAYS[p] ?? 30
  const start = new Date(end.getTime() - days * 86_400_000)
  start.setHours(0, 0, 0, 0)
  return [start, end]
}

function filterByRange(tickets: Ticket[], start: Date, end: Date) {
  return tickets.filter(t => {
    const d = new Date(t.created_at).getTime()
    return d >= start.getTime() && d <= end.getTime()
  })
}

function resolveTAT(t: Ticket): number {
  if (!t.updated_at) return 0
  const resolved = t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed'
  if (!resolved) return 0
  return (new Date(t.updated_at).getTime() - new Date(t.created_at).getTime()) / 3_600_000
}

interface KPIs {
  total: number; resolved: number; open: number; inProgress: number; pending: number
  breached: number; slaRate: number; avgTAT: number; critical: number
  submittedTrend: number // vs prior period %
  resolvedTrend: number
  slaRateTrend: number
}

function computeKPIs(curr: Ticket[], prev: Ticket[]): KPIs {
  const resolved = curr.filter(t => t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed')
  const open = curr.filter(t => ['Open', 'Submitted'].includes(t.status))
  const inProgress = curr.filter(t => t.status === 'In Progress' || t.status === 'Assigned')
  const pending = curr.filter(t => t.status === 'Pending')
  const breached = curr.filter(t => isBreach(t, 'resolve'))
  const eligible = curr.filter(t => t.status !== 'Submitted' && t.status !== 'Open')
  const slaRate = eligible.length ? Math.round(100 - (breached.length / eligible.length) * 100) : 100
  const tats = resolved.map(resolveTAT).filter(h => h > 0)
  const avgTAT = tats.length ? tats.reduce((a, b) => a + b, 0) / tats.length : 0

  const prevResolved = prev.filter(t => t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed')
  const prevEligible = prev.filter(t => t.status !== 'Submitted' && t.status !== 'Open')
  const prevBreached = prev.filter(t => isBreach(t, 'resolve'))
  const prevSlaRate = prevEligible.length ? Math.round(100 - (prevBreached.length / prevEligible.length) * 100) : 100

  function trendPct(curr: number, prev: number) {
    if (prev === 0) return curr > 0 ? 100 : 0
    return Math.round(((curr - prev) / prev) * 100)
  }

  return {
    total: curr.length, resolved: resolved.length, open: open.length,
    inProgress: inProgress.length, pending: pending.length,
    breached: breached.length, slaRate, avgTAT,
    critical: curr.filter(t => t.priority === 'Critical').length,
    submittedTrend: trendPct(curr.length, prev.length),
    resolvedTrend: trendPct(resolved.length, prevResolved.length),
    slaRateTrend: slaRate - prevSlaRate,
  }
}

interface TeamMetrics {
  id: string; name: string; specialization: string
  total: number; resolved: number; open: number; inProgress: number; pending: number
  breached: number; slaRate: number; avgTAT: number; score: number
  critical: number; high: number
}

function computeTeamMetrics(tickets: Ticket[]): TeamMetrics[] {
  return teams.map((team, i) => {
    const tix = tickets.filter(t => t.team_id === team.id)
    const resolved = tix.filter(t => t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed')
    const open = tix.filter(t => ['Open', 'Submitted'].includes(t.status))
    const inProgress = tix.filter(t => t.status === 'In Progress' || t.status === 'Assigned')
    const pending = tix.filter(t => t.status === 'Pending')
    const breached = tix.filter(t => isBreach(t, 'resolve'))
    const eligible = tix.filter(t => t.status !== 'Submitted' && t.status !== 'Open')
    const slaRate = eligible.length ? Math.round(100 - (breached.length / eligible.length) * 100) : 100
    const tats = resolved.map(resolveTAT).filter(h => h > 0)
    const avgTAT = tats.length ? tats.reduce((a, b) => a + b, 0) / tats.length : 0
    const score = resolved.reduce((acc, t) => {
      const bp = BASE_POINTS[t.priority]
      const target = getSLATargets(t).resolve
      const tat = resolveTAT(t) || ticketSLAHours(t)
      return acc + calcScore(bp, tat, target)
    }, 0)
    return {
      id: team.id, name: team.name, specialization: team.specialization,
      total: tix.length, resolved: resolved.length, open: open.length,
      inProgress: inProgress.length, pending: pending.length,
      breached: breached.length, slaRate, avgTAT: Math.round(avgTAT * 10) / 10, score: Math.round(score),
      critical: tix.filter(t => t.priority === 'Critical').length,
      high: tix.filter(t => t.priority === 'High').length,
    }
  }).filter(m => m.total > 0 || true)
}

interface CaseTypeMetrics {
  id: string; title: string; category: string; priority: TicketPriority
  total: number; resolved: number; breached: number; slaRate: number; avgTAT: number
}

function computeCaseTypeMetrics(tickets: Ticket[]): CaseTypeMetrics[] {
  return caseTypes.map(ct => {
    const tix = tickets.filter(t => t.case_type_id === ct.id)
    const resolved = tix.filter(t => t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed')
    const breached = tix.filter(t => isBreach(t, 'resolve'))
    const eligible = tix.filter(t => t.status !== 'Submitted' && t.status !== 'Open')
    const slaRate = eligible.length ? Math.round(100 - (breached.length / eligible.length) * 100) : 100
    const tats = resolved.map(resolveTAT).filter(h => h > 0)
    const avgTAT = tats.length ? tats.reduce((a, b) => a + b, 0) / tats.length : 0
    return {
      id: ct.id, title: ct.title, category: ct.category ?? 'General', priority: ct.priority,
      total: tix.length, resolved: resolved.length, breached: breached.length,
      slaRate, avgTAT: Math.round(avgTAT * 10) / 10,
    }
  }).filter(m => m.total > 0).sort((a, b) => b.total - a.total)
}

interface BucketData {
  label: string; submitted: number; resolved: number; breached: number; pending: number; open: number
}

function buildTrendBuckets(tickets: Ticket[], start: Date, end: Date, bucketDays: number): BucketData[] {
  const buckets: BucketData[] = []
  let cur = new Date(start)
  while (cur < end) {
    const bucketEnd = new Date(Math.min(cur.getTime() + bucketDays * 86_400_000, end.getTime()))
    const inBucket = tickets.filter(t => {
      const d = new Date(t.created_at).getTime()
      return d >= cur.getTime() && d < bucketEnd.getTime()
    })
    const resolved = inBucket.filter(t => t.status === 'Resolved' || t.status === 'Awaiting Confirmation' || t.status === 'Closed')
    const breached = inBucket.filter(t => isBreach(t, 'resolve'))
    const pending = inBucket.filter(t => t.status === 'Pending')
    const open = inBucket.filter(t => ['Open', 'Submitted'].includes(t.status))
    const label = formatDate(cur.toISOString()).replace(', 2026', '').replace(', 2025', '')
    buckets.push({ label, submitted: inBucket.length, resolved: resolved.length, breached: breached.length, pending: pending.length, open: open.length })
    cur = bucketEnd
  }
  return buckets
}

function getPriorPeriodRange(p: PeriodOption, cs: string, ce: string): [Date, Date] {
  const [start, end] = getPeriodRange(p, cs, ce)
  const span = end.getTime() - start.getTime()
  return [new Date(start.getTime() - span), new Date(end.getTime() - span)]
}

function formatH(h: number) {
  if (h < 1) return `${Math.round(h * 60)}m`
  if (h < 48) return `${h.toFixed(1)}h`
  return `${(h / 24).toFixed(1)}d`
}

function csvDownload(rows: (string | number)[][], filename: string) {
  const content = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([content], { type: 'text/csv' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click()
}

// ── Sub-components ──────────────────────────────────────────────────────────
function KpiCard({ label, value, sub, color, trend, fmt }: {
  label: string; value: number; sub?: string; color: string; trend?: number; fmt?: (v: number) => string
}) {
  const display = fmt ? fmt(value) : value.toLocaleString()
  return (
    <div className="card p-5">
      <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{label}</div>
      <div className={`text-3xl font-bold ${color} mb-1`}>{display}</div>
      {sub && <div className="text-xs text-gray-400">{sub}</div>}
      {trend !== undefined && (
        <div className={`flex items-center gap-1 text-xs mt-1 font-medium ${trend > 0 ? 'text-green-600' : trend < 0 ? 'text-red-500' : 'text-gray-400'}`}>
          {trend > 0 ? <ArrowUpRight size={12} /> : trend < 0 ? <ArrowDownRight size={12} /> : <Minus size={12} />}
          {Math.abs(trend)}% vs prior period
        </div>
      )}
    </div>
  )
}

function SlaBar({ rate }: { rate: number }) {
  const color = rate >= 90 ? 'bg-green-500' : rate >= 70 ? 'bg-amber-400' : 'bg-red-500'
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-100 rounded-full h-2">
        <div className={`${color} h-2 rounded-full transition-all`} style={{ width: `${rate}%` }} />
      </div>
      <span className={`text-xs font-semibold w-10 text-right ${rate >= 90 ? 'text-green-700' : rate >= 70 ? 'text-amber-700' : 'text-red-700'}`}>{rate}%</span>
    </div>
  )
}

// ── Main Component ──────────────────────────────────────────────────────────
export function DashboardReports() {
  const { tickets } = useTickets()
  const [tab, setTab] = useState<Tab>('overview')
  const [period, setPeriod] = useState<PeriodOption>('monthly')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<string>('all')

  // Comparison tab state
  const [cmp1, setCmp1] = useState<PeriodOption>('monthly')
  const [cmp2, setCmp2] = useState<PeriodOption>('quarterly')
  const [cmp1Cs, setCmp1Cs] = useState(''); const [cmp1Ce, setCmp1Ce] = useState('')
  const [cmp2Cs, setCmp2Cs] = useState(''); const [cmp2Ce, setCmp2Ce] = useState('')

  // Custom report state
  const [crStart, setCrStart] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10)
  })
  const [crEnd, setCrEnd] = useState(() => new Date().toISOString().slice(0, 10))
  const [crTeam, setCrTeam] = useState('all')
  const [crPriority, setCrPriority] = useState('all')
  const [crPage, setCrPage] = useState(1)
  const [crPageSize, setCrPageSize] = useState(25)

  // ── Derived data ───────────────────────────────────────────────────────
  const [start, end] = useMemo(() => getPeriodRange(period, customStart, customEnd), [period, customStart, customEnd])
  const [priorStart, priorEnd] = useMemo(() => getPriorPeriodRange(period, customStart, customEnd), [period, customStart, customEnd])

  const baseFiltered = useMemo(() => filterByRange(tickets, start, end), [tickets, start, end])
  const priorFiltered = useMemo(() => filterByRange(tickets, priorStart, priorEnd), [tickets, priorStart, priorEnd])

  const filtered = useMemo(() => {
    let r = baseFiltered
    if (teamFilter !== 'all') r = r.filter(t => t.team_id === teamFilter)
    if (priorityFilter !== 'all') r = r.filter(t => t.priority === priorityFilter as TicketPriority)
    return r
  }, [baseFiltered, teamFilter, priorityFilter])

  const kpis = useMemo(() => computeKPIs(filtered, priorFiltered), [filtered, priorFiltered])
  const teamMetrics = useMemo(() => computeTeamMetrics(filtered), [filtered])
  const caseTypeMetrics = useMemo(() => computeCaseTypeMetrics(filtered), [filtered])

  const bucketDays = period === 'annual' ? 30 : period === 'semiannual' ? 14 : 7
  const trendData = useMemo(() => buildTrendBuckets(filtered, start, end, bucketDays), [filtered, start, end, bucketDays])

  // Status distribution for pie
  const statusDistrib = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const t of filtered) counts[t.status] = (counts[t.status] ?? 0) + 1
    return Object.entries(counts).map(([name, value]) => ({ name, value, fill: STATUS_COLORS[name] ?? '#6b7280' }))
  }, [filtered])

  // Priority distribution for pie
  const priorityDistrib = useMemo(() => {
    const priorities: TicketPriority[] = ['Critical', 'High', 'Medium', 'Low']
    return priorities.map(p => ({ name: p, value: filtered.filter(t => t.priority === p).length, fill: PRI_COLORS[p] })).filter(d => d.value > 0)
  }, [filtered])

  // Team volume bar data
  const teamBarData = useMemo(() =>
    teamMetrics.map(m => ({ name: m.name.replace(' Support', ''), total: m.total, resolved: m.resolved, breached: m.breached })),
    [teamMetrics])

  // Comparison data
  const [cmp1Start, cmp1End] = useMemo(() => getPeriodRange(cmp1, cmp1Cs, cmp1Ce), [cmp1, cmp1Cs, cmp1Ce])
  const [cmp2Start, cmp2End] = useMemo(() => getPeriodRange(cmp2, cmp2Cs, cmp2Ce), [cmp2, cmp2Cs, cmp2Ce])
  const cmp1Tickets = useMemo(() => filterByRange(tickets, cmp1Start, cmp1End), [tickets, cmp1Start, cmp1End])
  const cmp2Tickets = useMemo(() => filterByRange(tickets, cmp2Start, cmp2End), [tickets, cmp2Start, cmp2End])
  const cmp1KPIs = useMemo(() => computeKPIs(cmp1Tickets, []), [cmp1Tickets])
  const cmp2KPIs = useMemo(() => computeKPIs(cmp2Tickets, []), [cmp2Tickets])
  const cmp1Teams = useMemo(() => computeTeamMetrics(cmp1Tickets), [cmp1Tickets])
  const cmp2Teams = useMemo(() => computeTeamMetrics(cmp2Tickets), [cmp2Tickets])

  const comparisonBarData = useMemo(() =>
    teams.map(team => {
      const a = cmp1Teams.find(m => m.id === team.id)
      const b = cmp2Teams.find(m => m.id === team.id)
      return { name: team.name.replace(' Support', ''), period1: a?.total ?? 0, period2: b?.total ?? 0 }
    }),
    [cmp1Teams, cmp2Teams])

  // Custom report
  const crFiltered = useMemo(() => {
    const s = new Date(crStart); s.setHours(0, 0, 0, 0)
    const e = new Date(crEnd); e.setHours(23, 59, 59, 999)
    let r = filterByRange(tickets, s, e)
    if (crTeam !== 'all') r = r.filter(t => t.team_id === crTeam)
    if (crPriority !== 'all') r = r.filter(t => t.priority === crPriority as TicketPriority)
    return r
  }, [tickets, crStart, crEnd, crTeam, crPriority])
  const crKPIs = useMemo(() => computeKPIs(crFiltered, []), [crFiltered])
  const crTeamMetrics = useMemo(() => computeTeamMetrics(crFiltered), [crFiltered])
  const crCaseTypes = useMemo(() => computeCaseTypeMetrics(crFiltered), [crFiltered])

  // Backlog aging buckets
  const agingData = useMemo(() => {
    const active = filtered.filter(t => !['Resolved', 'Awaiting Confirmation', 'Closed'].includes(t.status))
    const now = Date.now()
    const buckets = [
      { label: '0–1 day', min: 0, max: 1, count: 0 },
      { label: '2–3 days', min: 1, max: 3, count: 0 },
      { label: '4–7 days', min: 3, max: 7, count: 0 },
      { label: '8–14 days', min: 7, max: 14, count: 0 },
      { label: '>14 days', min: 14, max: Infinity, count: 0 },
    ]
    for (const t of active) {
      const days = (now - new Date(t.created_at).getTime()) / 86_400_000
      const b = buckets.find(bk => days >= bk.min && days < bk.max)
      if (b) b.count++
    }
    return buckets
  }, [filtered])

  // Export handlers
  function exportTeamCSV() {
    const rows: (string | number)[][] = [
      ['Team', 'Specialization', 'Total', 'Resolved', 'Open', 'In Progress', 'Pending', 'Breached', 'SLA Compliance %', 'Avg TAT', 'Score'],
      ...teamMetrics.map(m => [m.name, m.specialization, m.total, m.resolved, m.open, m.inProgress, m.pending, m.breached, m.slaRate, formatH(m.avgTAT), m.score]),
    ]
    csvDownload(rows, `team-report-${period}-${new Date().toISOString().slice(0, 10)}.csv`)
  }

  function exportCustomCSV() {
    const rows: (string | number)[][] = [
      ['Ticket ID', 'Title', 'Status', 'Priority', 'Team', 'Created', 'Updated', 'SLA Breach', 'TAT Hours'],
      ...crFiltered.map(t => {
        const team = teams.find(tm => tm.id === t.team_id)
        return [t.id, t.title, t.status, t.priority, team?.name ?? 'Unrouted', formatDate(t.created_at), t.updated_at ? formatDate(t.updated_at) : '', isBreach(t, 'resolve') ? 'Yes' : 'No', resolveTAT(t).toFixed(1)]
      }),
    ]
    csvDownload(rows, `custom-report-${crStart}-to-${crEnd}.csv`)
  }

  const TABS: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Overview', icon: <BarChart3 size={15} /> },
    { key: 'teams', label: 'Teams', icon: <Users size={15} /> },
    { key: 'trends', label: 'Trends', icon: <TrendingUp size={15} /> },
    { key: 'comparison', label: 'Period Comparison', icon: <Calendar size={15} /> },
    { key: 'casetypes', label: 'Case Types', icon: <Filter size={15} /> },
    { key: 'custom', label: 'Custom Report', icon: <ChevronDown size={15} /> },
  ]

  return (
    <div className="space-y-5">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Dashboard Reports</h1>
          <p className="text-sm text-gray-500">Management analytics · ticket volume, team performance, SLA &amp; trends</p>
        </div>
        <button onClick={() => window.print()} className="btn-secondary flex items-center gap-2 text-xs">
          <Printer size={14} /> Print
        </button>
      </div>

      {/* ── Global controls (not shown for Comparison / Custom tabs) ──────── */}
      {tab !== 'comparison' && tab !== 'custom' && (
        <div className="card p-4 flex flex-wrap gap-3 items-end">
          <div>
            <label className="label">Period</label>
            <select value={period} onChange={e => setPeriod(e.target.value as PeriodOption)} className="input w-44">
              {(Object.entries(PERIOD_LABELS) as [PeriodOption, string][]).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          {period === 'custom' && (
            <>
              <div>
                <label className="label">Start</label>
                <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} className="input w-36" />
              </div>
              <div>
                <label className="label">End</label>
                <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} className="input w-36" />
              </div>
            </>
          )}
          <div>
            <label className="label">Team</label>
            <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} className="input w-44">
              <option value="all">All Teams</option>
              {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className="input w-32">
              <option value="all">All</option>
              {(['Critical', 'High', 'Medium', 'Low'] as TicketPriority[]).map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="text-xs text-gray-400 self-end pb-2">
            {formatDate(start.toISOString())} – {formatDate(end.toISOString())} · <strong>{filtered.length}</strong> tickets
          </div>
        </div>
      )}

      {/* ── Tabs ─────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 border-b border-gray-200 overflow-x-auto">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${tab === t.key ? 'border-lra-navy text-lra-navy' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Overview                                                     */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'overview' && (
        <div className="space-y-5">

          {/* KPI strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="col-span-2"><KpiCard label="Total Tickets" value={kpis.total} color="text-gray-800" trend={kpis.submittedTrend} sub={`Prior: ${priorFiltered.length}`} /></div>
            <div className="col-span-2"><KpiCard label="Resolved / Closed" value={kpis.resolved} color="text-green-600" trend={kpis.resolvedTrend} sub={`${kpis.total ? Math.round(kpis.resolved/kpis.total*100) : 0}% resolution rate`} /></div>
            <div className="col-span-2"><KpiCard label="SLA Compliance" value={kpis.slaRate} color={kpis.slaRate >= 90 ? 'text-green-600' : kpis.slaRate >= 70 ? 'text-amber-600' : 'text-red-600'} trend={kpis.slaRateTrend} fmt={v => `${v}%`} sub={`${kpis.breached} breach${kpis.breached !== 1 ? 'es' : ''}`} /></div>
            <div className="col-span-2"><KpiCard label="Avg Resolution Time" value={kpis.avgTAT} color="text-blue-600" fmt={formatH} sub="resolved tickets" /></div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="card p-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{kpis.open}</div>
              <div className="text-xs text-gray-500 mt-0.5">Open / Backlog</div>
            </div>
            <div className="card p-4 text-center">
              <div className="text-2xl font-bold text-amber-600">{kpis.inProgress}</div>
              <div className="text-xs text-gray-500 mt-0.5">In Progress / Assigned</div>
            </div>
            <div className="card p-4 text-center">
              <div className="text-2xl font-bold text-orange-500">{kpis.pending}</div>
              <div className="text-xs text-gray-500 mt-0.5">Pending (SLA Paused)</div>
            </div>
            <div className="card p-4 text-center">
              <div className="text-2xl font-bold text-red-600">{kpis.critical}</div>
              <div className="text-xs text-gray-500 mt-0.5">Critical Priority</div>
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* Status pie */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Status Distribution</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={statusDistrib} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({ name, percent }) => `${name} ${Math.round(percent * 100)}%`} labelLine={false}>
                    {statusDistrib.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 grid grid-cols-2 gap-1">
                {statusDistrib.map(d => (
                  <div key={d.name} className="flex items-center gap-1.5 text-xs text-gray-600">
                    <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: d.fill }} />
                    <span className="truncate">{d.name}</span>
                    <span className="ml-auto font-semibold">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Priority pie */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Priority Breakdown</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={priorityDistrib} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3} label={({ name, value }) => `${name}: ${value}`}>
                    {priorityDistrib.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="mt-2 flex justify-center gap-4">
                {priorityDistrib.map(d => (
                  <div key={d.name} className="flex items-center gap-1 text-xs">
                    <div className="w-2.5 h-2.5 rounded-sm" style={{ background: d.fill }} />
                    <span className="text-gray-600">{d.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Backlog aging */}
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">Backlog Aging</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={agingData} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Open Tickets" />
                </BarChart>
              </ResponsiveContainer>
              <div className="text-xs text-gray-400 text-center mt-1">Active (non-resolved) tickets by age</div>
            </div>
          </div>

          {/* Team summary table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">Team Summary</h3>
              <button onClick={exportTeamCSV} className="btn-secondary text-xs flex items-center gap-1.5"><Download size={12} /> Export CSV</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Team</th>
                    <th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Resolved</th>
                    <th className="text-right px-4 py-3">Open</th>
                    <th className="text-right px-4 py-3">Breached</th>
                    <th className="px-4 py-3">SLA %</th>
                    <th className="text-right px-4 py-3">Avg TAT</th>
                    <th className="text-right px-4 py-3">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {teamMetrics.map((m, i) => (
                    <tr key={m.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-sm" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                          <div>
                            <div className="font-medium text-gray-800">{m.name}</div>
                            <div className="text-xs text-gray-400">{m.specialization}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{m.total}</td>
                      <td className="px-4 py-3 text-right text-green-600 font-medium">{m.resolved}</td>
                      <td className="px-4 py-3 text-right text-blue-600">{m.open}</td>
                      <td className="px-4 py-3 text-right text-red-500">{m.breached}</td>
                      <td className="px-4 py-3 w-36"><SlaBar rate={m.slaRate} /></td>
                      <td className="px-4 py-3 text-right text-gray-600">{m.avgTAT > 0 ? formatH(m.avgTAT) : '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-indigo-600">{m.score}</td>
                    </tr>
                  ))}
                  {teamMetrics.length === 0 && (
                    <tr><td colSpan={8} className="px-5 py-8 text-center text-gray-400">No tickets in this period</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Teams                                                        */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'teams' && (
        <div className="space-y-5">

          {/* Volume bar chart */}
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-gray-700">Ticket Volume by Team</h3>
              <button onClick={exportTeamCSV} className="btn-secondary text-xs flex items-center gap-1.5"><Download size={12} /> CSV</button>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={teamBarData} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" fill="#3b82f6" name="Total Submitted" radius={[4, 4, 0, 0]} />
                <Bar dataKey="resolved" fill="#22c55e" name="Resolved" radius={[4, 4, 0, 0]} />
                <Bar dataKey="breached" fill="#ef4444" name="SLA Breach" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* SLA compliance by team */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance by Team</h3>
            <div className="space-y-3">
              {teamMetrics.map((m, i) => (
                <div key={m.id}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-sm" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                      <span className="font-medium text-gray-700">{m.name}</span>
                    </div>
                    <span className="text-xs text-gray-500">{m.resolved} resolved · {m.breached} breach</span>
                  </div>
                  <SlaBar rate={m.slaRate} />
                </div>
              ))}
            </div>
          </div>

          {/* Individual team deep-dive cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {teamMetrics.map((m, i) => {
              const teamTickets = filtered.filter(t => t.team_id === m.id)
              const priBreakdown = (['Critical', 'High', 'Medium', 'Low'] as TicketPriority[]).map(p => ({
                name: p, value: teamTickets.filter(t => t.priority === p).length, fill: PRI_COLORS[p],
              })).filter(d => d.value > 0)
              const resRate = m.total ? Math.round(m.resolved / m.total * 100) : 0
              return (
                <div key={m.id} className="card p-5">
                  <div className="flex items-start justify-between mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 rounded" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                        <h4 className="font-semibold text-gray-800">{m.name}</h4>
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">{m.specialization}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-gray-800">{m.total}</div>
                      <div className="text-xs text-gray-400">tickets</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-2 mb-4">
                    {[
                      { label: 'Resolved', value: m.resolved, color: 'text-green-600' },
                      { label: 'Open', value: m.open, color: 'text-blue-600' },
                      { label: 'In Progress', value: m.inProgress, color: 'text-amber-600' },
                      { label: 'Pending', value: m.pending, color: 'text-orange-500' },
                    ].map(c => (
                      <div key={c.label} className="text-center bg-gray-50 rounded-lg py-2">
                        <div className={`text-lg font-bold ${c.color}`}>{c.value}</div>
                        <div className="text-[10px] text-gray-500">{c.label}</div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 text-xs text-gray-600">
                    <div className="flex justify-between"><span>Resolution rate</span><strong>{resRate}%</strong></div>
                    <div className="flex justify-between items-center">
                      <span>SLA compliance</span>
                      <span className={`font-semibold ${m.slaRate >= 90 ? 'text-green-600' : m.slaRate >= 70 ? 'text-amber-600' : 'text-red-600'}`}>{m.slaRate}%</span>
                    </div>
                    <div className="flex justify-between"><span>Avg TAT</span><strong>{m.avgTAT > 0 ? formatH(m.avgTAT) : '—'}</strong></div>
                    <div className="flex justify-between"><span>Critical tickets</span><strong className="text-red-600">{m.critical}</strong></div>
                    <div className="flex justify-between"><span>Performance score</span><strong className="text-indigo-600">{m.score} pts</strong></div>
                  </div>
                  {priBreakdown.length > 0 && (
                    <div className="mt-3 flex gap-1">
                      {priBreakdown.map(d => (
                        <div key={d.name} style={{ flex: d.value, background: d.fill, opacity: 0.8 }} className="h-2 rounded-full" title={`${d.name}: ${d.value}`} />
                      ))}
                    </div>
                  )}
                  <div className="flex gap-3 mt-1">
                    {priBreakdown.map(d => (
                      <div key={d.name} className="flex items-center gap-1 text-[10px] text-gray-500">
                        <div className="w-2 h-2 rounded-sm" style={{ background: d.fill }} /> {d.name} {d.value}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Radar chart: team multi-metric */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Team Performance Radar</h3>
            <ResponsiveContainer width="100%" height={320}>
              <RadarChart data={[
                { metric: 'Volume', ...Object.fromEntries(teamMetrics.map(m => [m.name.replace(' Support',''), Math.min(100, m.total * 5)])) },
                { metric: 'Resolved', ...Object.fromEntries(teamMetrics.map(m => [m.name.replace(' Support',''), m.total ? Math.round(m.resolved / m.total * 100) : 0])) },
                { metric: 'SLA %', ...Object.fromEntries(teamMetrics.map(m => [m.name.replace(' Support',''), m.slaRate])) },
                { metric: 'Score', ...Object.fromEntries(teamMetrics.map(m => [m.name.replace(' Support',''), Math.min(100, m.score)])) },
                { metric: 'Critical', ...Object.fromEntries(teamMetrics.map(m => [m.name.replace(' Support',''), 100 - Math.min(100, m.critical * 20)])) },
              ]}>
                <PolarGrid />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                {teamMetrics.map((m, i) => (
                  <Radar key={m.id} name={m.name.replace(' Support','')} dataKey={m.name.replace(' Support','')}
                    stroke={TEAM_COLORS[i % TEAM_COLORS.length]} fill={TEAM_COLORS[i % TEAM_COLORS.length]} fillOpacity={0.1} />
                ))}
                <Legend />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Trends                                                       */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'trends' && (
        <div className="space-y-5">

          {/* Volume & resolution trend */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">
              Ticket Volume &amp; Resolution Trend
              <span className="ml-2 text-xs font-normal text-gray-400">({period === 'annual' ? 'monthly' : period === 'semiannual' ? 'bi-weekly' : 'weekly'} buckets)</span>
            </h3>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={trendData} margin={{ left: -10 }}>
                <defs>
                  <linearGradient id="gSubmitted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="submitted" name="Submitted" stroke="#3b82f6" fill="url(#gSubmitted)" strokeWidth={2} />
                <Area type="monotone" dataKey="resolved" name="Resolved" stroke="#22c55e" fill="url(#gResolved)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* SLA breach trend */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Breach &amp; Pending Trend</h3>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendData} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="breached" name="SLA Breach" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="pending" name="Pending" stroke="#f97316" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="4 2" />
                <Line type="monotone" dataKey="open" name="Open" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} strokeDasharray="2 2" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Team trend bars */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Volume per Team over Time</h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={trendData} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="submitted" name="Submitted" fill="#3b82f6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#22c55e" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Summary numbers beneath */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Peak Submitted (single period)', value: Math.max(0, ...trendData.map(d => d.submitted)), color: 'text-blue-700' },
              { label: 'Peak Resolved (single period)', value: Math.max(0, ...trendData.map(d => d.resolved)), color: 'text-green-700' },
              { label: 'Peak Breached (single period)', value: Math.max(0, ...trendData.map(d => d.breached)), color: 'text-red-700' },
              { label: 'Avg Submitted per Period', value: trendData.length ? Math.round(trendData.reduce((a, d) => a + d.submitted, 0) / trendData.length) : 0, color: 'text-gray-700' },
            ].map(c => (
              <div key={c.label} className="card p-4 text-center">
                <div className={`text-2xl font-bold ${c.color}`}>{c.value}</div>
                <div className="text-xs text-gray-500 mt-1">{c.label}</div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Period Comparison                                            */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'comparison' && (
        <div className="space-y-5">

          {/* Period selectors */}
          <div className="card p-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { label: 'Period A', period: cmp1, setPeriod: setCmp1, cs: cmp1Cs, setCs: setCmp1Cs, ce: cmp1Ce, setCe: setCmp1Ce, color: '#3b82f6' },
              { label: 'Period B', period: cmp2, setPeriod: setCmp2, cs: cmp2Cs, setCs: setCmp2Cs, ce: cmp2Ce, setCe: setCmp2Ce, color: '#8b5cf6' },
            ].map(p => (
              <div key={p.label}>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-3 h-3 rounded-sm" style={{ background: p.color }} />
                  <span className="text-sm font-semibold text-gray-700">{p.label}</span>
                </div>
                <div className="flex flex-wrap gap-3">
                  <div>
                    <label className="label">Period</label>
                    <select value={p.period} onChange={e => p.setPeriod(e.target.value as PeriodOption)} className="input w-40">
                      {(Object.entries(PERIOD_LABELS) as [PeriodOption, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  {p.period === 'custom' && (
                    <>
                      <div><label className="label">Start</label><input type="date" value={p.cs} onChange={e => p.setCs(e.target.value)} className="input w-32" /></div>
                      <div><label className="label">End</label><input type="date" value={p.ce} onChange={e => p.setCe(e.target.value)} className="input w-32" /></div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* KPI comparison grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              { label: 'Total Submitted', a: cmp1KPIs.total, b: cmp2KPIs.total },
              { label: 'Resolved', a: cmp1KPIs.resolved, b: cmp2KPIs.resolved },
              { label: 'Open / Backlog', a: cmp1KPIs.open, b: cmp2KPIs.open },
              { label: 'SLA Compliance %', a: cmp1KPIs.slaRate, b: cmp2KPIs.slaRate },
              { label: 'SLA Breaches', a: cmp1KPIs.breached, b: cmp2KPIs.breached },
              { label: 'Critical Tickets', a: cmp1KPIs.critical, b: cmp2KPIs.critical },
            ].map(row => {
              const better = row.label.includes('Breach') || row.label.includes('Open') || row.label.includes('Critical')
                ? row.a < row.b ? 'a' : row.b < row.a ? 'b' : 'eq'
                : row.a > row.b ? 'a' : row.b > row.a ? 'b' : 'eq'
              return (
                <div key={row.label} className="card p-4">
                  <div className="text-xs font-semibold text-gray-500 mb-3">{row.label}</div>
                  <div className="flex items-end gap-4">
                    <div className="flex-1">
                      <div className="text-2xl font-bold" style={{ color: '#3b82f6' }}>{row.a}{row.label.includes('%') ? '%' : ''}</div>
                      <div className="text-xs text-gray-500 mt-0.5">Period A · {PERIOD_LABELS[cmp1]}</div>
                    </div>
                    <div className="text-gray-300 text-xl">vs</div>
                    <div className="flex-1 text-right">
                      <div className="text-2xl font-bold" style={{ color: '#8b5cf6' }}>{row.b}{row.label.includes('%') ? '%' : ''}</div>
                      <div className="text-xs text-gray-500 mt-0.5">Period B · {PERIOD_LABELS[cmp2]}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2 h-2">
                    <div className="rounded-l-full" style={{ background: '#3b82f6', flex: row.a + 1, opacity: better === 'a' ? 1 : 0.4 }} />
                    <div className="rounded-r-full" style={{ background: '#8b5cf6', flex: row.b + 1, opacity: better === 'b' ? 1 : 0.4 }} />
                  </div>
                  {better !== 'eq' && (
                    <div className="text-[10px] text-gray-400 mt-1">
                      Period {better.toUpperCase()} performed better
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Team comparison bar */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Ticket Volume per Team — Period A vs B</h3>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={comparisonBarData} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="period1" name={`Period A (${PERIOD_LABELS[cmp1]})`} fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="period2" name={`Period B (${PERIOD_LABELS[cmp2]})`} fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Team comparison table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-700">Team Metrics — Side-by-Side</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Team</th>
                    <th className="text-right px-3 py-3" style={{ color: '#3b82f6' }}>A Total</th>
                    <th className="text-right px-3 py-3" style={{ color: '#8b5cf6' }}>B Total</th>
                    <th className="text-right px-3 py-3" style={{ color: '#3b82f6' }}>A SLA%</th>
                    <th className="text-right px-3 py-3" style={{ color: '#8b5cf6' }}>B SLA%</th>
                    <th className="text-right px-3 py-3" style={{ color: '#3b82f6' }}>A Breach</th>
                    <th className="text-right px-3 py-3" style={{ color: '#8b5cf6' }}>B Breach</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {teams.map(team => {
                    const a = cmp1Teams.find(m => m.id === team.id)
                    const b = cmp2Teams.find(m => m.id === team.id)
                    return (
                      <tr key={team.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3 font-medium text-gray-800">{team.name}</td>
                        <td className="px-3 py-3 text-right font-semibold" style={{ color: '#3b82f6' }}>{a?.total ?? 0}</td>
                        <td className="px-3 py-3 text-right font-semibold" style={{ color: '#8b5cf6' }}>{b?.total ?? 0}</td>
                        <td className="px-3 py-3 text-right">{a?.slaRate ?? '—'}%</td>
                        <td className="px-3 py-3 text-right">{b?.slaRate ?? '—'}%</td>
                        <td className="px-3 py-3 text-right text-red-500">{a?.breached ?? 0}</td>
                        <td className="px-3 py-3 text-right text-red-500">{b?.breached ?? 0}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Case Types                                                   */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'casetypes' && (
        <div className="space-y-5">

          {/* Volume bar */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">Ticket Volume by Case Type</h3>
            <ResponsiveContainer width="100%" height={Math.max(240, caseTypeMetrics.length * 36)}>
              <BarChart data={caseTypeMetrics} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10 }} allowDecimals={false} />
                <YAxis type="category" dataKey="title" tick={{ fontSize: 10 }} width={140} />
                <Tooltip />
                <Legend />
                <Bar dataKey="total" name="Total" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                <Bar dataKey="resolved" name="Resolved" fill="#22c55e" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* SLA compliance by case type */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance by Case Type</h3>
            <div className="space-y-3">
              {caseTypeMetrics.map(ct => (
                <div key={ct.id}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="font-medium text-gray-700 truncate max-w-[55%]">{ct.title}</span>
                    <span className="text-xs text-gray-400 ml-2 shrink-0">{ct.total} tickets · {ct.breached} breach</span>
                  </div>
                  <SlaBar rate={ct.slaRate} />
                </div>
              ))}
              {caseTypeMetrics.length === 0 && <p className="text-sm text-gray-400">No data for this period.</p>}
            </div>
          </div>

          {/* Case type table */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">Case Type Detail</h3>
              <button onClick={() => {
                const rows: (string|number)[][] = [
                  ['Case Type', 'Category', 'Priority', 'Total', 'Resolved', 'Breached', 'SLA %', 'Avg TAT'],
                  ...caseTypeMetrics.map(c => [c.title, c.category, c.priority, c.total, c.resolved, c.breached, c.slaRate, formatH(c.avgTAT)])
                ]
                csvDownload(rows, `casetype-report-${period}-${new Date().toISOString().slice(0,10)}.csv`)
              }} className="btn-secondary text-xs flex items-center gap-1.5"><Download size={12} /> CSV</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Case Type</th>
                    <th className="text-left px-4 py-3">Category</th>
                    <th className="text-left px-4 py-3">Priority</th>
                    <th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Resolved</th>
                    <th className="text-right px-4 py-3">Breached</th>
                    <th className="px-4 py-3">SLA %</th>
                    <th className="text-right px-4 py-3">Avg TAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {caseTypeMetrics.map(ct => (
                    <tr key={ct.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-3 font-medium text-gray-800">{ct.title}</td>
                      <td className="px-4 py-3 text-gray-500">{ct.category}</td>
                      <td className="px-4 py-3">
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: PRI_COLORS[ct.priority] + '22', color: PRI_COLORS[ct.priority] }}>{ct.priority}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{ct.total}</td>
                      <td className="px-4 py-3 text-right text-green-600">{ct.resolved}</td>
                      <td className="px-4 py-3 text-right text-red-500">{ct.breached}</td>
                      <td className="px-4 py-3 w-32"><SlaBar rate={ct.slaRate} /></td>
                      <td className="px-4 py-3 text-right text-gray-600">{ct.avgTAT > 0 ? formatH(ct.avgTAT) : '—'}</td>
                    </tr>
                  ))}
                  {caseTypeMetrics.length === 0 && (
                    <tr><td colSpan={8} className="px-5 py-8 text-center text-gray-400">No tickets in this period</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════ */}
      {/* TAB: Custom Report                                                */}
      {/* ══════════════════════════════════════════════════════════════════ */}
      {tab === 'custom' && (
        <div className="space-y-5">

          {/* Filter bar */}
          <div className="card p-4 flex flex-wrap gap-3 items-end">
            <div>
              <label className="label">Start Date *</label>
              <input type="date" value={crStart} onChange={e => setCrStart(e.target.value)} className="input w-36" />
            </div>
            <div>
              <label className="label">End Date *</label>
              <input type="date" value={crEnd} onChange={e => setCrEnd(e.target.value)} className="input w-36" />
            </div>
            <div>
              <label className="label">Team</label>
              <select value={crTeam} onChange={e => setCrTeam(e.target.value)} className="input w-44">
                <option value="all">All Teams</option>
                {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Priority</label>
              <select value={crPriority} onChange={e => setCrPriority(e.target.value)} className="input w-32">
                <option value="all">All</option>
                {(['Critical', 'High', 'Medium', 'Low'] as TicketPriority[]).map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <button onClick={() => setCrPage(1)} className="btn-ghost text-xs">Apply</button>
            <button onClick={exportCustomCSV} className="btn-secondary flex items-center gap-2 text-xs">
              <Download size={14} /> Export CSV
            </button>
            <div className="text-xs text-gray-400 self-end pb-2 ml-2">
              <strong>{crFiltered.length}</strong> tickets matched
            </div>
          </div>

          {/* KPI strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="col-span-2"><KpiCard label="Total Tickets" value={crKPIs.total} color="text-gray-800" /></div>
            <div className="col-span-2"><KpiCard label="Resolved / Closed" value={crKPIs.resolved} color="text-green-600" sub={`${crKPIs.total ? Math.round(crKPIs.resolved/crKPIs.total*100) : 0}% rate`} /></div>
            <div className="col-span-2"><KpiCard label="SLA Compliance" value={crKPIs.slaRate} color={crKPIs.slaRate >= 90 ? 'text-green-600' : crKPIs.slaRate >= 70 ? 'text-amber-600' : 'text-red-600'} fmt={v => `${v}%`} /></div>
            <div className="col-span-2"><KpiCard label="Avg Resolution Time" value={crKPIs.avgTAT} color="text-blue-600" fmt={formatH} /></div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Open / Backlog', value: crKPIs.open, color: 'text-blue-600' },
              { label: 'In Progress', value: crKPIs.inProgress, color: 'text-amber-600' },
              { label: 'Pending', value: crKPIs.pending, color: 'text-orange-500' },
              { label: 'SLA Breached', value: crKPIs.breached, color: 'text-red-600' },
            ].map(c => (
              <div key={c.label} className="card p-4 text-center">
                <div className={`text-2xl font-bold ${c.color}`}>{c.value}</div>
                <div className="text-xs text-gray-500 mt-0.5">{c.label}</div>
              </div>
            ))}
          </div>

          {/* Team breakdown */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-700">Team Breakdown for Custom Range</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Team</th>
                    <th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Resolved</th>
                    <th className="text-right px-4 py-3">Breached</th>
                    <th className="px-4 py-3">SLA %</th>
                    <th className="text-right px-4 py-3">Avg TAT</th>
                    <th className="text-right px-4 py-3">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {crTeamMetrics.filter(m => m.total > 0).map((m, i) => (
                    <tr key={m.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-sm" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
                          <span className="font-medium text-gray-800">{m.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{m.total}</td>
                      <td className="px-4 py-3 text-right text-green-600">{m.resolved}</td>
                      <td className="px-4 py-3 text-right text-red-500">{m.breached}</td>
                      <td className="px-4 py-3 w-32"><SlaBar rate={m.slaRate} /></td>
                      <td className="px-4 py-3 text-right text-gray-600">{m.avgTAT > 0 ? formatH(m.avgTAT) : '—'}</td>
                      <td className="px-4 py-3 text-right font-semibold text-indigo-600">{m.score}</td>
                    </tr>
                  ))}
                  {crTeamMetrics.every(m => m.total === 0) && (
                    <tr><td colSpan={7} className="px-5 py-8 text-center text-gray-400">No tickets match your filters</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Case type breakdown for custom range */}
          {crCaseTypes.length > 0 && (
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-700">Case Type Breakdown for Custom Range</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-5 py-3">Case Type</th>
                      <th className="text-right px-4 py-3">Total</th>
                      <th className="text-right px-4 py-3">Resolved</th>
                      <th className="text-right px-4 py-3">Breached</th>
                      <th className="px-4 py-3">SLA %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {crCaseTypes.map(ct => (
                      <tr key={ct.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3 font-medium text-gray-800">{ct.title}</td>
                        <td className="px-4 py-3 text-right">{ct.total}</td>
                        <td className="px-4 py-3 text-right text-green-600">{ct.resolved}</td>
                        <td className="px-4 py-3 text-right text-red-500">{ct.breached}</td>
                        <td className="px-4 py-3 w-32"><SlaBar rate={ct.slaRate} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Raw ticket list */}
          <div className="card overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-700">Ticket List ({crFiltered.length})</h3>
              <span className="text-xs text-gray-400">Sorted by newest first</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3">Ticket</th>
                    <th className="text-left px-4 py-3">Status</th>
                    <th className="text-left px-4 py-3">Priority</th>
                    <th className="text-left px-4 py-3">Team</th>
                    <th className="text-left px-4 py-3">Created</th>
                    <th className="text-right px-4 py-3">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {[...crFiltered].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .slice((crPage - 1) * crPageSize, crPage * crPageSize)
                    .map(t => {
                      const team = teams.find(tm => tm.id === t.team_id)
                      const breach = isBreach(t, 'resolve')
                      return (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="px-5 py-3 font-medium text-gray-800 max-w-xs truncate">{t.title}</td>
                          <td className="px-4 py-3">
                            <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: (STATUS_COLORS[t.status] ?? '#6b7280') + '22', color: STATUS_COLORS[t.status] ?? '#6b7280' }}>{t.status}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: PRI_COLORS[t.priority] + '22', color: PRI_COLORS[t.priority] }}>{t.priority}</span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{team?.name ?? 'Unrouted'}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(t.created_at)}</td>
                          <td className="px-4 py-3 text-right">
                            {breach
                              ? <span className="text-xs text-red-600 font-semibold">⚠ Breach</span>
                              : <span className="text-xs text-green-600">✓ OK</span>
                            }
                          </td>
                        </tr>
                      )
                    })}
                  {crFiltered.length === 0 && (
                    <tr><td colSpan={6} className="px-5 py-8 text-center text-gray-400">No tickets match your filters</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              total={crFiltered.length} page={crPage} pageSize={crPageSize}
              onPageChange={p => setCrPage(p)}
              onPageSizeChange={s => { setCrPageSize(s); setCrPage(1) }}
            />
          </div>

        </div>
      )}

    </div>
  )
}
