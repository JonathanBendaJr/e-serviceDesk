import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react'
import { useTickets }   from '../context/TicketContext'
import { useOrg }       from '../context/OrgContext'
import { profiles, teams, teamMembers, fullName, getProfile } from '../data/mock'
import { calcScore, BASE_POINTS, getSLATargets, elapsedHours, isBreach, formatDuration } from '../utils'
import type { Ticket, TicketPriority } from '../types'
import { Maximize2, Minimize2, RefreshCw } from 'lucide-react'

// ── Scoring helpers (mirror Scorecards.tsx) ───────────────────────────────────
function ticketScore(t: Ticket) {
  return calcScore(BASE_POINTS[t.priority] ?? 4, elapsedHours(t.created_at, t.updated_at), getSLATargets(t).resolve)
}

const PRI_COLOR: Record<TicketPriority, string> = {
  Critical: '#ef4444', High: '#f97316', Medium: '#eab308', Low: '#22c55e',
}
const PRI_BG: Record<TicketPriority, string> = {
  Critical: 'rgba(239,68,68,.18)', High: 'rgba(249,115,22,.18)',
  Medium: 'rgba(234,179,8,.18)',   Low: 'rgba(34,197,94,.18)',
}

// SLA urgency: fraction of SLA resolve time consumed (for active tickets)
function slaFraction(t: Ticket): number {
  if (t.status === 'Closed' || t.status === 'Resolved') return 0
  const elapsed = elapsedHours(t.created_at)
  const target  = getSLATargets(t).resolve
  return target > 0 ? elapsed / target : 0
}

function slaRemaining(t: Ticket): string {
  const elapsed = elapsedHours(t.created_at)
  const target  = getSLATargets(t).resolve
  const rem = target - elapsed
  if (rem <= 0) return 'Overdue'
  return `${formatDuration(rem)} left`
}

// ── Medal renderer ─────────────────────────────────────────────────────────────
const MEDALS = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣']
const HONOR_COLORS = [
  { ring: '#FFD700', glow: 'rgba(255,215,0,.35)', badge: '#b7791f', title: 'gold' },
  { ring: '#C0C0C0', glow: 'rgba(192,192,192,.35)', badge: '#6b7280', title: 'silver' },
  { ring: '#CD7F32', glow: 'rgba(205,127,50,.35)', badge: '#92400e', title: 'bronze' },
  { ring: '#38bdf8', glow: 'rgba(56,189,248,.20)', badge: '#0369a1', title: 'blue' },
  { ring: '#a78bfa', glow: 'rgba(167,139,250,.20)', badge: '#6d28d9', title: 'violet' },
]

// ── Status colour map ─────────────────────────────────────────────────────────
const STATUS_DOT: Record<string, string> = {
  'Submitted':            '#94a3b8',
  'Open':                 '#38bdf8',
  'Assigned':             '#818cf8',
  'In Progress':          '#fb923c',
  'Pending':              '#facc15',
  'Resolved':             '#4ade80',
  'Awaiting Confirmation':'#34d399',
  'Closed':               '#6ee7b7',
}

// ── Top Performers period types ───────────────────────────────────────────────
type PerfPeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom' | 'compare'
type NavPeriod  = Exclude<PerfPeriod, 'custom' | 'compare'>

const PERF_TABS: { value: PerfPeriod; label: string }[] = [
  { value: 'weekly',    label: 'Weekly'    },
  { value: 'biweekly',  label: 'Bi-Weekly' },
  { value: 'monthly',   label: 'Monthly'   },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly',    label: 'Yearly'    },
  { value: 'custom',    label: 'Custom'    },
  { value: 'compare',   label: '⇄ Compare' },
]
const NAV_PERIODS = PERF_TABS.filter(t => t.value !== 'custom' && t.value !== 'compare') as { value: NavPeriod; label: string }[]

