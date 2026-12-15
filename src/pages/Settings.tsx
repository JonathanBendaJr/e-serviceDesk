import { useState, useEffect, useRef, type ChangeEvent } from 'react'
import {
  Save, Plus, Edit2, Trash2, Database, RefreshCw, CheckCircle2, XCircle,
  Upload, Building2, Phone, Mail, Globe, MapPin, ChevronDown, ChevronRight,
  Layers, GitBranch, Palette, Clock, CalendarX2, AlertTriangle,
  Copy, Eye, EyeOff,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/ui/Toast'
import { useOrg } from '../context/OrgContext'
import { useTheme, THEMES, type ThemeId } from '../context/ThemeContext'
import { useWorkingHours } from '../context/WorkingHoursContext'
import { BulkUploadModal, type BulkColumn } from '../components/ui/BulkUploadModal'
import { caseTypes as initialCaseTypes, teams as initialTeams } from '../data/mock'
import { generateTempPassword } from '../data/resetStore'
import type { CaseType, CaseTypeTeamAssignment, Team, TicketPriority, TeamSpecialization, Division, Unit } from '../types'

type Tab = 'general' | 'departments' | 'case-types' | 'teams' | 'smtp' | 'database' | 'themes' | 'working-hours'
const TABS: { id: Tab; label: string }[] = [
  { id: 'general',       label: 'Organization' },
  { id: 'departments',   label: 'Departments' },
  { id: 'case-types',    label: 'Case Types' },
  { id: 'teams',         label: 'Teams' },
  { id: 'themes',        label: 'Themes' },
  { id: 'working-hours', label: 'Working Hours' },
  { id: 'smtp',          label: 'SMTP' },
  { id: 'database',      label: 'Database' },
]

const PRIORITIES: TicketPriority[] = ['Low', 'Medium', 'High', 'Critical']
const SPECIALIZATIONS: TeamSpecialization[] = ['Hardware', 'Software', 'Network', 'Security', 'General']

type DbStatus = 'idle' | 'testing' | 'connected' | 'failed'

// ── Case-type bulk upload ────────────────────────────────────────────────────
const CT_COLUMNS: BulkColumn[] = [
  { key: 'title',               label: 'Title',            required: true,  example: 'Hardware Failure' },
  { key: 'priority',            label: 'Priority',         required: true,  example: 'High' },
  { key: 'assign_sla_hours',    label: 'Assign SLA Hours', required: false, example: '2' },
  { key: 'resolve_sla_hours',   label: 'Resolve SLA Hours',required: false, example: '24' },
]

function parseCTRow(row: Record<string, string>): { data?: CaseType; errors: string[] } {
  const errors: string[] = []
  const title    = row['title']?.trim()
  const priority = row['priority']?.trim()

  if (!title)                                        errors.push('Title is required')
  if (!priority)                                     errors.push('Priority is required')
  else if (!['Low','Medium','High','Critical'].includes(priority))
    errors.push('Priority must be one of: Low, Medium, High, Critical')

  const assignH  = row['assign_sla_hours']?.trim()
  const resolveH = row['resolve_sla_hours']?.trim()
  const slaAssign  = assignH  ? Number(assignH)  : undefined
  const slaResolve = resolveH ? Number(resolveH) : undefined
  if (assignH  && (isNaN(slaAssign!)  || slaAssign! <= 0))  errors.push('Assign SLA Hours must be a positive number')
  if (resolveH && (isNaN(slaResolve!) || slaResolve! <= 0)) errors.push('Resolve SLA Hours must be a positive number')

  if (errors.length) return { errors }
  return {
    errors: [],
    data: {
      id: `ct${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title!,
      priority: priority as TicketPriority,
      sla_assign_hours: slaAssign,
      sla_resolution_hours: slaResolve,
    },
  }
}

// ── Departments hierarchy tab ────────────────────────────────────────────────
function DepartmentsTab() {
  const { toast } = useToast()
  const {
    departments, divisions, units,
    addDepartment, updateDepartment, deleteDepartment,
    addDivision,   updateDivision,   deleteDivision,
    addUnit,       updateUnit,       deleteUnit,
  } = useOrg()

  // Which dept/div are expanded in the tree
  const [expandedDepts, setExpandedDepts] = useState<Set<string>>(new Set(departments.map(d => d.id)))
  const [expandedDivs,  setExpandedDivs]  = useState<Set<string>>(new Set())

  // Inline editing
  const [editDept, setEditDept] = useState<{ id: string; name: string } | null>(null)
  const [newDept, setNewDept] = useState('')
  const [addingDept, setAddingDept] = useState(false)

  const [editDiv,  setEditDiv]  = useState<Division | null>(null)
  const [addingDiv, setAddingDiv] = useState<string | null>(null)   // dept id
  const [newDivName, setNewDivName] = useState('')

  const [editUnit, setEditUnit] = useState<Unit | null>(null)
  const [addingUnit, setAddingUnit] = useState<string | null>(null) // div id
  const [newUnitName, setNewUnitName] = useState('')

  function toggleDept(id: string) {
    setExpandedDepts(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }
  function toggleDiv(id: string) {
    setExpandedDivs(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  function saveDept() {
    if (!newDept.trim()) return
    addDepartment({ id: `d${Date.now()}`, name: newDept.trim() })
    setNewDept(''); setAddingDept(false)
    toast('success', 'Department added.')
  }
  function commitDeptEdit() {
    if (!editDept || !editDept.name.trim()) return
    updateDepartment({ id: editDept.id, name: editDept.name.trim() })
    setEditDept(null); toast('success', 'Department updated.')
  }
  function removeDept(id: string) {
    const hasDivs = divisions.some(d => d.department_id === id)
    if (hasDivs) { toast('error', 'Remove all divisions in this department first.'); return }
    deleteDepartment(id); toast('info', 'Department deleted.')
  }

  function saveDiv(deptId: string) {
    if (!newDivName.trim()) return
    addDivision({ id: `dv${Date.now()}`, name: newDivName.trim(), department_id: deptId })
    setExpandedDepts(p => new Set([...p, deptId]))
    setNewDivName(''); setAddingDiv(null)
    toast('success', 'Division added.')
  }
  function commitDivEdit() {
    if (!editDiv || !editDiv.name.trim()) return
    updateDivision(editDiv); setEditDiv(null); toast('success', 'Division updated.')
  }
  function removeDiv(id: string) {
    const hasUnits = units.some(u => u.division_id === id)
    if (hasUnits) { toast('error', 'Remove all units in this division first.'); return }
    deleteDivision(id); toast('info', 'Division deleted.')
  }

  function saveUnit(divId: string) {
    if (!newUnitName.trim()) return
    addUnit({ id: `un${Date.now()}`, name: newUnitName.trim(), division_id: divId })
    setExpandedDivs(p => new Set([...p, divId]))
    setNewUnitName(''); setAddingUnit(null)
    toast('success', 'Unit added.')
  }
  function commitUnitEdit() {
    if (!editUnit || !editUnit.name.trim()) return
    updateUnit(editUnit); setEditUnit(null); toast('success', 'Unit updated.')
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><Layers size={15} /> Organization Structure</h3>
          <p className="text-xs text-gray-400 mt-0.5">Departments → Divisions → Units</p>
        </div>
        <button onClick={() => setAddingDept(true)} className="btn-primary text-xs flex items-center gap-1.5"><Plus size={13} /> Add Department</button>
      </div>

      <div className="divide-y divide-gray-100">
        {/* Add department row */}
        {addingDept && (
          <div className="px-5 py-3 bg-blue-50/40 flex items-center gap-2">
            <Building2 size={14} className="text-lra-navy shrink-0" />
            <input autoFocus value={newDept} onChange={e => setNewDept(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') saveDept(); if (e.key === 'Escape') setAddingDept(false) }}
              className="input flex-1 py-1.5 text-sm" placeholder="Department name" />
            <button onClick={saveDept} className="btn-primary text-xs px-3 py-1.5">Add</button>
            <button onClick={() => { setAddingDept(false); setNewDept('') }} className="btn-secondary text-xs px-3 py-1.5">Cancel</button>
          </div>
        )}

        {departments.length === 0 && !addingDept && (
          <div className="px-5 py-10 text-center text-gray-400 text-sm">No departments yet. Click "Add Department" to get started.</div>
        )}

        {departments.map(dept => {
          const deptDivisions = divisions.filter(d => d.department_id === dept.id)
          const isExpanded = expandedDepts.has(dept.id)

          return (
            <div key={dept.id}>
              {/* Department row */}
              <div className="px-5 py-3 flex items-center gap-2 hover:bg-gray-50 group">
                <button onClick={() => toggleDept(dept.id)} className="text-gray-400 hover:text-gray-600 shrink-0">
                  {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                <Building2 size={14} className="text-lra-navy shrink-0" />

                {editDept?.id === dept.id ? (
                  <>
                    <input autoFocus value={editDept.name} onChange={e => setEditDept({ ...editDept, name: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') commitDeptEdit(); if (e.key === 'Escape') setEditDept(null) }}
                      className="input flex-1 py-1 text-sm" />
                    <button onClick={commitDeptEdit} className="btn-primary text-xs px-2 py-1">Save</button>
                    <button onClick={() => setEditDept(null)} className="btn-ghost text-xs px-2 py-1">Cancel</button>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-gray-800 text-sm flex-1">{dept.name}</span>
                    <span className="text-xs text-gray-400 mr-2">{deptDivisions.length} division{deptDivisions.length !== 1 ? 's' : ''}</span>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button onClick={() => { setAddingDiv(dept.id); setExpandedDepts(p => new Set([...p, dept.id])) }}
                        className="btn-ghost p-1 text-xs" title="Add Division"><GitBranch size={13} /></button>
                      <button onClick={() => setEditDept({ id: dept.id, name: dept.name })}
                        className="btn-ghost p-1" title="Edit"><Edit2 size={13} /></button>
                      <button onClick={() => removeDept(dept.id)}
                        className="btn-ghost p-1 text-red-400 hover:text-red-600" title="Delete"><Trash2 size={13} /></button>
                    </div>
                  </>
                )}
              </div>

              {/* Divisions (collapsed when dept not expanded) */}
              {isExpanded && (
                <div className="bg-gray-50/50">
                  {/* Add division row */}
                  {addingDiv === dept.id && (
                    <div className="pl-10 pr-5 py-2 bg-blue-50/60 flex items-center gap-2">
                      <GitBranch size={13} className="text-indigo-500 shrink-0" />
                      <input autoFocus value={newDivName} onChange={e => setNewDivName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveDiv(dept.id); if (e.key === 'Escape') setAddingDiv(null) }}
                        className="input flex-1 py-1 text-sm" placeholder="Division name" />
                      <button onClick={() => saveDiv(dept.id)} className="btn-primary text-xs px-3 py-1">Add</button>
                      <button onClick={() => { setAddingDiv(null); setNewDivName('') }} className="btn-secondary text-xs px-2 py-1">Cancel</button>
                    </div>
                  )}

                  {deptDivisions.length === 0 && addingDiv !== dept.id && (
                    <div className="pl-10 pr-5 py-2 text-xs text-gray-400 italic">No divisions — hover the department and click the branch icon to add one.</div>
                  )}

                  {deptDivisions.map(div => {
                    const divUnits = units.filter(u => u.division_id === div.id)
                    const divExpanded = expandedDivs.has(div.id)

                    return (
                      <div key={div.id}>
                        {/* Division row */}
                        <div className="pl-9 pr-5 py-2.5 flex items-center gap-2 hover:bg-gray-100/60 group/div border-t border-gray-100">
                          <button onClick={() => toggleDiv(div.id)} className="text-gray-400 hover:text-gray-600 shrink-0">
                            {divExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          </button>
                          <GitBranch size={13} className="text-indigo-500 shrink-0" />

                          {editDiv?.id === div.id ? (
                            <>
                              <input autoFocus value={editDiv.name} onChange={e => setEditDiv({ ...editDiv, name: e.target.value })}
                                onKeyDown={e => { if (e.key === 'Enter') commitDivEdit(); if (e.key === 'Escape') setEditDiv(null) }}
                                className="input flex-1 py-1 text-sm" />
                              <button onClick={commitDivEdit} className="btn-primary text-xs px-2 py-1">Save</button>
                              <button onClick={() => setEditDiv(null)} className="btn-ghost text-xs px-2 py-1">Cancel</button>
                            </>
                          ) : (
                            <>
                              <span className="text-sm text-gray-700 font-medium flex-1">{div.name}</span>
                              <span className="text-xs text-gray-400 mr-2">{divUnits.length} unit{divUnits.length !== 1 ? 's' : ''}</span>
                              <div className="flex gap-1 opacity-0 group-hover/div:opacity-100 transition-opacity">
                                <button onClick={() => { setAddingUnit(div.id); setExpandedDivs(p => new Set([...p, div.id])) }}
                                  className="btn-ghost p-1 text-xs" title="Add Unit"><Plus size={12} /></button>
                                <button onClick={() => setEditDiv({ ...div })} className="btn-ghost p-1" title="Edit"><Edit2 size={12} /></button>
                                <button onClick={() => removeDiv(div.id)} className="btn-ghost p-1 text-red-400" title="Delete"><Trash2 size={12} /></button>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Units */}
                        {divExpanded && (
                          <div className="bg-white/70">
                            {/* Add unit row */}
                            {addingUnit === div.id && (
                              <div className="pl-16 pr-5 py-2 bg-blue-50/40 flex items-center gap-2">
                                <span className="text-gray-400 text-xs">•</span>
                                <input autoFocus value={newUnitName} onChange={e => setNewUnitName(e.target.value)}
                                  onKeyDown={e => { if (e.key === 'Enter') saveUnit(div.id); if (e.key === 'Escape') setAddingUnit(null) }}
                                  className="input flex-1 py-1 text-sm" placeholder="Unit name" />
                                <button onClick={() => saveUnit(div.id)} className="btn-primary text-xs px-3 py-1">Add</button>
                                <button onClick={() => { setAddingUnit(null); setNewUnitName('') }} className="btn-secondary text-xs px-2 py-1">Cancel</button>
                              </div>
                            )}

                            {divUnits.length === 0 && addingUnit !== div.id && (
                              <div className="pl-16 pr-5 py-1.5 text-xs text-gray-400 italic">No units — hover division and click + to add one.</div>
                            )}

                            {divUnits.map(unit => (
                              <div key={unit.id} className="pl-14 pr-5 py-2 flex items-center gap-2 hover:bg-gray-50 group/unit border-t border-gray-50">
                                <span className="text-gray-300 text-sm">•</span>

                                {editUnit?.id === unit.id ? (
                                  <>
                                    <input autoFocus value={editUnit.name} onChange={e => setEditUnit({ ...editUnit, name: e.target.value })}
                                      onKeyDown={e => { if (e.key === 'Enter') commitUnitEdit(); if (e.key === 'Escape') setEditUnit(null) }}
                                      className="input flex-1 py-1 text-xs" />
                                    <button onClick={commitUnitEdit} className="btn-primary text-xs px-2 py-1">Save</button>
                                    <button onClick={() => setEditUnit(null)} className="btn-ghost text-xs px-2 py-1">Cancel</button>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-sm text-gray-600 flex-1">{unit.name}</span>
                                    <div className="flex gap-1 opacity-0 group-hover/unit:opacity-100 transition-opacity">
                                      <button onClick={() => setEditUnit({ ...unit })} className="btn-ghost p-1" title="Edit"><Edit2 size={11} /></button>
                                      <button onClick={() => { deleteUnit(unit.id); toast('info', 'Unit deleted.') }} className="btn-ghost p-1 text-red-400" title="Delete"><Trash2 size={11} /></button>
                                    </div>
                                  </>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Themes tab ───────────────────────────────────────────────────────────────
function rgbToHex(rgb: string): string {
  const [r, g, b] = rgb.split(' ').map(Number)
  return '#' + [r, g, b].map(c => c.toString(16).padStart(2, '0')).join('')
}
function hexToRgb(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `${r} ${g} ${b}`
}

function ThemesTab() {
  const { theme, setTheme, customColors, setCustomColors } = useTheme()
  const { toast } = useToast()

  const eff = customColors ?? theme
  const [localColors, setLocalColors] = useState({
    primaryRGB: eff.primaryRGB,
    primaryLightRGB: eff.primaryLightRGB,
    accentRGB: eff.accentRGB,
    bgRGB: eff.bgRGB,
  })

  // Sync local pickers when preset theme changes (custom colors cleared)
  useEffect(() => {
    if (!customColors) {
      setLocalColors({
        primaryRGB: theme.primaryRGB,
        primaryLightRGB: theme.primaryLightRGB,
        accentRGB: theme.accentRGB,
        bgRGB: theme.bgRGB,
      })
    }
  }, [theme.id, customColors])

  const CSS_VAR_MAP: Record<keyof typeof localColors, string> = {
    primaryRGB: '--t-primary',
    primaryLightRGB: '--t-primary-l',
    accentRGB: '--t-accent',
    bgRGB: '--t-bg',
  }

  function handleColorChange(key: keyof typeof localColors, hex: string) {
    const rgb = hexToRgb(hex)
    const updated = { ...localColors, [key]: rgb }
    setLocalColors(updated)
    // Apply directly to DOM — no waiting for React state cycle
    document.documentElement.style.setProperty(CSS_VAR_MAP[key], rgb)
    setCustomColors(updated)
  }

  function handleResetColors() {
    setCustomColors(null)
    setLocalColors({
      primaryRGB: theme.primaryRGB,
      primaryLightRGB: theme.primaryLightRGB,
      accentRGB: theme.accentRGB,
      bgRGB: theme.bgRGB,
    })
    toast('info', 'Colors reset to theme default.')
  }

  return (
    <div className="space-y-4">
      {/* Preset theme cards */}
      <div className="card p-5">
        <h3 className="font-semibold text-gray-700 flex items-center gap-2 mb-1"><Palette size={16} /> System Theme</h3>
        <p className="text-xs text-gray-400 mb-5">The selected theme applies globally to all users immediately.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {THEMES.map(t => {
            const isActive = theme.id === t.id
            const primary = `rgb(${t.primaryRGB.replace(/ /g, ',')})`
            const accent  = `rgb(${t.accentRGB.replace(/ /g, ',')})`
            const bg      = `rgb(${t.bgRGB.replace(/ /g, ',')})`
            return (
              <button
                key={t.id}
                onClick={() => { setTheme(t.id as ThemeId); toast('success', `Theme changed to ${t.name}`) }}
                className={`relative rounded-2xl p-4 text-left border-2 transition-all ${isActive ? 'border-blue-500 shadow-md scale-[1.02]' : 'border-gray-100 hover:border-gray-300'}`}
                style={{ background: bg }}
              >
                {isActive && (
                  <span className="absolute top-2 right-2 bg-blue-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">ACTIVE</span>
                )}
                <div className="flex gap-1 mb-3">
                  <div className="h-6 w-8 rounded" style={{ background: primary }} />
                  <div className="h-6 w-4 rounded" style={{ background: accent }} />
                  <div className="h-6 flex-1 rounded bg-white/60 border border-gray-100" />
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xl">{t.emoji}</span>
                  <span className="font-semibold text-gray-800 text-sm">{t.name}</span>
                </div>
                <p className="text-xs text-gray-500">{t.description}</p>
                {t.decoration && (
                  <span className="mt-2 inline-block text-[10px] text-gray-400 bg-white/60 rounded px-1.5 py-0.5">✨ Animated decorations</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Custom color overrides */}
      <div className="card p-5">
        <h3 className="font-semibold text-gray-700 flex items-center gap-2 mb-1"><Palette size={16} /> Custom UI Colors</h3>
        <p className="text-xs text-gray-400 mb-5">
          Override the navigation bar and UI accent colors to match your organization's brand.
          Changes apply globally and in real-time.
          {customColors && <span className="ml-2 text-blue-600 font-medium">· Custom colors active</span>}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {([
            { key: 'primaryRGB' as const,      label: 'Navigation / Primary',  hint: 'Sidebar, nav bar, primary buttons' },
            { key: 'primaryLightRGB' as const,  label: 'Primary Light',         hint: 'Hover states, secondary nav elements' },
            { key: 'accentRGB' as const,        label: 'Accent / Logo',         hint: 'Accent badges, logo background' },
            { key: 'bgRGB' as const,            label: 'Page Background',       hint: 'Main content area background' },
          ]).map(({ key, label, hint }) => (
            <div key={key}>
              <label className="label">{label}</label>
              <div className="flex items-center gap-3 mt-1">
                <input
                  type="color"
                  value={rgbToHex(localColors[key])}
                  onChange={e => handleColorChange(key, e.target.value)}
                  className="w-11 h-11 rounded-xl border border-gray-200 cursor-pointer p-0.5 bg-white"
                  title={label}
                />
                <div>
                  <div className="text-xs font-mono text-gray-700">{rgbToHex(localColors[key])}</div>
                  <div className="text-[10px] text-gray-400 leading-tight">{hint}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Live preview bar */}
        <div className="mt-5 rounded-xl overflow-hidden border border-gray-100 h-10 flex">
          <div className="w-16 flex-shrink-0" style={{ background: `rgb(${localColors.primaryRGB.replace(/ /g, ',')})` }} />
          <div className="w-6 flex-shrink-0" style={{ background: `rgb(${localColors.primaryLightRGB.replace(/ /g, ',')})` }} />
          <div className="w-6 flex-shrink-0" style={{ background: `rgb(${localColors.accentRGB.replace(/ /g, ',')})` }} />
          <div className="flex-1" style={{ background: `rgb(${localColors.bgRGB.replace(/ /g, ',')})` }} />
        </div>
        <p className="text-[10px] text-gray-400 mt-1">Preview: nav · primary-light · accent · background</p>

        <div className="flex items-center gap-3 mt-4">
          <button onClick={handleResetColors} className="btn-secondary text-sm">Reset to Theme Default</button>
          <span className="text-xs text-gray-400">Colors are applied immediately as you pick them.</span>
        </div>
      </div>
    </div>
  )
}

// ── Working Hours tab ─────────────────────────────────────────────────────────
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function WorkingHoursTab() {
  const { config, updateConfig, addHoliday, removeHoliday, holidayLabels } = useWorkingHours()
  const { toast } = useToast()
  const [newHolidayDate, setNewHolidayDate] = useState('')
  const [newHolidayLabel, setNewHolidayLabel] = useState('')
  const [localStart, setLocalStart] = useState(String(config.startHour))
  const [localEnd, setLocalEnd]   = useState(String(config.endHour))

  function toggleDay(day: number) {
    const days = config.workDays.includes(day)
      ? config.workDays.filter(d => d !== day)
      : [...config.workDays, day].sort()
    updateConfig({ ...config, workDays: days })
  }

  function saveHours() {
    const s = parseInt(localStart); const e = parseInt(localEnd)
    if (isNaN(s) || isNaN(e) || s >= e) { toast('error', 'End hour must be after start hour.'); return }
    updateConfig({ ...config, startHour: s, endHour: e })
    toast('success', 'Working hours saved.')
  }

  function handleAddHoliday() {
    if (!newHolidayDate) { toast('error', 'Please select a date.'); return }
    addHoliday(newHolidayDate, newHolidayLabel || newHolidayDate)
    setNewHolidayDate(''); setNewHolidayLabel('')
    toast('success', 'Holiday added.')
  }

  const sortedHolidays = [...config.holidays].sort()

  return (
    <div className="space-y-5">
      {/* Info banner */}
      <div className="flex gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-sm text-blue-800">
        <Clock size={16} className="shrink-0 mt-0.5" />
        SLA timers only count down during working hours. Tickets created or updated outside working hours, on weekends, or on holidays will not have their SLA clock running until the next working period begins.
      </div>

      {/* Work days */}
      <div className="card p-5 space-y-4">
        <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Clock size={15} /> Working Days & Hours</h3>
        <div>
          <label className="label mb-2">Work Days</label>
          <div className="flex flex-wrap gap-2">
            {DAY_NAMES.map((name, i) => {
              const active = config.workDays.includes(i)
              return (
                <button key={i} onClick={() => toggleDay(i)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${active ? 'bg-lra-navy text-white border-lra-navy' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400'}`}>
                  {name.slice(0, 3)}
                </button>
              )
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Work Start Hour (24h)</label>
            <input type="number" min="0" max="23" value={localStart} onChange={e => setLocalStart(e.target.value)} className="input" placeholder="8" />
            <p className="text-xs text-gray-400 mt-1">e.g. 8 = 8:00 AM</p>
          </div>
          <div>
            <label className="label">Work End Hour (24h)</label>
            <input type="number" min="1" max="24" value={localEnd} onChange={e => setLocalEnd(e.target.value)} className="input" placeholder="17" />
            <p className="text-xs text-gray-400 mt-1">e.g. 17 = 5:00 PM</p>
          </div>
        </div>
        <button onClick={saveHours} className="btn-primary flex items-center gap-2 text-sm"><Save size={13} /> Save Working Hours</button>
      </div>

      {/* Holidays */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-semibold text-gray-700 flex items-center gap-2"><CalendarX2 size={15} /> Public Holidays</h3>
          <span className="text-xs text-gray-400">{sortedHolidays.length} holiday{sortedHolidays.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Add holiday */}
        <div className="px-5 py-4 bg-gray-50 border-b border-gray-100">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Add Holiday</p>
          <div className="flex gap-2 flex-wrap">
            <input type="date" value={newHolidayDate} onChange={e => setNewHolidayDate(e.target.value)} className="input w-44" />
            <input value={newHolidayLabel} onChange={e => setNewHolidayLabel(e.target.value)} placeholder="Label (e.g. Christmas Day)" className="input flex-1 min-w-48" />
            <button onClick={handleAddHoliday} className="btn-primary flex items-center gap-1.5 text-sm"><Plus size={13} /> Add</button>
          </div>
        </div>

        {/* Holiday list */}
        {sortedHolidays.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-gray-400">No holidays configured.</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {sortedHolidays.map(date => (
              <div key={date} className="px-5 py-3 flex items-center gap-3">
                <CalendarX2 size={14} className="text-red-400 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-700">{holidayLabels[date] || date}</p>
                  <p className="text-xs text-gray-400">{new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                </div>
                <button onClick={() => { removeHoliday(date); toast('info', 'Holiday removed.') }} className="btn-ghost p-1.5 text-red-400"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main Settings page ────────────────────────────────────────────────────────
export function Settings() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [tab, setTab] = useState<Tab>('general')
  const [caseTypes, setCaseTypes] = useState<CaseType[]>(initialCaseTypes)
  const [teams, setTeams] = useState<Team[]>(initialTeams)
  const [smtp, setSmtp] = useState({
    host: 'smtp.list-lib.com', port: '587', security: 'STARTTLS' as 'None' | 'TLS' | 'STARTTLS',
    user: 'noreply@list-lib.com', password: '',
    senderName: 'LIST e-Helpdesk', senderEmail: 'noreply@list-lib.com',
  })
  const [showSmtpPass, setShowSmtpPass] = useState(false)
  const [smtpTestStatus, setSmtpTestStatus] = useState<'idle' | 'testing' | 'ok' | 'fail'>('idle')
  const [editCT, setEditCT] = useState<CaseType | null>(null)
  const [showCTBulk, setShowCTBulk] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)

  const { orgProfile, updateOrgProfile } = useOrg()

  const [db, setDb] = useState({
    driver: 'mssql', host: '', port: '1433', database: '', username: '', password: '',
    trustServerCertificate: true, encrypt: true, connectionTimeout: '30', poolMin: '2', poolMax: '10',
  })
  const [dbStatus, setDbStatus] = useState<DbStatus>('idle')
  const [dbError, setDbError] = useState('')

  // DB migration state
  type MigrationStatus = 'idle' | 'running' | 'done' | 'failed'
  const [migStatus, setMigStatus] = useState<MigrationStatus>('idle')
  const [migStep, setMigStep] = useState(0)
  const [migAdminPw, setMigAdminPw] = useState('')
  const [migPwCopied, setMigPwCopied] = useState(false)

  const MIGRATION_STEPS = [
    'Connecting to database…',
    'Creating schema…',
    'Creating users table…',
    'Creating tickets & comments tables…',
    'Creating supporting tables (teams, case types, KB)…',
    'Creating SLA & scorecard tables…',
    'Creating announcements & notifications tables…',
    'Seeding default super-admin account…',
    'Migrating system settings…',
    'Migration complete.',
  ]

  if (user?.role !== 'admin') return <div className="card p-10 text-center text-gray-400">Admin access required.</div>

  function saveCT(ct: CaseType) {
    setCaseTypes(prev => prev.some(c => c.id === ct.id) ? prev.map(c => c.id === ct.id ? ct : c) : [...prev, ct])
    setEditCT(null); toast('success', 'Case type saved.')
  }
  function deleteCT(id: string) { setCaseTypes(prev => prev.filter(c => c.id !== id)); toast('info', 'Case type deleted.') }
  function deleteTeam(id: string) { setTeams(prev => prev.filter(t => t.id !== id)); toast('info', 'Team deleted.') }

  function handleLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return
    if (!file.type.startsWith('image/')) { toast('error', 'Please select an image file.'); return }
    if (file.size > 2 * 1024 * 1024) { toast('error', 'Logo must be under 2 MB.'); return }
    const reader = new FileReader()
    reader.onload = ev => updateOrgProfile({ logoUrl: ev.target?.result as string })
    reader.readAsDataURL(file)
  }

  function handleTestConnection() {
    if (!db.host || !db.database || !db.username) { toast('error', 'Host, database name and username are required.'); return }
    setDbStatus('testing'); setDbError('')
    setTimeout(() => {
      if (db.host.length > 0 && db.username.length > 0) {
        setDbStatus('connected'); toast('success', 'Connection successful!')
      } else {
        setDbStatus('failed'); setDbError('Could not reach the server. Check the host and credentials.'); toast('error', 'Connection failed.')
      }
    }, 1800)
  }

  function handleSaveDb() {
    if (!db.host || !db.database || !db.username) { toast('error', 'Host, database name and username are required.'); return }
    toast('success', 'Database settings saved.')
  }

  function handleRunMigration() {
    if (dbStatus !== 'connected') { toast('error', 'Test the connection first before running migration.'); return }
    const pw = generateTempPassword()
    setMigAdminPw(pw)
    setMigStatus('running')
    setMigStep(0)
    setMigPwCopied(false)

    MIGRATION_STEPS.forEach((_, i) => {
      setTimeout(() => {
        setMigStep(i + 1)
        if (i === MIGRATION_STEPS.length - 1) setMigStatus('done')
      }, (i + 1) * 600)
    })
  }

  function copyMigPw() {
    navigator.clipboard.writeText(migAdminPw).then(() => { setMigPwCopied(true); setTimeout(() => setMigPwCopied(false), 2000) })
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit flex-wrap">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === t.id ? 'bg-white shadow text-lra-navy' : 'text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Organization ──────────────────────────────────────────────────────── */}
      {tab === 'general' && (
        <div className="space-y-5">
          <div className="card p-6">
            <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2"><Building2 size={16} /> Company Logo</h3>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center bg-gray-50 overflow-hidden shrink-0">
                {orgProfile.logoUrl
                  ? <img src={orgProfile.logoUrl} alt="Logo" className="w-full h-full object-contain p-1" />
                  : <div className="text-center"><Building2 size={28} className="text-gray-300 mx-auto mb-1" /><span className="text-[10px] text-gray-400">No logo</span></div>}
              </div>
              <div className="space-y-2">
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
                <button onClick={() => logoInputRef.current?.click()} className="btn-secondary flex items-center gap-2 text-sm"><Upload size={14} /> Upload Logo</button>
                {orgProfile.logoUrl && <button onClick={() => updateOrgProfile({ logoUrl: '' })} className="btn-ghost text-sm text-red-500 flex items-center gap-2"><XCircle size={14} /> Remove</button>}
                <p className="text-xs text-gray-400">PNG, JPG or SVG · Max 2 MB · Recommended 200×200 px</p>
              </div>
            </div>
          </div>

          <div className="card p-6 space-y-5">
            <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Building2 size={16} /> Organization Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><label className="label">Organization Name</label>
                <input value={orgProfile.name} onChange={e => updateOrgProfile({ name: e.target.value })} className="input" /></div>
              <div><label className="label">Acronym / Short Name</label>
                <input value={orgProfile.acronym} onChange={e => updateOrgProfile({ acronym: e.target.value })} className="input" placeholder="e.g. LIST" /></div>
              <div><label className="label">Division / Department</label>
                <input value={orgProfile.division} onChange={e => updateOrgProfile({ division: e.target.value })} className="input" /></div>
            </div>
            <div className="border-t border-gray-100 pt-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5"><MapPin size={13} /> Address</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2"><label className="label">Street Address</label>
                  <input value={orgProfile.address} onChange={e => updateOrgProfile({ address: e.target.value })} className="input" /></div>
                <div><label className="label">City</label><input value={orgProfile.city} onChange={e => updateOrgProfile({ city: e.target.value })} className="input" /></div>
                <div><label className="label">Country</label><input value={orgProfile.country} onChange={e => updateOrgProfile({ country: e.target.value })} className="input" /></div>
              </div>
            </div>
            <div className="border-t border-gray-100 pt-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3 flex items-center gap-1.5"><Phone size={13} /> Contact Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className="label flex items-center gap-1.5"><Phone size={12} /> Phone</label>
                  <input value={orgProfile.phone} onChange={e => updateOrgProfile({ phone: e.target.value })} className="input" /></div>
                <div><label className="label flex items-center gap-1.5"><Mail size={12} /> Email</label>
                  <input type="email" value={orgProfile.email} onChange={e => updateOrgProfile({ email: e.target.value })} className="input" /></div>
                <div><label className="label flex items-center gap-1.5"><Globe size={12} /> Website</label>
                  <input type="url" value={orgProfile.website} onChange={e => updateOrgProfile({ website: e.target.value })} className="input" /></div>
                <div><label className="label">Timezone</label>
                  <select value={orgProfile.timezone} onChange={e => updateOrgProfile({ timezone: e.target.value })} className="input">
                    <option value="Africa/Monrovia">Africa/Monrovia (UTC+0)</option>
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York (UTC−5)</option>
                    <option value="Europe/London">Europe/London (UTC+0/+1)</option>
                  </select></div>
              </div>
            </div>
            <button onClick={() => toast('success', 'Organization settings saved.')} className="btn-primary flex items-center gap-2 mt-2">
              <Save size={14} /> Save Organization Settings
            </button>
          </div>
        </div>
      )}

      {/* ── Departments ───────────────────────────────────────────────────────── */}
      {tab === 'departments' && <DepartmentsTab />}

      {/* ── Case Types ────────────────────────────────────────────────────────── */}
      {tab === 'case-types' && (
        <div className="card">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-gray-600">Case Types</h3>
            <div className="flex gap-2">
              <button onClick={() => setShowCTBulk(true)} className="btn-secondary text-xs flex items-center gap-1.5"><Upload size={13} /> Bulk Upload</button>
              <button onClick={() => setEditCT({ id: `ct${Date.now()}`, title: '', priority: 'Medium', sla_assign_hours: 4, sla_resolution_hours: 24 })} className="btn-primary text-xs flex items-center gap-1.5"><Plus size={13} /> Add</button>
            </div>
          </div>
          {editCT && <CaseTypeForm ct={editCT} onChange={setEditCT} onSave={() => saveCT(editCT)} onCancel={() => setEditCT(null)} teams={teams} priorities={PRIORITIES} />}
          <div className="divide-y divide-gray-100">
            {caseTypes.map(ct => {
              const assignments = ct.team_assignments?.slice().sort((a, b) => a.order - b.order) ?? []
              return (
                <div key={ct.id} className="px-5 py-3 flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-gray-800 text-sm">{ct.title}</p>
                      <span className={`badge text-[10px] ${ct.priority==='Critical'?'bg-red-100 text-red-700':ct.priority==='High'?'bg-orange-100 text-orange-700':ct.priority==='Medium'?'bg-yellow-100 text-yellow-700':'bg-gray-100 text-gray-600'}`}>{ct.priority}</span>
                      {assignments.length > 1 && <span className="badge bg-purple-100 text-purple-700 text-[10px]">Multi-team ({assignments.length})</span>}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">Assign: {ct.sla_assign_hours ?? '—'}h · Resolve: {ct.sla_resolution_hours ?? '—'}h</p>
                    {assignments.length > 0 && (
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {assignments.map((a, i) => {
                          const teamName = teams.find(t => t.id === a.team_id)?.name ?? a.team_id
                          return (
                            <span key={a.team_id} className="flex items-center gap-1 text-[10px]">
                              {i > 0 && <span className="text-gray-300">→</span>}
                              <span className={`badge ${i === 0 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                                {i === 0 ? '① ' : `${i + 1} `}{teamName} ({a.allocation_pct}%)
                              </span>
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <button onClick={() => setEditCT({ ...ct })} className="btn-ghost p-1.5 flex-shrink-0"><Edit2 size={13} /></button>
                  <button onClick={() => deleteCT(ct.id)} className="btn-ghost p-1.5 text-red-400 flex-shrink-0"><Trash2 size={13} /></button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Teams ─────────────────────────────────────────────────────────────── */}
      {tab === 'teams' && (
        <div className="card">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-600">Support Teams</h3>
            <button onClick={() => { setTeams(prev => [...prev, { id: `team${Date.now()}`, name: 'New Team', specialization: 'General' }]); toast('info', 'Team added.') }} className="btn-primary text-xs flex items-center gap-1.5"><Plus size={13} /> Add Team</button>
          </div>
          <div className="divide-y divide-gray-100">
            {teams.map(t => (
              <div key={t.id} className="px-5 py-3 flex items-center gap-3">
                <input value={t.name} onChange={e => setTeams(prev => prev.map(x => x.id === t.id ? {...x, name: e.target.value} : x))} className="input flex-1" />
                <select value={t.specialization} onChange={e => setTeams(prev => prev.map(x => x.id === t.id ? {...x, specialization: e.target.value as TeamSpecialization} : x))} className="input w-36">
                  {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <button onClick={() => deleteTeam(t.id)} className="btn-ghost p-1.5 text-red-400"><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
          <div className="px-5 py-3 border-t border-gray-100">
            <button onClick={() => toast('success', 'Teams saved.')} className="btn-primary text-sm flex items-center gap-2"><Save size={13} /> Save Teams</button>
          </div>
        </div>
      )}

      {/* ── SMTP ──────────────────────────────────────────────────────────────── */}
      {tab === 'smtp' && (
        <div className="space-y-5">
          {/* Server settings */}
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Mail size={16} /> SMTP Server</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="label">SMTP Host</label>
                <input value={smtp.host} onChange={e => setSmtp(s => ({...s, host: e.target.value}))} className="input" placeholder="smtp.example.com" />
              </div>
              <div>
                <label className="label">Port</label>
                <input value={smtp.port} onChange={e => setSmtp(s => ({...s, port: e.target.value}))} className="input" placeholder="587" />
              </div>
              <div>
                <label className="label">Security</label>
                <select value={smtp.security} onChange={e => setSmtp(s => ({...s, security: e.target.value as typeof smtp.security}))} className="input">
                  <option value="None">None (plain)</option>
                  <option value="STARTTLS">STARTTLS (port 587)</option>
                  <option value="TLS">TLS/SSL (port 465)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Authentication */}
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Authentication</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">SMTP Username</label>
                <input value={smtp.user} onChange={e => setSmtp(s => ({...s, user: e.target.value}))} className="input" placeholder="user@example.com" autoComplete="username" />
              </div>
              <div>
                <label className="label">SMTP Password</label>
                <div className="relative">
                  <input
                    type={showSmtpPass ? 'text' : 'password'}
                    value={smtp.password}
                    onChange={e => setSmtp(s => ({...s, password: e.target.value}))}
                    className="input pr-10" placeholder="••••••••"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSmtpPass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showSmtpPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sender identity */}
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Sender Identity</h3>
            <p className="text-xs text-gray-400 -mt-2">These appear in the "From:" header of all outgoing emails.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">Sender Display Name</label>
                <input value={smtp.senderName} onChange={e => setSmtp(s => ({...s, senderName: e.target.value}))} className="input" placeholder="e.g. LIST e-Helpdesk" />
              </div>
              <div>
                <label className="label">Sender Email Address</label>
                <input type="email" value={smtp.senderEmail} onChange={e => setSmtp(s => ({...s, senderEmail: e.target.value}))} className="input" placeholder="noreply@example.com" />
              </div>
            </div>
            <div className="bg-gray-50 border border-gray-100 rounded-lg p-3 text-xs text-gray-500 font-mono">
              From: {smtp.senderName} &lt;{smtp.senderEmail}&gt;
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                if (!smtp.host || !smtp.user) { toast('error', 'Host and username are required to test.'); return }
                setSmtpTestStatus('testing')
                setTimeout(() => {
                  setSmtpTestStatus('ok')
                  toast('success', 'SMTP connection test successful!')
                }, 1800)
              }}
              disabled={smtpTestStatus === 'testing'}
              className="btn-secondary flex items-center gap-2"
            >
              {smtpTestStatus === 'testing'
                ? <><RefreshCw size={14} className="animate-spin" /> Testing…</>
                : smtpTestStatus === 'ok'
                  ? <><CheckCircle2 size={14} className="text-green-600" /> Test Connection</>
                  : smtpTestStatus === 'fail'
                    ? <><XCircle size={14} className="text-red-500" /> Test Connection</>
                    : <><RefreshCw size={14} /> Test Connection</>}
            </button>
            <button onClick={() => { toast('success', 'SMTP settings saved.'); setSmtpTestStatus('idle') }} className="btn-primary flex items-center gap-2">
              <Save size={14} /> Save SMTP Settings
            </button>
            {smtpTestStatus === 'ok' && <span className="text-xs text-green-600 font-medium">✓ Connection verified</span>}
            {smtpTestStatus === 'fail' && <span className="text-xs text-red-500 font-medium">✗ Connection failed — check host, port and credentials</span>}
          </div>
        </div>
      )}

      {/* ── Database ──────────────────────────────────────────────────────────── */}
      {tab === 'database' && (
        <div className="space-y-5">
          {dbStatus === 'connected' && (
            <div className="flex items-center gap-3 bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-800 text-sm font-medium">
              <CheckCircle2 size={18} className="text-green-600 shrink-0" />
              Connected to <span className="font-bold">{db.database}</span> on {db.host}:{db.port}
            </div>
          )}
          {dbStatus === 'failed' && (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-red-800 text-sm">
              <XCircle size={18} className="text-red-500 shrink-0" /> {dbError}
            </div>
          )}
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Database size={16} /> Database Driver</h3>
            <label className="flex items-center gap-3 border-2 rounded-xl px-4 py-3 cursor-pointer border-lra-navy bg-blue-50/40">
              <input type="radio" name="driver" value="mssql" checked readOnly className="accent-lra-navy" />

              <span className="text-sm font-medium text-gray-700">Microsoft SQL Server</span>
            </label>
            <p className="text-xs text-gray-400">Only Microsoft SQL Server is supported in this release.</p>
          </div>
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Connection Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="label">Server / Host *</label>
                <input value={db.host} onChange={e => setDb(x => ({...x, host: e.target.value}))} className="input" placeholder="192.168.1.10" />
                <p className="text-xs text-gray-400 mt-1">For named instance: host\instanceName</p></div>
              <div><label className="label">Port</label><input value={db.port} onChange={e => setDb(x => ({...x, port: e.target.value}))} className="input" placeholder="1433" /></div>
              <div className="sm:col-span-2"><label className="label">Database Name *</label>
                <input value={db.database} onChange={e => setDb(x => ({...x, database: e.target.value}))} className="input" placeholder="LIST_Helpdesk" /></div>
              <div><label className="label">Username *</label><input value={db.username} onChange={e => setDb(x => ({...x, username: e.target.value}))} className="input" placeholder="sa" /></div>
              <div><label className="label">Password</label><input type="password" value={db.password} onChange={e => setDb(x => ({...x, password: e.target.value}))} className="input" /></div>
            </div>
          </div>
          <div className="card p-6 space-y-4">
            <h3 className="font-semibold text-gray-700">Advanced Options</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="label">Connection Timeout (sec)</label><input type="number" min="5" max="120" value={db.connectionTimeout} onChange={e => setDb(x => ({...x, connectionTimeout: e.target.value}))} className="input" /></div>
              <div><label className="label">Pool Max Connections</label><input type="number" min="1" max="100" value={db.poolMax} onChange={e => setDb(x => ({...x, poolMax: e.target.value}))} className="input" /></div>
              <div><label className="label">Pool Min Connections</label><input type="number" min="0" max="10" value={db.poolMin} onChange={e => setDb(x => ({...x, poolMin: e.target.value}))} className="input" /></div>
            </div>
            <div className="flex flex-wrap gap-6 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={db.encrypt} onChange={e => setDb(x => ({...x, encrypt: e.target.checked}))} className="w-4 h-4 accent-lra-navy" />
                <span className="text-sm text-gray-700 font-medium">Encrypt connection (TLS)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={db.trustServerCertificate} onChange={e => setDb(x => ({...x, trustServerCertificate: e.target.checked}))} className="w-4 h-4 accent-lra-navy" />
                <span className="text-sm text-gray-700 font-medium">Trust server certificate</span>
                <span className="text-xs text-gray-400">(disable in production)</span>
              </label>
            </div>
          </div>
          <div className="card p-5 bg-gray-900 rounded-xl">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-2 font-semibold">Connection String Preview</p>
            <code className="text-xs text-green-400 break-all leading-relaxed">
              {`Server=${db.host || '<host>'},${db.port};Database=${db.database || '<database>'};User Id=${db.username || '<user>'};Password=••••••••;Encrypt=${db.encrypt};TrustServerCertificate=${db.trustServerCertificate};Connection Timeout=${db.connectionTimeout};`}
            </code>
          </div>
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3 text-xs text-yellow-800">
            <strong>Security note:</strong> Store database credentials in environment variables or a secrets manager in production.
          </div>
          <div className="flex gap-3">
            <button onClick={handleTestConnection} disabled={dbStatus === 'testing'} className="btn-secondary flex items-center gap-2 disabled:opacity-60">
              {dbStatus === 'testing' ? <><RefreshCw size={14} className="animate-spin" /> Testing…</> : <><Database size={14} /> Test Connection</>}
            </button>
            <button onClick={handleSaveDb} className="btn-primary flex items-center gap-2"><Save size={14} /> Save Database Settings</button>
          </div>

          {/* ── Database Migration ─────────────────────────────────────────── */}
          {dbStatus === 'connected' && (
            <div className="card p-5 space-y-4 border-2 border-dashed border-blue-200">
              <div>
                <h3 className="font-semibold text-gray-700 flex items-center gap-2"><Database size={15} /> Database Initialization &amp; Migration</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Run this once on a new database. It creates all system tables, seeds a default super-admin account,
                  and migrates current system settings. <strong>Existing data will not be overwritten.</strong>
                </p>
              </div>

              {migStatus === 'idle' && (
                <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold mb-1">Ready to initialize</p>
                    <p>This will create all required tables and a default super-admin. Only run this on a fresh database.</p>
                  </div>
                </div>
              )}

              {(migStatus === 'running' || migStatus === 'done') && (
                <div className="bg-gray-900 rounded-xl p-4 space-y-1.5">
                  {MIGRATION_STEPS.map((step, i) => {
                    const done = migStep > i
                    const active = migStep === i && migStatus === 'running'
                    return (
                      <div key={i} className={`flex items-center gap-2 text-xs font-mono transition-opacity ${done || active ? 'opacity-100' : 'opacity-30'}`}>
                        {done
                          ? <CheckCircle2 size={12} className="text-green-400 shrink-0" />
                          : active
                            ? <RefreshCw size={12} className="text-blue-400 animate-spin shrink-0" />
                            : <span className="w-3 h-3 rounded-full border border-gray-600 shrink-0 inline-block" />}
                        <span className={done ? 'text-green-400' : active ? 'text-blue-300' : 'text-gray-500'}>{step}</span>
                      </div>
                    )
                  })}
                </div>
              )}

              {migStatus === 'done' && (
                <div className="space-y-3">
                  <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                    <p className="text-sm font-semibold text-green-800 mb-2">Migration complete — default super-admin account created.</p>
                    <div className="text-sm text-green-700 space-y-1">
                      <p><span className="font-medium">Email:</span> admin@list-lib.com</p>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">Temp Password:</span>
                        <code className="bg-green-900/20 px-2 py-0.5 rounded font-mono text-green-800 tracking-widest">{migAdminPw}</code>
                        <button onClick={copyMigPw} className="text-green-700 hover:text-green-900 p-0.5" title="Copy">
                          {migPwCopied ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-xs text-red-700">
                    <strong>Save this password now.</strong> The admin will be prompted to change it on first login. This is shown only once.
                  </div>
                </div>
              )}

              {migStatus !== 'done' && (
                <button onClick={handleRunMigration} disabled={migStatus === 'running'} className="btn-primary flex items-center gap-2 disabled:opacity-60">
                  {migStatus === 'running'
                    ? <><RefreshCw size={14} className="animate-spin" /> Migrating…</>
                    : <><Database size={14} /> Initialize / Migrate Database</>}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Themes ────────────────────────────────────────────────────────────── */}
      {tab === 'themes' && <ThemesTab />}

      {/* ── Working Hours ──────────────────────────────────────────────────────── */}
      {tab === 'working-hours' && <WorkingHoursTab />}

      {/* ── Case Types Bulk Upload ─────────────────────────────────────────────── */}
      <BulkUploadModal<CaseType>
        open={showCTBulk}
        onClose={() => setShowCTBulk(false)}
        title="Bulk Import Case Types"
        entity="case types"
        columns={CT_COLUMNS}
        parseRow={parseCTRow}
        onImport={rows => {
          setCaseTypes(prev => [...prev, ...rows])
          toast('success', `${rows.length} case type${rows.length > 1 ? 's' : ''} imported.`)
        }}
      />
    </div>
  )
}

function CaseTypeForm({ ct, onChange, onSave, onCancel, teams, priorities }: {
  ct: CaseType; onChange: (ct: CaseType) => void
  onSave: () => void; onCancel: () => void; teams: Team[]; priorities: TicketPriority[]
}) {
  // Local assignments state (sorted by order)
  const assignments: CaseTypeTeamAssignment[] = (ct.team_assignments ?? []).slice().sort((a, b) => a.order - b.order)
  const totalPct = assignments.reduce((s, a) => s + a.allocation_pct, 0)
  const pctValid = totalPct === 100 || assignments.length === 0

  function setAssignments(next: CaseTypeTeamAssignment[]) {
    // keep team_id in sync with main team (order=1)
    const main = next.find(a => a.order === 1)
    onChange({ ...ct, team_assignments: next, team_id: main?.team_id ?? ct.team_id })
  }

  function addTeam() {
    // Default: remaining pct goes to new team, adjust proportionally if needed
    const usedTeamIds = new Set(assignments.map(a => a.team_id))
    const available   = teams.filter(t => !usedTeamIds.has(t.id))
    if (!available.length) return
    const nextOrder = (assignments[assignments.length - 1]?.order ?? 0) + 1
    // If this is the first team, give 100%. Otherwise split remaining equally.
    const isFirst = assignments.length === 0
    const newPct  = isFirst ? 100 : Math.max(0, 100 - (totalPct > 100 ? 100 : totalPct))
    setAssignments([
      ...assignments,
      { team_id: available[0].id, allocation_pct: newPct, order: nextOrder },
    ])
  }

  function removeTeam(order: number) {
    const next = assignments.filter(a => a.order !== order).map((a, i) => ({ ...a, order: i + 1 }))
    setAssignments(next)
  }

  function updatePct(order: number, pct: number) {
    setAssignments(assignments.map(a => a.order === order ? { ...a, allocation_pct: pct } : a))
  }

  function updateTeam(order: number, teamId: string) {
    setAssignments(assignments.map(a => a.order === order ? { ...a, team_id: teamId } : a))
  }

  function moveUp(order: number) {
    if (order <= 1) return
    setAssignments(assignments.map(a => {
      if (a.order === order)     return { ...a, order: order - 1 }
      if (a.order === order - 1) return { ...a, order: order }
      return a
    }).sort((a, b) => a.order - b.order).map((a, i) => ({ ...a, order: i + 1 })))
  }

  function moveDown(order: number) {
    if (order >= assignments.length) return
    setAssignments(assignments.map(a => {
      if (a.order === order)     return { ...a, order: order + 1 }
      if (a.order === order + 1) return { ...a, order: order }
      return a
    }).sort((a, b) => a.order - b.order).map((a, i) => ({ ...a, order: i + 1 })))
  }

  const usedTeamIds = new Set(assignments.map(a => a.team_id))

  return (
    <div className="px-5 py-4 bg-blue-50/40 border-b border-blue-100 space-y-4">
      {/* Basic info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="label">Title</label>
          <input value={ct.title} onChange={e => onChange({...ct, title: e.target.value})} className="input" />
        </div>
        <div>
          <label className="label">Default Priority</label>
          <select value={ct.priority} onChange={e => onChange({...ct, priority: e.target.value as TicketPriority})} className="input">
            {priorities.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Assign SLA (hours)</label>
          <input type="number" min={0} value={ct.sla_assign_hours ?? ''} onChange={e => onChange({...ct, sla_assign_hours: +e.target.value})} className="input" />
        </div>
        <div>
          <label className="label">Resolve SLA (hours)</label>
          <input type="number" min={0} value={ct.sla_resolution_hours ?? ''} onChange={e => onChange({...ct, sla_resolution_hours: +e.target.value})} className="input" />
        </div>
      </div>

      {/* Team pipeline */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <label className="label mb-0">Team Pipeline</label>
            <p className="text-xs text-gray-400">Order defines handoff sequence. Allocations must total 100%.</p>
          </div>
          <button type="button" onClick={addTeam} disabled={assignments.length >= teams.length}
            className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-2.5">
            <Plus size={12} /> Add Team
          </button>
        </div>

        {assignments.length === 0 && (
          <div className="text-xs text-gray-400 italic bg-white border border-dashed border-gray-200 rounded-lg p-4 text-center">
            No teams assigned — this case type will require manual admin assignment.
          </div>
        )}

        <div className="space-y-2">
          {assignments.map((a, idx) => {
            const teamOptions = teams.filter(t => t.id === a.team_id || !usedTeamIds.has(t.id))
            const isMain = a.order === 1
            return (
              <div key={a.order} className={`rounded-xl border p-3 ${isMain ? 'border-blue-200 bg-blue-50/60' : 'border-gray-200 bg-white'}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Order badge */}
                  <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0 ${isMain ? 'bg-lra-navy text-white' : 'bg-gray-200 text-gray-600'}`}>
                    {a.order}
                  </span>
                  {isMain && <span className="badge bg-blue-100 text-blue-700 text-[10px]">Main Team</span>}

                  {/* Team selector */}
                  <select value={a.team_id} onChange={e => updateTeam(a.order, e.target.value)} className="input flex-1 min-w-[180px] text-sm">
                    {teamOptions.map(t => <option key={t.id} value={t.id}>{t.name} ({t.specialization})</option>)}
                  </select>

                  {/* Allocation % */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <input type="number" min={1} max={100} value={a.allocation_pct}
                      onChange={e => updatePct(a.order, Math.min(100, Math.max(1, +e.target.value)))}
                      className="input w-20 text-sm text-center" />
                    <span className="text-sm text-gray-500">%</span>
                  </div>

                  {/* Move up/down */}
                  <div className="flex gap-1 flex-shrink-0">
                    <button type="button" onClick={() => moveUp(a.order)} disabled={a.order === 1}
                      className="btn-ghost p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30" title="Move up">
                      <ChevronDown size={12} className="rotate-180" />
                    </button>
                    <button type="button" onClick={() => moveDown(a.order)} disabled={a.order === assignments.length}
                      className="btn-ghost p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30" title="Move down">
                      <ChevronDown size={12} />
                    </button>
                  </div>

                  {/* Remove */}
                  <button type="button" onClick={() => removeTeam(a.order)} className="btn-ghost p-1 text-red-400 hover:text-red-600 flex-shrink-0">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Allocation total indicator */}
        {assignments.length > 0 && (
          <div className={`mt-2 flex items-center gap-2 text-xs rounded-lg px-3 py-2 ${pctValid ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden">
              <div className={`h-full rounded-full transition-all ${pctValid ? 'bg-green-500' : totalPct > 100 ? 'bg-red-500' : 'bg-amber-400'}`}
                style={{ width: `${Math.min(totalPct, 100)}%` }} />
            </div>
            <span className="font-semibold">{totalPct}% / 100%</span>
            {!pctValid && <span>(must equal 100%)</span>}
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn-secondary text-xs px-3 py-1.5">Cancel</button>
        <button type="button" onClick={onSave} disabled={!pctValid && assignments.length > 0}
          className="btn-primary text-xs px-3 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed">
          Save Case Type
        </button>
      </div>
    </div>
  )
}
