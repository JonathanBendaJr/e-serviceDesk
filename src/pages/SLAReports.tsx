import { useState, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, AreaChart, Area,
} from 'recharts'
import { useTickets } from '../context/TicketContext'
import { elapsedHours, getSLATargets, isBreach, formatDuration, calcScore, BASE_POINTS } from '../utils'
import { teams, profiles, teamMembers, caseTypes, fullName } from '../data/mock'
import type { Ticket, TicketPriority, TicketStatus } from '../types'
import { Pagination } from '../components/ui/Pagination'
import {
  Calendar, ChevronUp, ChevronDown, Minus, Users, Clock,
  TrendingUp, AlertTriangle, CheckCircle, BarChart2, User, Filter,
} from 'lucide-react'

// ── Period types ───────────────────────────────────────────────────────────────
type ReportPeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' | 'custom'
type ReportView   = 'summary' | 'teams' | 'technicians' | 'trends' | 'comparison' | 'custom'
type SortDir      = 'asc' | 'desc'

const PERIOD_OPTIONS: { value: ReportPeriod; label: string; days: number | null }[] = [
  { value: 'weekly',     label: 'Weekly (7 d)',        days: 7   },
  { value: 'biweekly',   label: 'Bi-weekly (14 d)',    days: 14  },
  { value: 'monthly',    label: 'Monthly (30 d)',       days: 30  },
  { value: 'quarterly',  label: 'Quarterly (90 d)',     days: 90  },
  { value: 'semiannual', label: 'Semi-annual (180 d)',  days: 180 },
  { value: 'annual',     label: 'Annual (365 d)',       days: 365 },
  { value: 'custom',     label: 'Custom Range',         days: null },
]

const TABS: { id: ReportView; label: string }[] = [
  { id: 'summary',     label: 'Summary' },
  { id: 'teams',       label: 'By Team' },
  { id: 'technicians', label: 'By Technician' },
  { id: 'trends',      label: 'Trends' },
  { id: 'comparison',  label: 'Period Comparison' },
  { id: 'custom',      label: 'Custom Report' },
]

// ── Colour palette ────────────────────────────────────────────────────────────
const C = { primary: '#1a237e', accent: '#ffd600', green: '#22c55e', red: '#ef4444',
            orange: '#f97316', blue: '#3b82f6', purple: '#8b5cf6', teal: '#14b8a6', gray: '#9ca3af' }
const PRIORITY_COLOR: Record<TicketPriority, string> = {
  Low: '#22c55e', Medium: '#eab308', High: '#f97316', Critical: '#ef4444',
}
const STATUS_COLOR: Record<string, string> = {
  Submitted: '#9ca3af', Open: '#3b82f6', Assigned: '#8b5cf6', 'In Progress': '#f59e0b',
  Pending: '#f97316', Resolved: '#22c55e', 'Awaiting Confirmation': '#14b8a6', Closed: '#6b7280',
}
const TEAM_COLORS = ['#1a237e', '#7c3aed', '#059669', '#dc2626']