function getPerfRange(period: NavPeriod, offset: number): { start: Date; end: Date; label: string } {
  const n = new Date()
  switch (period) {
    case 'weekly': {
      const mon = new Date(n)
      mon.setDate(n.getDate() - ((n.getDay() + 6) % 7) + offset * 7)
      mon.setHours(0,0,0,0)
      const sun = new Date(mon); sun.setDate(mon.getDate() + 6); sun.setHours(23,59,59,999)
      return { start: mon, end: sun, label: `Wk ${mon.toLocaleDateString('en-US',{month:'short',day:'numeric'})}` }
    }
    case 'biweekly': {
      const end = new Date(n); end.setDate(n.getDate() + offset * 14); end.setHours(23,59,59,999)
      const start = new Date(end); start.setDate(end.getDate() - 13); start.setHours(0,0,0,0)
      return { start, end, label: `${start.toLocaleDateString('en-US',{month:'short',day:'numeric'})}–${end.toLocaleDateString('en-US',{month:'short',day:'numeric'})}` }
    }
    case 'monthly': {
      const start = new Date(n.getFullYear(), n.getMonth() + offset, 1)
      const end   = new Date(n.getFullYear(), n.getMonth() + offset + 1, 0, 23,59,59,999)
      return { start, end, label: start.toLocaleDateString('en-US',{month:'long',year:'numeric'}) }
    }
    case 'quarterly': {
      const totalQ = Math.floor(n.getMonth() / 3) + offset
      const yr     = n.getFullYear() + Math.floor(totalQ / 4)
      const qn     = ((totalQ % 4) + 4) % 4
      const start  = new Date(yr, qn * 3, 1)
      const end    = new Date(yr, qn * 3 + 3, 0, 23,59,59,999)
      return { start, end, label: `Q${qn+1} ${yr}` }
    }
    case 'yearly': {
      const yr = n.getFullYear() + offset
      return { start: new Date(yr,0,1), end: new Date(yr,11,31,23,59,59,999), label: String(yr) }
    }
  }
}