// ── Utilities ─────────────────────────────────────────────────────────────────
function getDateRange(period: ReportPeriod, cStart: string, cEnd: string) {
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

function granularity(period: ReportPeriod, cStart: string, cEnd: string): 'day' | 'week' | 'month' {
  if (period === 'custom') {
    const { start, end } = getDateRange(period, cStart, cEnd)
    const days = (end.getTime() - start.getTime()) / 86_400_000
    return days <= 31 ? 'day' : days <= 120 ? 'week' : 'month'
  }
  if (period === 'quarterly' || period === 'semiannual') return 'week'
  if (period === 'annual') return 'month'
  return 'day'
}

// ── Stats computation ──────────────────────────────────────────────────────────
interface PeriodStats {
  total: number; resolved: number; backlog: number; awaitingConf: number
  complianceRate: number; avgResolutionHours: number
  assignBreaches: number; resolveBreaches: number; criticalCount: number; pendingCount: number
}

function computeStats(tickets: Ticket[]): PeriodStats {
  const terminal    = tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved')
  const backlog     = tickets.filter(t => ['Submitted','Open','Assigned','In Progress','Pending'].includes(t.status))
  const awConf      = tickets.filter(t => t.status === 'Awaiting Confirmation')
  const aBreaches   = tickets.filter(t => isBreach(t, 'assign')).length
  const rBreaches   = tickets.filter(t => isBreach(t, 'resolve')).length
  const anyBreach   = tickets.filter(t => isBreach(t, 'assign') || isBreach(t, 'resolve')).length
  const compliance  = tickets.length ? Math.round(((tickets.length - anyBreach) / tickets.length) * 100) : 100
  const resTimes    = terminal.map(t => elapsedHours(t.created_at, t.updated_at)).filter(h => h > 0)
  const avgRes      = resTimes.length ? resTimes.reduce((a, b) => a + b, 0) / resTimes.length : 0
  return {
    total: tickets.length, resolved: terminal.length, backlog: backlog.length,
    awaitingConf: awConf.length, complianceRate: compliance, avgResolutionHours: avgRes,
    assignBreaches: aBreaches, resolveBreaches: rBreaches,
    criticalCount: tickets.filter(t => t.priority === 'Critical').length,
    pendingCount:  tickets.filter(t => t.status === 'Pending').length,
  }
}

interface TeamRow {
  teamId: string; teamName: string; spec: string; techCount: number
  received: number; resolved: number; backlog: number
  complianceRate: number; avgResolutionHours: number; breaches: number
}
function computeTeamRows(tickets: Ticket[]): TeamRow[] {
  return teams.map(team => {
    const tt      = tickets.filter(t => t.team_id === team.id)
    const resolved= tt.filter(t => t.status === 'Closed' || t.status === 'Resolved').length
    const backlog = tt.filter(t => ['Submitted','Open','Assigned','In Progress','Pending'].includes(t.status)).length
    const breached= tt.filter(t => isBreach(t, 'assign') || isBreach(t, 'resolve')).length
    const compliance = tt.length ? Math.round(((tt.length - breached) / tt.length) * 100) : 100
    const resTimes= tt.filter(t => t.status === 'Closed' || t.status === 'Resolved').map(t => elapsedHours(t.created_at, t.updated_at))
    const avgRes  = resTimes.length ? resTimes.reduce((a, b) => a + b, 0) / resTimes.length : 0
    return { teamId: team.id, teamName: team.name, spec: team.specialization,
      techCount: teamMembers.filter(tm => tm.team_id === team.id).length,
      received: tt.length, resolved, backlog, complianceRate: compliance,
      avgResolutionHours: avgRes, breaches: breached }
  })
}

interface TechRow {
  techId: string; name: string; teamName: string; isLead: boolean
  assigned: number; resolved: number; avgTAT: number
  complianceRate: number; breaches: number; score: number
}
function computeTechRows(tickets: Ticket[]): TechRow[] {
  return profiles.filter(p => p.role === 'technician' && p.is_active).flatMap(tech => {
    const tt = tickets.filter(t => t.assigned_to === tech.id)
    if (!tt.length) return []
    const resolved  = tt.filter(t => t.status === 'Closed' || t.status === 'Resolved').length
    const breached  = tt.filter(t => isBreach(t, 'assign') || isBreach(t, 'resolve')).length
    const compliance= tt.length ? Math.round(((tt.length - breached) / tt.length) * 100) : 100
    const resTimes  = tt.filter(t => t.status === 'Closed' || t.status === 'Resolved').map(t => elapsedHours(t.created_at, t.updated_at))
    const avgTAT    = resTimes.length ? resTimes.reduce((a, b) => a + b, 0) / resTimes.length : 0
    const teamName  = (tech.team_ids ?? []).map(tid => teams.find(t => t.id === tid)?.name).filter(Boolean).join(', ') || '—'
    let score = 0
    tt.filter(t => t.status === 'Closed' || t.status === 'Resolved').forEach(t => {
      score += calcScore(BASE_POINTS[t.priority], elapsedHours(t.created_at, t.updated_at), getSLATargets(t).resolve)
    })
    return [{ techId: tech.id, name: fullName(tech), teamName, isLead: tech.is_team_lead ?? false,
      assigned: tt.length, resolved, avgTAT, complianceRate: compliance, breaches: breached, score: Math.round(score) }]
  })
}

interface VolumePoint { label: string; Created: number; Resolved: number }
function buildVolume(tickets: Ticket[], start: Date, end: Date, gran: 'day' | 'week' | 'month'): VolumePoint[] {
  const terminal = tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved')
  const points: VolumePoint[] = []
  if (gran === 'day') {
    const d = new Date(start)
    while (d <= end) {
      const ds = new Date(d); ds.setHours(0, 0, 0, 0)
      const de = new Date(d); de.setHours(23, 59, 59, 999)
      points.push({ label: ds.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        Created:  tickets.filter(t => { const ts=new Date(t.created_at).getTime(); return ts>=ds.getTime()&&ts<=de.getTime() }).length,
        Resolved: terminal.filter(t => { const ts=new Date(t.updated_at).getTime(); return ts>=ds.getTime()&&ts<=de.getTime() }).length })
      d.setDate(d.getDate() + 1)
    }
  } else if (gran === 'week') {
    const d = new Date(start)
    while (d <= end) {
      const ws = new Date(d)
      const we = new Date(d); we.setDate(we.getDate() + 6); if (we > end) we.setTime(end.getTime())
      points.push({ label: ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        Created:  tickets.filter(t => { const ts=new Date(t.created_at).getTime(); return ts>=ws.getTime()&&ts<=we.getTime() }).length,
        Resolved: terminal.filter(t => { const ts=new Date(t.updated_at).getTime(); return ts>=ws.getTime()&&ts<=we.getTime() }).length })
      d.setDate(d.getDate() + 7)
    }
  } else {
    const d = new Date(start.getFullYear(), start.getMonth(), 1)
    while (d <= end) {
      const ms = new Date(d.getFullYear(), d.getMonth(), 1)
      const me = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
      points.push({ label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
        Created:  tickets.filter(t => { const ts=new Date(t.created_at).getTime(); return ts>=ms.getTime()&&ts<=me.getTime() }).length,
        Resolved: terminal.filter(t => { const ts=new Date(t.updated_at).getTime(); return ts>=ms.getTime()&&ts<=me.getTime() }).length })
      d.setMonth(d.getMonth() + 1)
    }
  }
  return points
}

function agingBuckets(tickets: Ticket[]) {
  const active = tickets.filter(t => !['Closed','Resolved','Awaiting Confirmation'].includes(t.status))
  return [
    { range: '<4h',   min: 0,   max: 4   },
    { range: '4–24h', min: 4,   max: 24  },
    { range: '1–3d',  min: 24,  max: 72  },
    { range: '3–7d',  min: 72,  max: 168 },
    { range: '7–14d', min: 168, max: 336 },
    { range: '14d+',  min: 336, max: Infinity },
  ].map(b => ({ range: b.range, count: active.filter(t => { const h=elapsedHours(t.created_at); return h>=b.min&&h<b.max }).length }))
}

// ── Shared UI ──────────────────────────────────────────────────────────────────
function PeriodSel({ period, onChange, cStart, cEnd, onCS, onCE, label = 'Period' }: {
  period: ReportPeriod; onChange: (p: ReportPeriod) => void
  cStart: string; cEnd: string; onCS: (s: string) => void; onCE: (s: string) => void; label?: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1">
        <Calendar size={13} />{label}
      </span>
      <select value={period} onChange={e => onChange(e.target.value as ReportPeriod)}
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

function CompBadge({ rate }: { rate: number }) {
  const cls = rate >= 90 ? 'bg-green-100 text-green-700' : rate >= 70 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
  return <span className={`badge ${cls} font-semibold`}>{rate}%</span>
}

function Delta({ a, b, inverse = false }: { a: number; b: number; inverse?: boolean }) {
  if (a === 0 && b === 0) return <span className="text-gray-400 text-xs">—</span>
  if (a === 0) return <span className="text-blue-500 text-xs">New</span>
  const pct = (b - a) / a * 100
  const good = inverse ? pct < 0 : pct > 0
  const cls  = pct === 0 ? 'text-gray-400' : good ? 'text-green-600' : 'text-red-600'
  const Icon = pct === 0 ? Minus : good ? ChevronUp : ChevronDown
  return <span className={`text-xs flex items-center gap-0.5 font-medium ${cls}`}><Icon size={12}/>{Math.abs(pct).toFixed(1)}%</span>
}

function SortTh<T extends string>({ label, field, sort, dir, onSort }: {
  label: string; field: T; sort: T; dir: SortDir; onSort: (f: T) => void
}) {
  const active = sort === field
  return (
    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-lra-navy select-none"
      onClick={() => onSort(field)}>
      <span className="flex items-center gap-1">{label}
        {active ? (dir === 'asc' ? <ChevronUp size={12} className="text-lra-navy"/> : <ChevronDown size={12} className="text-lra-navy"/>)
                : <ChevronDown size={12} className="opacity-20"/>}
      </span>
    </th>
  )
}

// ── Empty state ────────────────────────────────────────────────────────────────
function Empty() {
  return (
    <div className="card p-12 text-center text-gray-400">
      <BarChart2 size={36} className="mx-auto mb-3 opacity-30"/>
      <p className="font-medium">No tickets in this period</p>
      <p className="text-sm mt-1">Adjust the period selector above.</p>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// SUMMARY TAB
// ══════════════════════════════════════════════════════════════════════════════
function SummaryTab({ tickets }: { tickets: Ticket[] }) {
  const stats       = useMemo(() => computeStats(tickets), [tickets])
  const priSLA      = useMemo(() => (['Low','Medium','High','Critical'] as TicketPriority[]).map(p => {
    const pt = tickets.filter(t => t.priority === p)
    const breached = pt.filter(t => isBreach(t,'assign') || isBreach(t,'resolve')).length
    return { name: p, Compliant: pt.length - breached, Breached: breached }
  }), [tickets])
  const statusDist  = useMemo(() => {
    const ss: TicketStatus[] = ['Submitted','Open','Assigned','In Progress','Pending','Awaiting Confirmation','Resolved','Closed']
    return ss.map(s => ({ name: s, value: tickets.filter(t => t.status === s).length })).filter(s => s.value > 0)
  }, [tickets])
  const aging       = useMemo(() => agingBuckets(tickets), [tickets])
  const priDist     = useMemo(() => (['Low','Medium','High','Critical'] as TicketPriority[]).map(p => ({
    name: p, value: tickets.filter(t => t.priority === p).length,
  })), [tickets])
  const teamDist    = useMemo(() => computeTeamRows(tickets), [tickets])
  const breached    = useMemo(() =>
    tickets.filter(t => isBreach(t,'resolve') || isBreach(t,'assign'))
      .sort((a,b) => elapsedHours(b.created_at) - elapsedHours(a.created_at)).slice(0,10)
  , [tickets])
  const caseDist    = useMemo(() => {
    const counts = new Map<string, number>()
    tickets.forEach(t => { const ct = caseTypes.find(c=>c.id===t.case_type_id); const k=ct?.title||'Other'; counts.set(k,(counts.get(k)||0)+1) })
    return [...counts.entries()].sort((a,b)=>b[1]-a[1]).map(([name,value])=>({ name, value }))
  }, [tickets])

  if (!tickets.length) return <Empty/>
  return (
    <div className="space-y-5">
      {/* KPI row 1 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Total Tickets"      value={stats.total}  sub="in selected period"               icon={<BarChart2 size={18}/>}  />
        <KPI label="SLA Compliance"     value={`${stats.complianceRate}%`}
          cls={stats.complianceRate>=90?'text-green-600':stats.complianceRate>=70?'text-yellow-600':'text-red-600'}
          sub={`${stats.total - (stats.assignBreaches+stats.resolveBreaches)} within target`}       icon={<CheckCircle size={18}/>}/>
        <KPI label="Avg Resolution Time" value={stats.avgResolutionHours>0?formatDuration(stats.avgResolutionHours):'—'}
          sub={`${stats.resolved} tickets resolved`}                                                 icon={<Clock size={18}/>}      />
        <KPI label="Open Backlog"       value={stats.backlog}
          cls={stats.backlog>10?'text-red-600':stats.backlog>5?'text-orange-600':'text-lra-navy'}
          sub={`${stats.awaitingConf} awaiting confirmation`}                                        icon={<AlertTriangle size={18}/>}/>
      </div>
      {/* KPI row 2 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPI label="Assignment Breaches" value={stats.assignBreaches}
          cls={stats.assignBreaches>0?'text-orange-600':'text-green-600'} sub="not assigned in time"/>
        <KPI label="Resolution Breaches" value={stats.resolveBreaches}
          cls={stats.resolveBreaches>0?'text-red-600':'text-green-600'}   sub="resolved past target" />
        <KPI label="Critical Tickets"    value={stats.criticalCount}
          cls={stats.criticalCount>0?'text-red-700':'text-gray-400'}      sub="highest priority"     />
        <KPI label="SLA Paused (Pending)" value={stats.pendingCount}
          cls={stats.pendingCount>0?'text-orange-600':'text-gray-400'}    sub="clock paused"         />
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance by Priority</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={priSLA} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
              <XAxis dataKey="name" tick={{fontSize:12}}/>
              <YAxis tick={{fontSize:12}} allowDecimals={false}/>
              <Tooltip/><Legend wrapperStyle={{fontSize:12}}/>
              <Bar dataKey="Compliant" fill={C.green}  radius={[3,3,0,0]}/>
              <Bar dataKey="Breached"  fill={C.red}    radius={[3,3,0,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Status Distribution</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={statusDist} cx="50%" cy="50%" outerRadius={85} dataKey="value"
                label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={false}>
                {statusDist.map((s,i)=><Cell key={i} fill={STATUS_COLOR[s.name]??C.gray}/>)}
              </Pie>
              <Tooltip/>
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-1">Backlog Aging</h3>
          <p className="text-xs text-gray-400 mb-3">Active (non-closed) tickets by elapsed time</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={aging}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
              <XAxis dataKey="range" tick={{fontSize:11}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
              <Tooltip/>
              <Bar dataKey="count" name="Open Tickets" fill={C.orange} radius={[3,3,0,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-1">Priority Distribution</h3>
          <p className="text-xs text-gray-400 mb-3">Volume by priority level</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={priDist} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
              <XAxis type="number" tick={{fontSize:12}} allowDecimals={false}/>
              <YAxis type="category" dataKey="name" tick={{fontSize:12}} width={65}/>
              <Tooltip/>
              <Bar dataKey="value" name="Tickets" radius={[0,3,3,0]}>
                {priDist.map((e,i)=><Cell key={i} fill={PRIORITY_COLOR[e.name as TicketPriority]}/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Case Type breakdown */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Case Type Breakdown</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={caseDist} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis type="number" tick={{fontSize:12}} allowDecimals={false}/>
            <YAxis type="category" dataKey="name" tick={{fontSize:11}} width={130}/>
            <Tooltip/>
            <Bar dataKey="value" name="Tickets" fill={C.primary} radius={[0,3,3,0]}/>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Team overview table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <Users size={15} className="text-gray-400"/>
          <h3 className="text-sm font-semibold text-gray-700">Team Overview</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{['Team','Received','Resolved','Backlog','SLA %','Avg TAT','Breaches'].map(h=>(
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {teamDist.map(r=>(
                <tr key={r.teamId} className="hover:bg-gray-50">
                  <td className="px-4 py-3"><div className="font-medium text-gray-800">{r.teamName}</div>
                    <div className="text-xs text-gray-400">{r.spec} · {r.techCount} tech{r.techCount!==1?'s':''}</div></td>
                  <td className="px-4 py-3 font-semibold">{r.received}</td>
                  <td className="px-4 py-3 text-green-600 font-semibold">{r.resolved}</td>
                  <td className="px-4 py-3 text-orange-600">{r.backlog}</td>
                  <td className="px-4 py-3"><CompBadge rate={r.complianceRate}/></td>
                  <td className="px-4 py-3 text-gray-600">{r.avgResolutionHours>0?formatDuration(r.avgResolutionHours):'—'}</td>
                  <td className="px-4 py-3">{r.breaches>0?<span className="badge bg-red-100 text-red-700">{r.breaches}</span>:<span className="text-green-600 text-xs">✓ None</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Breached tickets */}
      {breached.length > 0 && (
        <div className="card">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
            <AlertTriangle size={15} className="text-red-500"/>
            <h3 className="text-sm font-semibold text-gray-700">Breached Tickets</h3>
            <span className="ml-auto badge bg-red-100 text-red-700">{breached.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>{['#','Title','Priority','Status','Elapsed','Target','Type'].map(h=>(
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">{h}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {breached.map(t=>{
                  const sla=getSLATargets(t); const aB=isBreach(t,'assign'); const rB=isBreach(t,'resolve')
                  return (
                    <tr key={t.id} className="hover:bg-red-50/30">
                      <td className="px-4 py-3 font-mono text-xs text-gray-500">#{t.id.slice(-4)}</td>
                      <td className="px-4 py-3 font-medium text-gray-800 max-w-xs truncate">{t.title}</td>
                      <td className="px-4 py-3"><span className={`badge ${t.priority==='Critical'?'bg-red-100 text-red-800':t.priority==='High'?'bg-orange-100 text-orange-700':t.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{t.priority}</span></td>
                      <td className="px-4 py-3 text-xs text-gray-600">{t.status}</td>
                      <td className="px-4 py-3 font-semibold text-red-600">{formatDuration(Math.round(elapsedHours(t.created_at)))}</td>
                      <td className="px-4 py-3 text-gray-500">{formatDuration(sla.resolve)}</td>
                      <td className="px-4 py-3">{aB&&rB?<span className="badge bg-red-100 text-red-700">Both</span>:aB?<span className="badge bg-orange-100 text-orange-700">Assignment</span>:<span className="badge bg-red-100 text-red-700">Resolution</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// TEAMS TAB
// ══════════════════════════════════════════════════════════════════════════════
type TeamSortKey = keyof TeamRow
function TeamsTab({ tickets }: { tickets: Ticket[] }) {
  const [sort, setSort] = useState<TeamSortKey>('received')
  const [dir,  setDir]  = useState<SortDir>('desc')
  const rows = useMemo(() => computeTeamRows(tickets), [tickets])
  const sorted = useMemo(() => [...rows].sort((a,b) => {
    const av = a[sort] as number; const bv = b[sort] as number
    return dir === 'asc' ? av - bv : bv - av
  }), [rows, sort, dir])

  function onSort(f: TeamSortKey) { if (sort===f) setDir(d=>d==='asc'?'desc':'asc'); else { setSort(f); setDir('desc') } }

  const chartData = rows.map(r => ({ name: r.teamName.replace(' Support',''), Received: r.received, Resolved: r.resolved, Breaches: r.breaches }))

  if (!tickets.length) return <Empty/>
  return (
    <div className="space-y-5">
      {/* Comparison chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Team Performance — Received vs Resolved</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:12}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
            <Tooltip/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar dataKey="Received" fill={C.blue}   radius={[3,3,0,0]}/>
            <Bar dataKey="Resolved" fill={C.green}  radius={[3,3,0,0]}/>
            <Bar dataKey="Breaches" fill={C.red}    radius={[3,3,0,0]}/>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* SLA compliance by team */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance % by Team</h3>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={rows.map(r=>({ name: r.teamName.replace(' Support',''), 'SLA %': r.complianceRate }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:12}}/><YAxis domain={[0,100]} tick={{fontSize:12}}/>
            <Tooltip formatter={(v:number)=>`${v}%`}/>
            <Bar dataKey="SLA %" fill={C.teal} radius={[3,3,0,0]}>
              {rows.map((r,i)=><Cell key={i} fill={r.complianceRate>=90?C.green:r.complianceRate>=70?C.orange:C.red}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Sortable table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Team Detail</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Team</th>
                <SortTh label="Received"  field="received"           sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Resolved"  field="resolved"           sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Backlog"   field="backlog"            sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="SLA %"     field="complianceRate"     sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Avg TAT"   field="avgResolutionHours" sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Breaches"  field="breaches"           sort={sort} dir={dir} onSort={onSort}/>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Techs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.map(r=>(
                <tr key={r.teamId} className="hover:bg-gray-50">
                  <td className="px-4 py-3"><div className="font-medium text-gray-800">{r.teamName}</div>
                    <div className="text-xs text-gray-400">{r.spec}</div></td>
                  <td className="px-4 py-3 font-semibold">{r.received}</td>
                  <td className="px-4 py-3 text-green-600 font-semibold">{r.resolved}</td>
                  <td className="px-4 py-3 text-orange-600">{r.backlog}</td>
                  <td className="px-4 py-3"><CompBadge rate={r.complianceRate}/></td>
                  <td className="px-4 py-3 text-gray-600">{r.avgResolutionHours>0?formatDuration(r.avgResolutionHours):'—'}</td>
                  <td className="px-4 py-3">{r.breaches>0?<span className="badge bg-red-100 text-red-700">{r.breaches}</span>:<span className="text-green-600 text-xs">✓ None</span>}</td>
                  <td className="px-4 py-3 text-gray-600">{r.techCount}</td>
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
// TECHNICIANS TAB
// ══════════════════════════════════════════════════════════════════════════════
type TechSortKey = keyof TechRow
function TechniciansTab({ tickets }: { tickets: Ticket[] }) {
  const [sort, setSort] = useState<TechSortKey>('resolved')
  const [dir,  setDir]  = useState<SortDir>('desc')
  const [tPage, setTPage] = useState(1)
  const [tPageSize, setTPageSize] = useState(10)
  const rows = useMemo(() => computeTechRows(tickets), [tickets])
  const sorted = useMemo(() => [...rows].sort((a,b) => {
    const av = a[sort] as number; const bv = b[sort] as number
    return dir === 'asc' ? av - bv : bv - av
  }), [rows, sort, dir])
  const pagedRows = useMemo(() => sorted.slice((tPage-1)*tPageSize, tPage*tPageSize), [sorted, tPage, tPageSize])
  function onSort(f: TechSortKey) { if (sort===f) setDir(d=>d==='asc'?'desc':'asc'); else { setSort(f); setDir('desc'); setTPage(1) } }

  const maxScore = Math.max(1, ...rows.map(r=>r.score))

  if (!tickets.length) return <Empty/>
  return (
    <div className="space-y-5">
      {/* Leaderboard chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Technician Performance — Assigned vs Resolved</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={rows.map(r=>({ name: r.name.split(' ')[0], Assigned: r.assigned, Resolved: r.resolved, Breaches: r.breaches }))} barGap={4}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
            <Tooltip/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar dataKey="Assigned" fill={C.blue}  radius={[3,3,0,0]}/>
            <Bar dataKey="Resolved" fill={C.green} radius={[3,3,0,0]}/>
            <Bar dataKey="Breaches" fill={C.red}   radius={[3,3,0,0]}/>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* SLA compliance chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">SLA Compliance % by Technician</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={rows.map(r=>({ name: r.name.split(' ')[0], 'SLA %': r.complianceRate }))}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:11}}/><YAxis domain={[0,100]} tick={{fontSize:12}}/>
            <Tooltip formatter={(v:number)=>`${v}%`}/>
            <Bar dataKey="SLA %" radius={[3,3,0,0]}>
              {rows.map((r,i)=><Cell key={i} fill={r.complianceRate>=90?C.green:r.complianceRate>=70?C.orange:C.red}/>)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Sortable leaderboard */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
          <User size={15} className="text-gray-400"/>
          <h3 className="text-sm font-semibold text-gray-700">Technician Leaderboard</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Technician</th>
                <SortTh label="Assigned"  field="assigned"      sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Resolved"  field="resolved"      sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Avg TAT"   field="avgTAT"        sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="SLA %"     field="complianceRate" sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Breaches"  field="breaches"      sort={sort} dir={dir} onSort={onSort}/>
                <SortTh label="Score"     field="score"         sort={sort} dir={dir} onSort={onSort}/>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-32">Performance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pagedRows.map((r,i)=>{const rank=(tPage-1)*tPageSize+i; return (
                <tr key={r.techId} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${rank===0?'bg-yellow-100 text-yellow-700':rank===1?'bg-gray-100 text-gray-600':rank===2?'bg-orange-100 text-orange-700':'bg-gray-50 text-gray-400'}`}>{rank+1}</span>
                      <div>
                        <div className="font-medium text-gray-800">{r.name}{r.isLead&&<span className="ml-1 text-[10px] badge bg-purple-100 text-purple-700">Lead</span>}</div>
                        <div className="text-xs text-gray-400">{r.teamName}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold">{r.assigned}</td>
                  <td className="px-4 py-3 text-green-600 font-semibold">{r.resolved}</td>
                  <td className="px-4 py-3 text-gray-600">{r.avgTAT>0?formatDuration(r.avgTAT):'—'}</td>
                  <td className="px-4 py-3"><CompBadge rate={r.complianceRate}/></td>
                  <td className="px-4 py-3">{r.breaches>0?<span className="badge bg-red-100 text-red-700">{r.breaches}</span>:<span className="text-green-600 text-xs">✓ 0</span>}</td>
                  <td className="px-4 py-3 font-semibold text-lra-navy">{r.score}</td>
                  <td className="px-4 py-3">
                    <div className="w-full bg-gray-100 rounded-full h-2">
                      <div className="h-2 rounded-full" style={{ width:`${(r.score/maxScore)*100}%`, background: r.complianceRate>=90?C.green:r.complianceRate>=70?C.orange:C.red }}/>
                    </div>
                  </td>
                </tr>
              )})}
            </tbody>
          </table>
        </div>
        <Pagination total={sorted.length} page={tPage} pageSize={tPageSize} onPageChange={setTPage} onPageSizeChange={s=>{setTPageSize(s);setTPage(1)}} className="px-4 py-3 border-t border-gray-100"/>
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// TRENDS TAB
// ══════════════════════════════════════════════════════════════════════════════
function TrendsTab({ tickets, start, end, period, cStart, cEnd }: {
  tickets: Ticket[]; start: Date; end: Date; period: ReportPeriod; cStart: string; cEnd: string
}) {
  const [resPage, setResPage] = useState(1)
  const [resPageSize, setResPageSize] = useState(20)
  const gran   = granularity(period, cStart, cEnd)
  const volume = useMemo(() => buildVolume(tickets, start, end, gran), [tickets, start, end, gran])
  const teamVol = useMemo(() => teams.map((team,i) => ({
    name: team.name.replace(' Support',''),
    Received: tickets.filter(t=>t.team_id===team.id).length,
    color: TEAM_COLORS[i % TEAM_COLORS.length],
  })), [tickets])
  const priByTeam = useMemo(() => teams.map(team => {
    const tt = tickets.filter(t=>t.team_id===team.id)
    const r: Record<string,number> = { name: team.name.replace(' Support','') as unknown as number } as unknown as Record<string,number>
    ;(['Low','Medium','High','Critical'] as TicketPriority[]).forEach(p=>{ r[p]=tt.filter(t=>t.priority===p).length })
    return r
  }), [tickets])

  if (!tickets.length) return <Empty/>
  return (
    <div className="space-y-5">
      {/* Volume trend */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Ticket Volume — Created vs Resolved</h3>
        <p className="text-xs text-gray-400 mb-4">Granularity: {gran}</p>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={volume}>
            <defs>
              <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={C.blue}  stopOpacity={0.3}/>
                <stop offset="95%" stopColor={C.blue}  stopOpacity={0.02}/>
              </linearGradient>
              <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%"  stopColor={C.green} stopOpacity={0.3}/>
                <stop offset="95%" stopColor={C.green} stopOpacity={0.02}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="label" tick={{fontSize:10}} interval="preserveStartEnd"/>
            <YAxis tick={{fontSize:12}} allowDecimals={false}/>
            <Tooltip/><Legend wrapperStyle={{fontSize:12}}/>
            <Area type="monotone" dataKey="Created"  stroke={C.blue}  fill="url(#gC)" strokeWidth={2}/>
            <Area type="monotone" dataKey="Resolved" stroke={C.green} fill="url(#gR)" strokeWidth={2}/>
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Volume by team chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Volume by Team</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={teamVol}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
              <XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
              <Tooltip/>
              <Bar dataKey="Received" radius={[3,3,0,0]}>
                {teamVol.map((r,i)=><Cell key={i} fill={TEAM_COLORS[i%TEAM_COLORS.length]}/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Priority by Team</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={priByTeam}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
              <XAxis dataKey="name" tick={{fontSize:11}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
              <Tooltip/><Legend wrapperStyle={{fontSize:11}}/>
              <Bar dataKey="Low"      stackId="a" fill={PRIORITY_COLOR.Low}      radius={[0,0,0,0]}/>
              <Bar dataKey="Medium"   stackId="a" fill={PRIORITY_COLOR.Medium}/>
              <Bar dataKey="High"     stackId="a" fill={PRIORITY_COLOR.High}/>
              <Bar dataKey="Critical" stackId="a" fill={PRIORITY_COLOR.Critical} radius={[3,3,0,0]}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* SLA trend */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Resolution vs SLA Target (Wall-clock hours, Closed tickets only)</h3>
        <p className="text-xs text-gray-400 mb-4">Each dot = one closed ticket. Dots above the target line = breach.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{['Ticket','Priority','Team','Technician','Created','Resolved','Elapsed','Target','SLA'].map(h=>(
                <th key={h} className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tickets.filter(t=>t.status==='Closed'||t.status==='Resolved').slice((resPage-1)*resPageSize,resPage*resPageSize).map(t=>{
                const tech = profiles.find(p=>p.id===t.assigned_to)
                const team = teams.find(te=>te.id===t.team_id)
                const sla  = getSLATargets(t)
                const elapsed = elapsedHours(t.created_at, t.updated_at)
                const breach  = elapsed > sla.resolve
                return (
                  <tr key={t.id} className={breach ? 'bg-red-50/40' : ''}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500">#{t.id.slice(-4)}</td>
                    <td className="px-3 py-2"><span className={`badge ${t.priority==='Critical'?'bg-red-100 text-red-700':t.priority==='High'?'bg-orange-100 text-orange-700':t.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{t.priority}</span></td>
                    <td className="px-3 py-2 text-xs text-gray-600">{team?.name.replace(' Support','')??'—'}</td>
                    <td className="px-3 py-2 text-xs text-gray-700">{tech?fullName(tech):'—'}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{new Date(t.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{new Date(t.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</td>
                    <td className={`px-3 py-2 font-semibold text-xs ${breach?'text-red-600':'text-green-600'}`}>{formatDuration(elapsed)}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{formatDuration(sla.resolve)}</td>
                    <td className="px-3 py-2">{breach?<span className="badge bg-red-100 text-red-700">Breach</span>:<span className="badge bg-green-100 text-green-700">Met</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {(() => { const total = tickets.filter(t=>t.status==='Closed'||t.status==='Resolved').length; return total > resPageSize && <Pagination total={total} page={resPage} pageSize={resPageSize} onPageChange={setResPage} onPageSizeChange={s=>{setResPageSize(s);setResPage(1)}} className="px-4 py-3 border-t border-gray-100"/> })()}
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// COMPARISON TAB
// ══════════════════════════════════════════════════════════════════════════════
function ComparisonTab({ allTickets }: { allTickets: Ticket[] }) {
  const [aP,setAP]=useState<ReportPeriod>('monthly')
  const [aCS,setACS]=useState(''); const [aCE,setACE]=useState('')
  const [bP,setBP]=useState<ReportPeriod>('monthly')
  const [bCS,setBCS]=useState(''); const [bCE,setBCE]=useState('')

  const { start: aStart, end: aEnd } = useMemo(()=>getDateRange(aP,aCS,aCE),[aP,aCS,aCE])
  const { start: bStart, end: bEnd } = useMemo(()=>{
    if (bP==='monthly') {
      const e=new Date(aStart); e.setDate(e.getDate()-1); e.setHours(23,59,59,999)
      const s=new Date(e); s.setDate(s.getDate()-29); s.setHours(0,0,0,0)
      return { start: s, end: e }
    }
    return getDateRange(bP,bCS,bCE)
  },[bP,bCS,bCE,aStart])

  const aT = useMemo(()=>filterPeriod(allTickets,aStart,aEnd),[allTickets,aStart,aEnd])
  const bT = useMemo(()=>filterPeriod(allTickets,bStart,bEnd),[allTickets,bStart,bEnd])
  const aS = useMemo(()=>computeStats(aT),[aT])
  const bS = useMemo(()=>computeStats(bT),[bT])

  const compData = [
    { name: 'Tickets',  A: aS.total,          B: bS.total },
    { name: 'Resolved', A: aS.resolved,        B: bS.resolved },
    { name: 'Backlog',  A: aS.backlog,         B: bS.backlog },
    { name: 'Breaches', A: aS.assignBreaches+aS.resolveBreaches, B: bS.assignBreaches+bS.resolveBreaches },
  ]

  const rows = [
    { label: 'Total Tickets',         a: aS.total,          b: bS.total,          inv: false,  fmt: (v:number)=>String(v) },
    { label: 'SLA Compliance',        a: aS.complianceRate, b: bS.complianceRate, inv: false,  fmt: (v:number)=>`${v}%` },
    { label: 'Tickets Resolved',      a: aS.resolved,       b: bS.resolved,       inv: false,  fmt: (v:number)=>String(v) },
    { label: 'Open Backlog',          a: aS.backlog,        b: bS.backlog,        inv: true,   fmt: (v:number)=>String(v) },
    { label: 'Assignment Breaches',   a: aS.assignBreaches, b: bS.assignBreaches, inv: true,   fmt: (v:number)=>String(v) },
    { label: 'Resolution Breaches',   a: aS.resolveBreaches,b: bS.resolveBreaches,inv: true,   fmt: (v:number)=>String(v) },
    { label: 'Avg Resolution Time',   a: aS.avgResolutionHours, b: bS.avgResolutionHours, inv: true, fmt: (v:number)=>v>0?formatDuration(v):'—' },
    { label: 'Critical Tickets',      a: aS.criticalCount,  b: bS.criticalCount,  inv: true,   fmt: (v:number)=>String(v) },
    { label: 'Pending (SLA Paused)',  a: aS.pendingCount,   b: bS.pendingCount,   inv: true,   fmt: (v:number)=>String(v) },
    { label: 'Awaiting Confirmation', a: aS.awaitingConf,   b: bS.awaitingConf,   inv: false,  fmt: (v:number)=>String(v) },
  ]

  const aLabel = `${aStart.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${aEnd.toLocaleDateString('en-US',{month:'short',day:'numeric'})}`
  const bLabel = `${bStart.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${bEnd.toLocaleDateString('en-US',{month:'short',day:'numeric'})}`

  return (
    <div className="space-y-5">
      {/* Period selectors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-4 border-2 border-lra-navy/20">
          <h3 className="text-sm font-semibold text-lra-navy mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-lra-navy text-white text-xs flex items-center justify-center font-bold">A</span>
            Period A — Current
          </h3>
          <PeriodSel period={aP} onChange={setAP} cStart={aCS} cEnd={aCE} onCS={setACS} onCE={setACE}/>
          <p className="text-xs text-gray-400 mt-2">{aLabel} · {aT.length} tickets</p>
        </div>
        <div className="card p-4 border-2 border-amber-200">
          <h3 className="text-sm font-semibold text-amber-700 mb-3 flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-amber-400 text-gray-800 text-xs flex items-center justify-center font-bold">B</span>
            Period B — Comparison
          </h3>
          <PeriodSel period={bP} onChange={setBP} cStart={bCS} cEnd={bCE} onCS={setBCS} onCE={setBCE}/>
          <p className="text-xs text-gray-400 mt-2">{bLabel} · {bT.length} tickets</p>
        </div>
      </div>

      {/* KPI comparison */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Tickets',   aV: aS.total,          bV: bS.total,          inv: false },
          { label: 'SLA Compliance',  aV: aS.complianceRate, bV: bS.complianceRate, inv: false, suffix:'%' },
          { label: 'Resolved',        aV: aS.resolved,       bV: bS.resolved,       inv: false },
          { label: 'Breaches',        aV: aS.assignBreaches+aS.resolveBreaches, bV: bS.assignBreaches+bS.resolveBreaches, inv: true },
        ].map(c=>(
          <div key={c.label} className="card p-4">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">{c.label}</p>
            <div className="flex items-end gap-4">
              <div><span className="text-xs font-bold text-lra-navy">A</span>
                <div className="text-2xl font-bold text-lra-navy">{c.aV}{c.suffix??''}</div></div>
              <div><span className="text-xs font-bold text-amber-600">B</span>
                <div className="text-2xl font-bold text-amber-600">{c.bV}{c.suffix??''}</div></div>
              <Delta a={c.aV} b={c.bV} inverse={c.inv}/>
            </div>
          </div>
        ))}
      </div>

      {/* Bar comparison chart */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-1">Period A vs Period B</h3>
        <p className="text-xs text-gray-400 mb-4">
          <span className="font-semibold text-lra-navy">A:</span> {aLabel} &nbsp;·&nbsp; <span className="font-semibold text-amber-600">B:</span> {bLabel}
        </p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={compData} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:12}}/><YAxis tick={{fontSize:12}} allowDecimals={false}/>
            <Tooltip/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar dataKey="A" name={`A: ${aLabel}`} fill={C.primary} radius={[3,3,0,0]}/>
            <Bar dataKey="B" name={`B: ${bLabel}`} fill="#d97706"   radius={[3,3,0,0]}/>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Full comparison table */}
      <div className="card">
        <div className="px-5 py-4 border-b border-gray-100"><h3 className="text-sm font-semibold text-gray-700">Full Metric Comparison</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Metric</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-lra-navy uppercase tracking-wide">Period A</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-amber-600 uppercase tracking-wide">Period B</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Change</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Better when</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(r=>(
                <tr key={r.label} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-700">{r.label}</td>
                  <td className="px-4 py-3 font-semibold text-lra-navy">{r.fmt(r.a)}</td>
                  <td className="px-4 py-3 font-semibold text-amber-600">{r.fmt(r.b)}</td>
                  <td className="px-4 py-3"><Delta a={r.a} b={r.b} inverse={r.inv}/></td>
                  <td className="px-4 py-3 text-xs text-gray-400">{r.inv?'Lower':'Higher'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Team comparison */}
      <div className="card p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-4">Team SLA Compliance — A vs B</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={teams.map(team=>({
            name: team.name.replace(' Support',''),
            A: aT.filter(t=>t.team_id===team.id).length ? Math.round(((aT.filter(t=>t.team_id===team.id).length - aT.filter(t=>t.team_id===team.id&&(isBreach(t,'assign')||isBreach(t,'resolve'))).length)/aT.filter(t=>t.team_id===team.id).length)*100) : 100,
            B: bT.filter(t=>t.team_id===team.id).length ? Math.round(((bT.filter(t=>t.team_id===team.id).length - bT.filter(t=>t.team_id===team.id&&(isBreach(t,'assign')||isBreach(t,'resolve'))).length)/bT.filter(t=>t.team_id===team.id).length)*100) : 100,
          }))} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
            <XAxis dataKey="name" tick={{fontSize:12}}/><YAxis domain={[0,100]} tick={{fontSize:12}}/>
            <Tooltip formatter={(v:number)=>`${v}%`}/><Legend wrapperStyle={{fontSize:12}}/>
            <Bar dataKey="A" name="Period A" fill={C.primary} radius={[3,3,0,0]}/>
            <Bar dataKey="B" name="Period B" fill="#d97706"   radius={[3,3,0,0]}/>
          </BarChart>
        </ResponsiveContainer>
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
  const [teamF,    setTeamF]    = useState('')
  const [techF,    setTechF]    = useState('')
  const [priF,     setPriF]     = useState('')
  const [statusF,  setStatusF]  = useState('')
  const [sort,     setSort]     = useState<'created_at'|'priority'|'status'>('created_at')

  const filtered = useMemo(() => {
    let r = allTickets
    if (dateFrom) { const s=new Date(dateFrom+'T00:00:00').getTime(); r=r.filter(t=>new Date(t.created_at).getTime()>=s) }
    if (dateTo)   { const e=new Date(dateTo+'T23:59:59').getTime();   r=r.filter(t=>new Date(t.created_at).getTime()<=e) }
    if (teamF)    r=r.filter(t=>t.team_id===teamF)
    if (techF)    r=r.filter(t=>t.assigned_to===techF)
    if (priF)     r=r.filter(t=>t.priority===priF)
    if (statusF)  r=r.filter(t=>t.status===statusF)
    return [...r].sort((a,b)=>{
      if (sort==='created_at') return new Date(b.created_at).getTime()-new Date(a.created_at).getTime()
      if (sort==='priority') { const o=['Critical','High','Medium','Low']; return o.indexOf(a.priority)-o.indexOf(b.priority) }
      return a.status.localeCompare(b.status)
    })
  }, [allTickets, dateFrom, dateTo, teamF, techF, priF, statusF, sort])

  const fStats = useMemo(()=>computeStats(filtered),[filtered])
  const techs  = profiles.filter(p=>p.role==='technician'&&p.is_active)
  const statuses: TicketStatus[] = ['Submitted','Open','Assigned','In Progress','Pending','Awaiting Confirmation','Resolved','Closed']

  return (
    <div className="space-y-5">
      {/* Filters */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-4"><Filter size={15} className="text-gray-400"/><h3 className="text-sm font-semibold text-gray-700">Report Filters</h3></div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="label">From Date</label>
            <input type="date" value={dateFrom} onChange={e=>setDateFrom(e.target.value)} className="input text-sm"/>
          </div>
          <div>
            <label className="label">To Date</label>
            <input type="date" value={dateTo} onChange={e=>setDateTo(e.target.value)} className="input text-sm"/>
          </div>
          <div>
            <label className="label">Team</label>
            <select value={teamF} onChange={e=>setTeamF(e.target.value)} className="input text-sm">
              <option value="">All Teams</option>
              {teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Technician</label>
            <select value={techF} onChange={e=>setTechF(e.target.value)} className="input text-sm">
              <option value="">All Techs</option>
              {techs.map(p=><option key={p.id} value={p.id}>{fullName(p)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Priority</label>
            <select value={priF} onChange={e=>setPriF(e.target.value)} className="input text-sm">
              <option value="">All Priorities</option>
              {(['Critical','High','Medium','Low'] as TicketPriority[]).map(p=><option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select value={statusF} onChange={e=>setStatusF(e.target.value)} className="input text-sm">
              <option value="">All Statuses</option>
              {statuses.map(s=><option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div className="flex items-center gap-3 mt-3">
          <button onClick={()=>{setDateFrom('');setDateTo('');setTeamF('');setTechF('');setPriF('');setStatusF('')}}
            className="btn-secondary text-xs">Clear Filters</button>
          <span className="text-xs text-gray-400">{filtered.length} ticket{filtered.length!==1?'s':''} matched</span>
        </div>
      </div>

      {/* Quick stats */}
      {filtered.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPI label="Matched Tickets"  value={fStats.total}             sub="filtered results"/>
          <KPI label="SLA Compliance"   value={`${fStats.complianceRate}%`}
            cls={fStats.complianceRate>=90?'text-green-600':fStats.complianceRate>=70?'text-yellow-600':'text-red-600'}/>
          <KPI label="Avg Resolution"   value={fStats.avgResolutionHours>0?formatDuration(fStats.avgResolutionHours):'—'} sub={`${fStats.resolved} resolved`}/>
          <KPI label="Breaches"         value={fStats.assignBreaches+fStats.resolveBreaches}
            cls={(fStats.assignBreaches+fStats.resolveBreaches)>0?'text-red-600':'text-green-600'}/>
        </div>
      )}

      {/* Sort selector */}
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-500">Sort by:</span>
        {(['created_at','priority','status'] as const).map(s=>(
          <button key={s} onClick={()=>setSort(s)}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${sort===s?'bg-lra-navy text-white':'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {s==='created_at'?'Date':s.charAt(0).toUpperCase()+s.slice(1)}
          </button>
        ))}
      </div>

      {/* Results table */}
      <div className="card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>{['#','Title','Status','Priority','Team','Technician','Created','Elapsed','SLA','Breach'].map(h=>(
                <th key={h} className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.length===0?(
                <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-400 text-sm">No tickets match the selected filters.</td></tr>
              ):filtered.map(t=>{
                const tech   = profiles.find(p=>p.id===t.assigned_to)
                const team   = teams.find(te=>te.id===t.team_id)
                const sla    = getSLATargets(t)
                const elapsed= elapsedHours(t.created_at, ['Closed','Resolved'].includes(t.status)?t.updated_at:undefined)
                const aB     = isBreach(t,'assign'); const rB = isBreach(t,'resolve'); const anyB = aB||rB
                return (
                  <tr key={t.id} className={anyB?'bg-red-50/30 hover:bg-red-50/50':'hover:bg-gray-50'}>
                    <td className="px-3 py-2 font-mono text-xs text-gray-500">#{t.id.slice(-4)}</td>
                    <td className="px-3 py-2 font-medium text-gray-800 max-w-xs truncate" title={t.title}>{t.title}</td>
                    <td className="px-3 py-2"><span className={`badge text-xs`} style={{background:STATUS_COLOR[t.status]+'22',color:STATUS_COLOR[t.status]}}>{t.status}</span></td>
                    <td className="px-3 py-2"><span className={`badge ${t.priority==='Critical'?'bg-red-100 text-red-700':t.priority==='High'?'bg-orange-100 text-orange-700':t.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{t.priority}</span></td>
                    <td className="px-3 py-2 text-xs text-gray-600">{team?.name.replace(' Support','')??' —'}</td>
                    <td className="px-3 py-2 text-xs text-gray-700">{tech?fullName(tech):'Unassigned'}</td>
                    <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">{new Date(t.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'2-digit'})}</td>
                    <td className={`px-3 py-2 text-xs font-semibold ${anyB?'text-red-600':'text-gray-700'}`}>{formatDuration(Math.round(elapsed))}</td>
                    <td className="px-3 py-2 text-xs text-gray-400">{formatDuration(sla.resolve)}</td>
                    <td className="px-3 py-2">{anyB?<span className="badge bg-red-100 text-red-700 text-xs">{aB&&rB?'Both':aB?'Assign':'Resolve'}</span>:<span className="badge bg-green-100 text-green-700 text-xs">Met</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {filtered.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-400">
            Showing {filtered.length} tickets · <button onClick={()=>window.print()} className="text-lra-navy underline hover:no-underline">Print / Export</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════════════════════
export function SLAReports() {
  const { tickets }          = useTickets()
  const [tab, setTab]        = useState<ReportView>('summary')
  const [period, setPeriod]  = useState<ReportPeriod>('monthly')
  const [cStart, setCStart]  = useState('')
  const [cEnd,   setCEnd]    = useState('')

  const { start, end }  = useMemo(()=>getDateRange(period,cStart,cEnd),[period,cStart,cEnd])
  const filtered        = useMemo(()=>filterPeriod(tickets,start,end),[tickets,start,end])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2"><TrendingUp size={22} className="text-lra-navy"/> SLA &amp; Management Reports</h1>
        <p className="text-sm text-gray-500 mt-0.5">Performance analytics, SLA tracking, and decision-support reports</p>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap
              ${tab===t.id?'bg-white shadow-sm text-lra-navy':'text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Period selector — hidden for tabs that have their own */}
      {tab !== 'comparison' && tab !== 'custom' && (
        <div className="card px-4 py-3">
          <PeriodSel period={period} onChange={setPeriod} cStart={cStart} cEnd={cEnd} onCS={setCStart} onCE={setCEnd}/>
          {filtered.length > 0 && (
            <p className="text-xs text-gray-400 mt-2">
              {start.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})} — {end.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'})} · <strong>{filtered.length}</strong> ticket{filtered.length!==1?'s':''}
            </p>
          )}
        </div>
      )}

      {/* Tab content */}
      {tab === 'summary'     && <SummaryTab     tickets={filtered}/>}
      {tab === 'teams'       && <TeamsTab       tickets={filtered}/>}
      {tab === 'technicians' && <TechniciansTab tickets={filtered}/>}
      {tab === 'trends'      && <TrendsTab      tickets={filtered} start={start} end={end} period={period} cStart={cStart} cEnd={cEnd}/>}
      {tab === 'comparison'  && <ComparisonTab  allTickets={tickets}/>}
      {tab === 'custom'      && <CustomTab      allTickets={tickets}/>}
    </div>
  )
}