function computeTop5(res: Ticket[]) {
  const techs = profiles.filter(p => p.role === 'technician' && p.is_active)
  return techs.map(tech => {
    const myRes   = res.filter(t => t.assigned_to === tech.id)
    const score   = Math.round(myRes.reduce((acc, t) => acc + ticketScore(t), 0))
    const slaMet  = myRes.filter(t => !isBreach(t, 'resolve')).length
    const slaRate = myRes.length ? Math.round(slaMet / myRes.length * 100) : 100
    const sf      = myRes.filter(t => elapsedHours(t.created_at, t.updated_at) <= getSLATargets(t).resolve / 2).length
    return { id: tech.id, name: fullName(tech), score, resolved: myRes.length, slaRate, sf }
  }).filter(s => s.resolved > 0).sort((a, b) => b.score - a.score).slice(0, 5)
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
export function Display() {
  const { tickets }   = useTickets()
  const { orgProfile } = useOrg()
  const [now, setNow] = useState(new Date())
  const [fullscreen, setFullscreen] = useState(false)
  const [tick, setTick] = useState(0)      // force-refresh for time-dependent metrics
  const [spinning, setSpinning] = useState(false)
  // Top Performers period selector
  const [perfPeriod,  setPerfPeriod]  = useState<PerfPeriod>('monthly')
  const [perfOffset,  setPerfOffset]  = useState(0)       // 0 = current period
  const [customStart, setCustomStart] = useState('')
  const [customEnd,   setCustomEnd]   = useState('')
  // Compare mode — period A and B each have their own type + offset
  const [cmpAPeriod, setCmpAPeriod] = useState<NavPeriod>('monthly')
  const [cmpAOffset, setCmpAOffset] = useState(0)
  const [cmpBPeriod, setCmpBPeriod] = useState<NavPeriod>('monthly')
  const [cmpBOffset, setCmpBOffset] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)

  // Live clock — updates every second; also drives SLA fraction re-computation
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
      setTick(t => t + 1)   // keep time-sensitive useMemo hooks current
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // Auto-refresh every 30 s — flash the refresh icon to signal the data was reloaded
  useEffect(() => {
    const id = setInterval(() => {
      setSpinning(true)
      setTimeout(() => setSpinning(false), 800)
    }, 30_000)
    return () => clearInterval(id)
  }, [])

  // Manual refresh handler
  const handleRefresh = useCallback(() => {
    setTick(t => t + 1)
    setSpinning(true)
    setTimeout(() => setSpinning(false), 800)
  }, [])

  // Fullscreen API
  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen?.()
      setFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setFullscreen(false)
    }
  }, [])
  useEffect(() => {
    const handler = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [])

  // ── Computed data ────────────────────────────────────────────────────────────
  const active   = useMemo(() => tickets.filter(t => t.status !== 'Closed' && t.status !== 'Resolved'), [tickets, tick])
  const resolved = useMemo(() => tickets.filter(t => t.status === 'Closed' || t.status === 'Resolved'), [tickets, tick])
  const today    = useMemo(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0)
    return resolved.filter(t => new Date(t.updated_at) >= d).length
  }, [resolved])

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = {}
    tickets.forEach(t => { map[t.status] = (map[t.status] ?? 0) + 1 })
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [tickets, tick])

  // SLA breach alerts — active tickets sorted by urgency (fraction descending)
  const atRisk = useMemo(() =>
    active
      .filter(t => { const f = slaFraction(t); return f >= 0.70 && f < 1.0 })
      .sort((a, b) => slaFraction(b) - slaFraction(a))
      .slice(0, 8),
    [active, tick])

  const breached = useMemo(() =>
    active
      .filter(t => slaFraction(t) >= 1.0 || isBreach(t, 'resolve'))
      .sort((a, b) => slaFraction(b) - slaFraction(a))
      .slice(0, 8),
    [active, tick])

  // Top 10 technicians — by highest number of active (non-resolved) assigned tickets
  const ACTIVE_STATUSES = ['Submitted', 'Open', 'Assigned', 'In Progress', 'Pending']
  const top10Techs = useMemo(() => {
    const techs = profiles.filter(p => p.role === 'technician' && p.is_active)
    return techs.map(tech => {
      const myActive  = tickets.filter(t => t.assigned_to === tech.id && ACTIVE_STATUSES.includes(t.status))
      const critHigh  = myActive.filter(t => t.priority === 'Critical' || t.priority === 'High').length
      const oldestAge = myActive.length
        ? Math.max(...myActive.map(t => elapsedHours(t.created_at)))
        : 0
      const teamName  = (tech.team_ids ?? []).map(tid => teams.find(t => t.id === tid)?.name?.replace(' Support', '')).filter(Boolean).join(', ') || '—'
      return { id: tech.id, name: fullName(tech), teamName, active: myActive.length, critHigh, oldestAge }
    }).filter(s => s.active > 0).sort((a, b) => b.active - a.active).slice(0, 10)
  }, [tickets, tick])

  // ── Top Performers period computation ───────────────────────────────────────
  const perfRange = useMemo(() => {
    if (perfPeriod === 'custom') {
      const s = customStart ? new Date(customStart + 'T00:00:00') : new Date(now.getFullYear(), now.getMonth(), 1)
      const e = customEnd   ? new Date(customEnd   + 'T23:59:59') : new Date()
      return { start: s, end: e, label: customStart && customEnd ? `${customStart} → ${customEnd}` : 'Custom Range' }
    }
    if (perfPeriod === 'compare') return { start: new Date(0), end: new Date(), label: '' }
    return getPerfRange(perfPeriod as NavPeriod, perfOffset)
  }, [perfPeriod, perfOffset, customStart, customEnd, now])

  const perfResolved = useMemo(() => {
    if (perfPeriod === 'compare') return []
    return resolved.filter(t => {
      const ts = new Date(t.updated_at).getTime()
      return ts >= perfRange.start.getTime() && ts <= perfRange.end.getTime()
    })
  }, [resolved, perfRange, perfPeriod, tick])

  const top5Stars = useMemo(() => computeTop5(perfResolved), [perfResolved, tick])

  // Compare mode — two independent periods
  const cmpARangeData = useMemo(() => getPerfRange(cmpAPeriod, cmpAOffset), [cmpAPeriod, cmpAOffset])
  const cmpBRangeData = useMemo(() => getPerfRange(cmpBPeriod, cmpBOffset), [cmpBPeriod, cmpBOffset])
  const top5StarsA = useMemo(() => computeTop5(
    resolved.filter(t => { const ts = new Date(t.updated_at).getTime(); return ts >= cmpARangeData.start.getTime() && ts <= cmpARangeData.end.getTime() })
  ), [resolved, cmpARangeData, tick])
  const top5StarsB = useMemo(() => computeTop5(
    resolved.filter(t => { const ts = new Date(t.updated_at).getTime(); return ts >= cmpBRangeData.start.getTime() && ts <= cmpBRangeData.end.getTime() })
  ), [resolved, cmpBRangeData, tick])

  const slaOverallRate = useMemo(() => {
    if (!resolved.length) return 100
    const met = resolved.filter(t => !isBreach(t, 'resolve')).length
    return Math.round(met / resolved.length * 100)
  }, [resolved, tick])

  const orgAcronym = orgProfile?.acronym || 'IT'
  const orgName    = orgProfile?.name    || 'IT Department'

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <div ref={rootRef} style={{ background: '#070c1a', minHeight: '100vh', display: 'flex', flexDirection: 'column', fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif", color: '#e2e8f0', overflow: 'hidden' }}>

      {/* ── HEADER ─────────────────────────────────────────────────────────────── */}
      <header style={{ background: 'linear-gradient(90deg, #0d1535 0%, #111827 50%, #0d1535 100%)', borderBottom: '1px solid rgba(255,255,255,.07)', padding: '12px 28px', display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
        {/* Org logo — real image if uploaded, otherwise coloured initials */}
        {orgProfile.logoUrl ? (
          <img
            src={orgProfile.logoUrl}
            alt={orgAcronym}
            style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'contain', background: 'rgba(255,255,255,0.08)', padding: 4, flexShrink: 0 }}
          />
        ) : (
          <div style={{ width: 48, height: 48, borderRadius: 10, background: 'linear-gradient(135deg,#1a237e,#3949ab)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 16, color: '#fff', letterSpacing: 1, flexShrink: 0 }}>
            {orgAcronym.slice(0, 2)}
          </div>
        )}
        <div>
          <div style={{ fontSize: 11, letterSpacing: 3, color: '#94a3b8', textTransform: 'uppercase', marginBottom: 2 }}>{orgName}</div>
          <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: 1, background: 'linear-gradient(90deg,#60a5fa,#a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            IT SERVICE DESK — LIVE DASHBOARD
          </div>
        </div>
        {/* Blinking dot */}
        <div style={{ marginLeft: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 8px #22c55e', animation: 'pulse 2s infinite' }} />
          <span style={{ fontSize: 11, color: '#22c55e', letterSpacing: 1, textTransform: 'uppercase' }}>LIVE</span>
        </div>
        <div style={{ flex: 1 }} />
        {/* Clock */}
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 28, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: '#f8fafc', letterSpacing: 2 }}>
            {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
          <div style={{ fontSize: 11, color: '#94a3b8', letterSpacing: 1, textAlign: 'right' }}>
            {now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
        </div>
        {/* Controls */}
        <div style={{ display: 'flex', gap: 8, marginLeft: 20 }}>
          <button onClick={handleRefresh} title="Refresh data"
            style={{ background: spinning ? 'rgba(96,165,250,.18)' : 'rgba(255,255,255,.07)', border: `1px solid ${spinning ? 'rgba(96,165,250,.4)' : 'rgba(255,255,255,.12)'}`, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', color: spinning ? '#60a5fa' : '#94a3b8', display: 'flex', alignItems: 'center', gap: 4, transition: 'background .2s, border-color .2s, color .2s' }}>
            <RefreshCw size={14} style={{ animation: spinning ? 'spin 0.7s linear infinite' : 'none' }} />
          </button>
          <button onClick={toggleFullscreen} title="Toggle Fullscreen"
            style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 8, padding: '6px 10px', cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
            {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </header>

      {/* ── MAIN CONTENT ───────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '260px 1fr 300px', gridTemplateRows: '1fr', gap: 1, background: 'rgba(255,255,255,.04)', overflow: 'hidden', minHeight: 0 }}>

        {/* ── LEFT: Ticket Summary + Status ──────────────────────────────────── */}
        <div style={{ background: '#0a1020', padding: 18, display: 'flex', flexDirection: 'column', gap: 14, overflow: 'hidden' }}>
          <SectionLabel label="TICKET SUMMARY" icon="📊" />

          {/* KPI Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <KpiTile label="Total" value={tickets.length}  color="#60a5fa" bg="rgba(96,165,250,.12)" />
            <KpiTile label="Active"   value={active.length}   color="#fb923c" bg="rgba(251,146,60,.12)" />
            <KpiTile label="Resolved" value={resolved.length} color="#4ade80" bg="rgba(74,222,128,.12)" />
            <KpiTile label="Closed Today" value={today}       color="#34d399" bg="rgba(52,211,153,.12)" />
          </div>

          {/* SLA Rate */}
          <div style={{ background: 'rgba(255,255,255,.04)', borderRadius: 12, padding: '12px 14px', border: '1px solid rgba(255,255,255,.07)' }}>
            <div style={{ fontSize: 10, letterSpacing: 2, color: '#64748b', textTransform: 'uppercase', marginBottom: 6 }}>SLA Compliance</div>
            <div style={{ fontSize: 36, fontWeight: 900, color: slaOverallRate >= 90 ? '#4ade80' : slaOverallRate >= 70 ? '#facc15' : '#f87171' }}>
              {slaOverallRate}%
            </div>
            <div style={{ marginTop: 6, height: 6, background: 'rgba(255,255,255,.08)', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${slaOverallRate}%`, borderRadius: 99, background: slaOverallRate >= 90 ? '#22c55e' : slaOverallRate >= 70 ? '#eab308' : '#ef4444', transition: 'width .6s ease' }} />
            </div>
            <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>{resolved.length} resolved tickets</div>
          </div>

          {/* At Risk / Breached count */}
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1, background: 'rgba(234,179,8,.1)', border: '1px solid rgba(234,179,8,.25)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#facc15' }}>{atRisk.length}</div>
              <div style={{ fontSize: 10, color: '#ca8a04', letterSpacing: 1, textTransform: 'uppercase' }}>At Risk</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.25)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#f87171' }}>{breached.length}</div>
              <div style={{ fontSize: 10, color: '#dc2626', letterSpacing: 1, textTransform: 'uppercase' }}>Breached</div>
            </div>
          </div>

          {/* Status breakdown */}
          <div style={{ flex: 1, background: 'rgba(255,255,255,.03)', borderRadius: 12, padding: '12px 14px', border: '1px solid rgba(255,255,255,.06)', overflowY: 'auto', minHeight: 0 }}>
            <div style={{ fontSize: 10, letterSpacing: 2, color: '#64748b', textTransform: 'uppercase', marginBottom: 10 }}>By Status</div>
            {statusCounts.map(([status, count]) => (
              <div key={status} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_DOT[status] ?? '#94a3b8', flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 12, color: '#cbd5e1' }}>{status}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: '#f1f5f9' }}>{count}</span>
                <div style={{ width: 50, height: 4, background: 'rgba(255,255,255,.08)', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.round(count / tickets.length * 100)}%`, background: STATUS_DOT[status] ?? '#94a3b8', borderRadius: 99 }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── CENTER: Top 10 Technicians ─────────────────────────────────────── */}
        <div style={{ background: '#0a1020', padding: 18, display: 'flex', flexDirection: 'column', gap: 14, overflow: 'hidden' }}>
          <SectionLabel label="TOP 10 TECHNICIANS — ACTIVE WORKLOAD" icon="🏅" />
          <div style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}>
            {top10Techs.length === 0 ? (
              <EmptyState msg="All tickets resolved — no active workload" />
            ) : top10Techs.map((tech, i) => (
              <TechRow key={tech.id} rank={i} tech={tech} />
            ))}
          </div>
          {/* Footer legend */}
          <div style={{ display: 'flex', gap: 16, padding: '8px 12px', background: 'rgba(255,255,255,.03)', borderRadius: 8, flexShrink: 0 }}>
            {[{ col: '#60a5fa', label: 'Team' }, { col: '#4ade80', label: 'Active' }, { col: '#f87171', label: 'Crit/High' }, { col: '#facc15', label: 'Oldest' }].map(l => (
              <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: l.col }} />
                <span style={{ fontSize: 10, color: '#64748b' }}>{l.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── RIGHT: SLA Alerts ─────────────────────────────────────────────── */}
        <div style={{ background: '#0a1020', padding: 18, display: 'flex', flexDirection: 'column', gap: 14, overflow: 'hidden' }}>
          {/* At Risk */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <SectionLabel label="⚠️ SLA AT RISK (≥70%)" icon="" />
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
              {atRisk.length === 0 ? <EmptyState msg="No tickets at risk" /> : atRisk.map(t => <AlertRow key={t.id} ticket={t} variant="warning" />)}
            </div>
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: 'rgba(255,255,255,.06)', flexShrink: 0 }} />

          {/* Breached */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <SectionLabel label="🔴 SLA BREACHED" icon="" />
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
              {breached.length === 0 ? <EmptyState msg="No SLA breaches" color="#4ade80" /> : breached.map(t => <AlertRow key={t.id} ticket={t} variant="danger" />)}
            </div>
          </div>
        </div>
      </div>

      {/* ── BOTTOM: Top Performers ─────────────────────────────────────────── */}
      <div style={{ background: 'linear-gradient(90deg,#0d1535 0%,#0f172a 50%,#0d1535 100%)', borderTop: '1px solid rgba(255,255,255,.07)', padding: '8px 20px 10px', flexShrink: 0 }}>

        {/* ── Row 1: Title + Period tabs + Navigation ─────────────────────── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 8 }}>

          {/* Trophy title */}
          <div style={{ flexShrink: 0 }}>
            <div style={{ fontSize: 9, letterSpacing: 3, color: '#475569', textTransform: 'uppercase' }}>Service Delivery</div>
            <div style={{ fontSize: 13, fontWeight: 900, letterSpacing: 1, background: 'linear-gradient(90deg,#FFD700,#fbbf24)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', whiteSpace: 'nowrap' }}>
              🏆 TOP PERFORMERS
            </div>
          </div>

          {/* Period tabs */}
          <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
            {PERF_TABS.map(tab => {
              const active = perfPeriod === tab.value
              return (
                <button key={tab.value}
                  onClick={() => { setPerfPeriod(tab.value); setPerfOffset(0) }}
                  style={{ padding: '3px 9px', fontSize: 10, fontWeight: 700, borderRadius: 5, cursor: 'pointer', letterSpacing: 0.5, border: `1px solid ${active ? 'rgba(96,165,250,.4)' : 'rgba(255,255,255,.1)'}`, background: active ? 'rgba(96,165,250,.18)' : 'rgba(255,255,255,.04)', color: active ? '#60a5fa' : '#475569', transition: 'all .15s' }}>
                  {tab.label}
                </button>
              )
            })}
          </div>

          {/* Navigation controls — right side */}
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>

            {/* Normal single-period navigation */}
            {perfPeriod !== 'custom' && perfPeriod !== 'compare' && (() => {
              const navBtn = (onClick: ()=>void, lbl: string, disabled: boolean) => (
                <button onClick={onClick} disabled={disabled}
                  style={{ background: disabled?'rgba(255,255,255,.03)':'rgba(255,255,255,.07)', border:'1px solid rgba(255,255,255,.1)', borderRadius:4, width:20, height:20, cursor:disabled?'default':'pointer', color:disabled?'#374151':'#94a3b8', fontSize:13, display:'flex', alignItems:'center', justifyContent:'center', padding:0 }}>
                  {lbl}
                </button>
              )
              return (
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  {navBtn(() => setPerfOffset(o => o - 1), '‹', false)}
                  <span style={{ fontSize:11, fontWeight:700, color:'#94a3b8', whiteSpace:'nowrap', minWidth:120, textAlign:'center' }}>
                    {perfRange.label}
                    {perfOffset === 0 && <span style={{ marginLeft:5, color:'#22c55e', fontSize:8 }}>● NOW</span>}
                  </span>
                  {navBtn(() => setPerfOffset(o => Math.min(0, o+1)), '›', perfOffset === 0)}
                </div>
              )
            })()}

            {/* Custom date range inputs */}
            {perfPeriod === 'custom' && (
              <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ fontSize:9, color:'#475569', letterSpacing:1, textTransform:'uppercase' }}>From</span>
                <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)}
                  style={{ background:'rgba(255,255,255,.07)', border:'1px solid rgba(255,255,255,.12)', borderRadius:6, padding:'2px 7px', color:'#e2e8f0', fontSize:11, outline:'none' }} />
                <span style={{ fontSize:9, color:'#475569', letterSpacing:1, textTransform:'uppercase' }}>To</span>
                <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)}
                  style={{ background:'rgba(255,255,255,.07)', border:'1px solid rgba(255,255,255,.12)', borderRadius:6, padding:'2px 7px', color:'#e2e8f0', fontSize:11, outline:'none' }} />
              </div>
            )}

            {/* Compare period selectors */}
            {perfPeriod === 'compare' && (() => {
              const selStyle: React.CSSProperties = { background:'rgba(255,255,255,.07)', border:'1px solid rgba(255,255,255,.12)', borderRadius:5, padding:'2px 5px', color:'#e2e8f0', fontSize:10, outline:'none', cursor:'pointer' }
              const navBtn = (onClick:()=>void, lbl:string, dis:boolean) => (
                <button onClick={onClick} disabled={dis}
                  style={{ background:dis?'rgba(255,255,255,.03)':'rgba(255,255,255,.07)', border:'1px solid rgba(255,255,255,.1)', borderRadius:4, width:18, height:18, cursor:dis?'default':'pointer', color:dis?'#374151':'#94a3b8', fontSize:12, display:'flex', alignItems:'center', justifyContent:'center', padding:0 }}>
                  {lbl}
                </button>
              )
              return (
                <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                  {/* Period A */}
                  <div style={{ display:'flex', alignItems:'center', gap:4 }}>
                    <span style={{ fontSize:10, fontWeight:800, color:'#60a5fa', letterSpacing:1 }}>A</span>
                    <select value={cmpAPeriod} onChange={e => { setCmpAPeriod(e.target.value as NavPeriod); setCmpAOffset(0) }} style={selStyle}>
                      {NAV_PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                    {navBtn(() => setCmpAOffset(o => o - 1), '‹', false)}
                    <span style={{ fontSize:10, color:'#60a5fa', minWidth:88, textAlign:'center', fontWeight:600 }}>{cmpARangeData.label}</span>
                    {navBtn(() => setCmpAOffset(o => Math.min(0, o+1)), '›', cmpAOffset === 0)}
                  </div>
                  <span style={{ fontSize:12, fontWeight:900, color:'#334155', letterSpacing:1 }}>VS</span>
                  {/* Period B */}
                  <div style={{ display:'flex', alignItems:'center', gap:4 }}>
                    <span style={{ fontSize:10, fontWeight:800, color:'#a78bfa', letterSpacing:1 }}>B</span>
                    <select value={cmpBPeriod} onChange={e => { setCmpBPeriod(e.target.value as NavPeriod); setCmpBOffset(0) }} style={selStyle}>
                      {NAV_PERIODS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                    {navBtn(() => setCmpBOffset(o => o - 1), '‹', false)}
                    <span style={{ fontSize:10, color:'#a78bfa', minWidth:88, textAlign:'center', fontWeight:600 }}>{cmpBRangeData.label}</span>
                    {navBtn(() => setCmpBOffset(o => Math.min(0, o+1)), '›', cmpBOffset === 0)}
                  </div>
                </div>
              )
            })()}

          </div>
        </div>

        {/* ── Row 2: Performer Cards ──────────────────────────────────────── */}
        {perfPeriod !== 'compare' ? (
          <div style={{ display:'flex', gap:10 }}>
            {top5Stars.length === 0
              ? <div style={{ color:'#374151', fontSize:12, alignSelf:'center', flex:1, textAlign:'center' }}>No resolved tickets for {perfRange.label}</div>
              : top5Stars.map((star, i) => <HonorCard key={star.id} star={star} rank={i} />)
            }
          </div>
        ) : (
          <div style={{ display:'flex', gap:6, alignItems:'stretch' }}>
            {/* Period A — top 3, blue-tinted labels */}
            <div style={{ flex:1, display:'flex', flexDirection:'column', gap:4 }}>
              <div style={{ fontSize:9, fontWeight:700, color:'#60a5fa', letterSpacing:2, textTransform:'uppercase', textAlign:'center' }}>
                {cmpARangeData.label}
              </div>
              <div style={{ display:'flex', gap:6, flex:1 }}>
                {top5StarsA.length === 0
                  ? <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', color:'#374151', fontSize:11 }}>No data</div>
                  : top5StarsA.slice(0,3).map((star,i) => <HonorCard key={`a-${star.id}`} star={star} rank={i} />)
                }
              </div>
            </div>
            {/* VS divider */}
            <div style={{ display:'flex', alignItems:'center', justifyContent:'center', padding:'0 8px', flexShrink:0 }}>
              <div style={{ fontSize:18, fontWeight:900, color:'#1e293b', letterSpacing:1 }}>VS</div>
            </div>
            {/* Period B — top 3, violet-tinted labels */}
            <div style={{ flex:1, display:'flex', flexDirection:'column', gap:4 }}>
              <div style={{ fontSize:9, fontWeight:700, color:'#a78bfa', letterSpacing:2, textTransform:'uppercase', textAlign:'center' }}>
                {cmpBRangeData.label}
              </div>
              <div style={{ display:'flex', gap:6, flex:1 }}>
                {top5StarsB.length === 0
                  ? <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', color:'#374151', fontSize:11 }}>No data</div>
                  : top5StarsB.slice(0,3).map((star,i) => <HonorCard key={`b-${star.id}`} star={star} rank={i} />)
                }
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Keyframe animations via style tag */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50%       { opacity: 0.5; transform: scale(0.9); }
        }
        @keyframes glow {
          0%, 100% { box-shadow: 0 0 10px currentColor; }
          50%       { box-shadow: 0 0 24px currentColor; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 99px; }
      `}</style>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionLabel({ label, icon }: { label: string; icon: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      {icon && <span style={{ fontSize: 14 }}>{icon}</span>}
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 2.5, color: '#475569', textTransform: 'uppercase' }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,.06)' }} />
    </div>
  )
}

function KpiTile({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <div style={{ background: bg, border: `1px solid ${color}30`, borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
      <div style={{ fontSize: 30, fontWeight: 900, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 10, color: color + 'aa', letterSpacing: 1, textTransform: 'uppercase', marginTop: 3 }}>{label}</div>
    </div>
  )
}

function EmptyState({ msg, color = '#374151' }: { msg: string; color?: string }) {
  return (
    <div style={{ padding: '24px 0', textAlign: 'center', color, fontSize: 12 }}>{msg}</div>
  )
}

function TechRow({ rank, tech }: { rank: number; tech: { id: string; name: string; teamName: string; active: number; critHigh: number; oldestAge: number } }) {
  const isTop3  = rank < 3
  // Top positions are highlighted more intensely — highest workload = most visible
  const bg      = isTop3 ? `rgba(96,165,250,${rank === 0 ? '.09' : '.05'})` : 'transparent'
  const border  = isTop3 ? `1px solid rgba(96,165,250,${rank === 0 ? '.22' : '.10'})` : '1px solid transparent'
  const medals  = ['🥇', '🥈', '🥉']
  const ageClr  = tech.oldestAge > 48 ? '#f87171' : tech.oldestAge > 24 ? '#facc15' : '#94a3b8'
  const chClr   = tech.critHigh > 0 ? '#f87171' : '#64748b'

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', marginBottom: 4, borderRadius: 10, background: bg, border }}>
      {/* Medal / rank */}
      <div style={{ width: 28, textAlign: 'center', flexShrink: 0 }}>
        {rank < 3 ? (
          <span style={{ fontSize: 20 }}>{medals[rank]}</span>
        ) : (
          <span style={{ fontSize: 13, fontWeight: 700, color: '#64748b' }}>#{rank + 1}</span>
        )}
      </div>
      {/* Avatar */}
      <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#1e40af,#7c3aed)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
        {tech.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
      </div>
      {/* Name + team */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#f1f5f9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tech.name}</div>
        <div style={{ fontSize: 10, color: '#60a5fa', textTransform: 'uppercase', letterSpacing: 0.5 }}>{tech.teamName}</div>
      </div>
      {/* Stats */}
      <div style={{ display: 'flex', gap: 14, flexShrink: 0 }}>
        <StatPill value={tech.active}   label="Active"    color="#4ade80" />
        <StatPill value={tech.critHigh} label="Crit/High" color={chClr} />
        <StatPill value={tech.oldestAge > 0 ? formatDuration(tech.oldestAge) : '—'} label="Oldest" color={ageClr} />
      </div>
    </div>
  )
}

function StatPill({ value, label, color }: { value: string | number; label: string; color: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 16, fontWeight: 800, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 2 }}>{label}</div>
    </div>
  )
}

function AlertRow({ ticket, variant }: { ticket: Ticket; variant: 'warning' | 'danger' }) {
  const frac   = slaFraction(ticket)
  const pct    = Math.min(Math.round(frac * 100), 100)
  const tech   = getProfile(ticket.assigned_to ?? '')
  const isWarn = variant === 'warning'
  const bg     = isWarn ? 'rgba(234,179,8,.07)' : 'rgba(239,68,68,.07)'
  const border = isWarn ? '1px solid rgba(234,179,8,.22)' : '1px solid rgba(239,68,68,.22)'
  const barClr = isWarn ? '#facc15' : '#ef4444'

  return (
    <div style={{ background: bg, border, borderRadius: 8, padding: '8px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 5 }}>
        {/* Priority dot */}
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: PRI_COLOR[ticket.priority], flexShrink: 0, marginTop: 4 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ticket.title}</div>
          <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>
            {tech ? `${tech.first_name} ${tech.last_name[0]}.` : 'Unassigned'} · {ticket.priority}
          </div>
        </div>
        <div style={{ fontSize: 10, fontWeight: 700, color: barClr, flexShrink: 0 }}>
          {slaRemaining(ticket)}
        </div>
      </div>
      {/* SLA bar */}
      <div style={{ height: 4, background: 'rgba(255,255,255,.08)', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: barClr, borderRadius: 99, transition: 'width .6s ease' }} />
      </div>
      <div style={{ fontSize: 9, color: '#475569', marginTop: 3, textAlign: 'right' }}>{pct}% of SLA used</div>
    </div>
  )
}

function HonorCard({ star, rank }: {
  star: { id: string; name: string; score: number; resolved: number; slaRate: number; sf: number }
  rank: number
}) {
  const cfg = HONOR_COLORS[rank] ?? HONOR_COLORS[4]
  const initials = star.name.split(' ').map(n => n[0]).join('').slice(0, 2)

  return (
    <div style={{
      flex: 1, background: `linear-gradient(135deg, #0f172a, #1e293b)`,
      border: `1px solid ${cfg.ring}40`, borderRadius: 14,
      padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0,
      boxShadow: `0 0 20px ${cfg.glow}`,
    }}>
      {/* Top row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* Avatar ring */}
        <div style={{ width: 42, height: 42, borderRadius: '50%', border: `2px solid ${cfg.ring}`, background: `linear-gradient(135deg,${cfg.ring}44,${cfg.ring}22)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 900, color: cfg.ring, flexShrink: 0, boxShadow: `0 0 10px ${cfg.glow}` }}>
          {initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 10, color: cfg.ring, letterSpacing: 1, fontWeight: 700 }}>
            {MEDALS[rank]} RANK #{rank + 1}
          </div>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#f1f5f9', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{star.name}</div>
        </div>
      </div>
      {/* Stats row */}
      <div style={{ display: 'flex', gap: 10 }}>
        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: cfg.ring, lineHeight: 1 }}>{star.score}</div>
          <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>Points</div>
        </div>
        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: '#4ade80', lineHeight: 1 }}>{star.resolved}</div>
          <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>Resolved</div>
        </div>
        <div style={{ textAlign: 'center', flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: star.slaRate >= 90 ? '#4ade80' : '#facc15', lineHeight: 1 }}>{star.slaRate}%</div>
          <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>SLA</div>
        </div>
      </div>
      {/* SLA bar */}
      <div style={{ height: 3, background: 'rgba(255,255,255,.08)', borderRadius: 99 }}>
        <div style={{ height: '100%', width: `${star.slaRate}%`, background: cfg.ring, borderRadius: 99 }} />
      </div>
    </div>
  )
}
