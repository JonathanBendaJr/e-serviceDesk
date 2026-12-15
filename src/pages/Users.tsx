import { useState } from 'react'
import { UserPlus, Edit2, ToggleLeft, ToggleRight, Search, KeyRound, Copy, CheckCircle2, AlertTriangle, Upload, Download } from 'lucide-react'
import { Pagination } from '../components/ui/Pagination'
import { useAuth } from '../context/AuthContext'
import { useOrg } from '../context/OrgContext'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { BulkUploadModal, type BulkColumn } from '../components/ui/BulkUploadModal'
import { profiles as initialProfiles, teams } from '../data/mock'
import { fuzzyMatch } from '../utils'
import { setPasswordReset, generateTempPassword } from '../data/resetStore'
import type { Profile, Role } from '../types'

// ── Bulk upload config ───────────────────────────────────────────────────────
const USER_COLUMNS: BulkColumn[] = [
  { key: 'first_name', label: 'First Name', required: true,  example: 'John' },
  { key: 'last_name',  label: 'Last Name',  required: true,  example: 'Doe' },
  { key: 'email',      label: 'Email',      required: true,  example: 'john@list-lib.com' },
  { key: 'role',       label: 'Role',       required: false, example: 'user' },
  { key: 'phone',      label: 'Phone',      required: false, example: '+231 77 123 4567' },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VALID_ROLES: Role[] = ['admin', 'technician', 'user', 'viewer']

interface BulkUser extends Profile { _tempPassword: string }

function parseUserRow(row: Record<string, string>): { data?: BulkUser; errors: string[] } {
  const errors: string[] = []
  const first_name = row['first_name']?.trim()
  const last_name  = row['last_name']?.trim()
  const email      = row['email']?.trim()
  const rawRole    = row['role']?.trim().toLowerCase() || 'user'

  if (!first_name)                             errors.push('First Name is required')
  if (!last_name)                              errors.push('Last Name is required')
  if (!email)                                  errors.push('Email is required')
  else if (!EMAIL_RE.test(email))              errors.push('Email is not a valid address')
  if (!VALID_ROLES.includes(rawRole as Role))  errors.push(`Role must be one of: ${VALID_ROLES.join(', ')}`)

  if (errors.length) return { errors }

  const tempPw = generateTempPassword()
  return {
    errors: [],
    data: {
      id: `u${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      first_name: first_name!, last_name: last_name!, email: email!,
      role: rawRole as Role,
      phone: row['phone']?.trim() || undefined,
      is_active: true, is_team_lead: false, must_change_password: true,
      _tempPassword: tempPw,
    },
  }
}

function downloadPasswordsCsv(users: BulkUser[]) {
  const csv = [
    'Name,Email,Temporary Password',
    ...users.map(u => `"${u.first_name} ${u.last_name}","${u.email}","${u._tempPassword}"`),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'imported_users_passwords.csv'; a.click()
  URL.revokeObjectURL(url)
}

// ─────────────────────────────────────────────────────────────────────────────

const ROLES: Role[] = ['admin', 'technician', 'user', 'viewer']

const emptyForm = (): Partial<Profile> => ({
  first_name: '', last_name: '', email: '', role: 'user',
  phone: '', department_id: '', division_id: '', unit_id: '',
  team_ids: [], is_active: true, is_team_lead: false,
  must_change_password: true,
})

export function Users() {
  const { user: me } = useAuth()
  const { toast } = useToast()
  const { departments, divisions, units } = useOrg()

  const [users, setUsers] = useState<Profile[]>(initialProfiles)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<Role | 'all'>('all')
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [form, setForm] = useState<Partial<Profile>>(emptyForm())
  const [editing, setEditing] = useState<string | null>(null)

  // Reset password
  const [resetTarget, setResetTarget] = useState<Profile | null>(null)
  const [resetConfirmModal, setResetConfirmModal] = useState(false)
  const [resetDoneModal, setResetDoneModal] = useState(false)
  const [generatedPassword, setGeneratedPassword] = useState('')
  const [copied, setCopied] = useState(false)

  // Bulk upload
  const [showBulk, setShowBulk] = useState(false)
  const [bulkDone, setBulkDone] = useState<BulkUser[]>([])
  const [showBulkDone, setShowBulkDone] = useState(false)

  const filtered = users.filter(u => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter
    const matchSearch = !search || fuzzyMatch(`${u.first_name} ${u.last_name} ${u.email}`, search)
    return matchRole && matchSearch
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const pageUsers = filtered.slice((page - 1) * pageSize, page * pageSize)

  function openCreate() { setForm(emptyForm()); setEditing(null); setModal('create') }
  function openEdit(u: Profile) { setForm({ ...u }); setEditing(u.id); setModal('edit') }
  function closeModal() { setModal(null); setForm(emptyForm()); setEditing(null) }

  function handleSave() {
    if (!form.first_name?.trim() || !form.last_name?.trim() || !form.email?.trim()) {
      toast('error', 'First name, last name and email are required.'); return
    }
    if (modal === 'create') {
      const newUser: Profile = {
        id: `u${Date.now()}`,
        first_name: form.first_name!, last_name: form.last_name!, email: form.email!,
        role: form.role ?? 'user', phone: form.phone,
        department_id: form.department_id, division_id: form.division_id, unit_id: form.unit_id,
        team_ids: form.team_ids ?? [], is_active: form.is_active ?? true,
        is_team_lead: form.is_team_lead ?? false, must_change_password: true,
      }
      setUsers(prev => [newUser, ...prev])
      toast('success', 'User created successfully.')
    } else if (editing) {
      setUsers(prev => prev.map(u => u.id === editing ? { ...u, ...form } : u))
      toast('success', 'User updated successfully.')
    }
    closeModal()
  }

  function toggleActive(id: string) {
    if (id === me?.id) { toast('error', 'You cannot deactivate your own account.'); return }
    setUsers(prev => prev.map(u => u.id === id ? { ...u, is_active: !u.is_active } : u))
  }

  // ── Password reset ────────────────────────────────────────────────────────
  function openResetConfirm(u: Profile) {
    if (u.id === me?.id) { toast('error', 'Use the Profile page to change your own password.'); return }
    setResetTarget(u); setResetConfirmModal(true)
  }
  function handleConfirmReset() {
    if (!resetTarget) return
    const tempPw = generateTempPassword()
    setGeneratedPassword(tempPw)
    setPasswordReset(resetTarget.id, resetTarget.email, tempPw)
    setUsers(prev => prev.map(u => u.id === resetTarget.id ? { ...u, must_change_password: true } : u))
    setResetConfirmModal(false); setResetDoneModal(true); setCopied(false)
  }
  function copyPassword() {
    navigator.clipboard.writeText(generatedPassword).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }

  // ── Bulk import ───────────────────────────────────────────────────────────
  function handleBulkImport(rows: BulkUser[]) {
    rows.forEach(u => setPasswordReset(u.id, u.email, u._tempPassword))
    setUsers(prev => [...rows, ...prev])
    setBulkDone(rows)
    setShowBulkDone(true)
    toast('success', `${rows.length} user${rows.length > 1 ? 's' : ''} imported successfully.`)
  }

  if (me?.role !== 'admin') return <div className="card p-10 text-center text-gray-400">Admin access required.</div>

  const selectedTeamId = form.team_ids?.[0] ?? ''
  // Cascade-filter divisions and units based on selected dept/div in form
  const formDivisions = form.department_id ? divisions.filter(d => d.department_id === form.department_id) : divisions
  const formUnits = form.division_id ? units.filter(u => u.division_id === form.division_id) : units

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} placeholder="Search users…" className="input pl-9" />
        </div>
        <select value={roleFilter} onChange={e => { setRoleFilter(e.target.value as Role | 'all'); setPage(1) }} className="input w-40">
          <option value="all">All roles</option>
          {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
        </select>
        <button onClick={() => setShowBulk(true)} className="btn-secondary flex items-center gap-2"><Upload size={15} /> Bulk Upload</button>
        <button onClick={openCreate} className="btn-primary flex items-center gap-2"><UserPlus size={15} /> Add User</button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Name', 'Email', 'Role', 'Department', 'Status', 'Actions'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {pageUsers.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-10 text-gray-400">No users found.</td></tr>
              ) : pageUsers.map(u => {
                const dept = departments.find(d => d.id === u.department_id)
                return (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <span className="font-medium text-gray-800">{u.first_name} {u.last_name}</span>
                      {u.is_team_lead && <span className="ml-2 badge bg-purple-100 text-purple-700 text-[10px]">Lead</span>}
                      {u.must_change_password && <span className="ml-1 badge bg-amber-100 text-amber-700 text-[10px]">PW Reset</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{u.email}</td>
                    <td className="px-4 py-3"><span className="badge bg-blue-50 text-blue-700 capitalize">{u.role}</span></td>
                    <td className="px-4 py-3 text-gray-500">{dept?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`badge ${u.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(u)} className="btn-ghost p-1.5" title="Edit"><Edit2 size={14} /></button>
                        <button onClick={() => toggleActive(u.id)} className="btn-ghost p-1.5" title={u.is_active ? 'Deactivate' : 'Activate'}>
                          {u.is_active ? <ToggleRight size={16} className="text-green-600" /> : <ToggleLeft size={16} className="text-gray-400" />}
                        </button>
                        <button onClick={() => openResetConfirm(u)} className="btn-ghost p-1.5 text-amber-600 hover:bg-amber-50" title="Reset password">
                          <KeyRound size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <Pagination total={filtered.length} page={page} pageSize={pageSize} onPageChange={setPage} />
      </div>

      {/* ── Create / Edit Modal ───────────────────────────────────────────────── */}
      <Modal open={!!modal} onClose={closeModal} title={modal === 'create' ? 'Add New User' : 'Edit User'} size="lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="label">First Name *</label>
            <input value={form.first_name ?? ''} onChange={e => setForm(f => ({...f, first_name: e.target.value}))} className="input" placeholder="John" /></div>
          <div><label className="label">Last Name *</label>
            <input value={form.last_name ?? ''} onChange={e => setForm(f => ({...f, last_name: e.target.value}))} className="input" placeholder="Doe" /></div>
          <div><label className="label">Email *</label>
            <input type="email" value={form.email ?? ''} onChange={e => setForm(f => ({...f, email: e.target.value}))} className="input" placeholder="john@list-lib.com" /></div>
          <div><label className="label">Phone</label>
            <input value={form.phone ?? ''} onChange={e => setForm(f => ({...f, phone: e.target.value}))} className="input" placeholder="+231 77 000 0000" /></div>
          <div><label className="label">Role</label>
            <select value={form.role ?? 'user'} onChange={e => setForm(f => ({...f, role: e.target.value as Role}))} className="input">
              {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}</select></div>

          {/* Cascading Department → Division → Unit */}
          <div><label className="label">Department</label>
            <select value={form.department_id ?? ''} onChange={e => setForm(f => ({...f, department_id: e.target.value, division_id: '', unit_id: ''}))} className="input">
              <option value="">— None —</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="label">Division</label>
            <select value={form.division_id ?? ''} onChange={e => setForm(f => ({...f, division_id: e.target.value, unit_id: ''}))} className="input" disabled={!form.department_id}>
              <option value="">— None —</option>
              {formDivisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="label">Unit</label>
            <select value={form.unit_id ?? ''} onChange={e => setForm(f => ({...f, unit_id: e.target.value}))} className="input" disabled={!form.division_id}>
              <option value="">— None —</option>
              {formUnits.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>

          {form.role === 'technician' && (
            <div><label className="label">Team</label>
              <select value={selectedTeamId} onChange={e => setForm(f => ({...f, team_ids: e.target.value ? [e.target.value] : []}))} className="input">
                <option value="">— None —</option>
                {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          )}
          {form.role === 'technician' && (
            <div className="flex items-center gap-3 mt-2">
              <input type="checkbox" id="lead" checked={!!form.is_team_lead} onChange={e => setForm(f => ({...f, is_team_lead: e.target.checked}))} className="w-4 h-4" />
              <label htmlFor="lead" className="label mb-0">Team Lead</label>
            </div>
          )}
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={closeModal} className="btn-secondary flex-1">Cancel</button>
          <button onClick={handleSave} className="btn-primary flex-1">{modal === 'create' ? 'Create User' : 'Save Changes'}</button>
        </div>
      </Modal>

      {/* ── Reset Password — Confirm ──────────────────────────────────────────── */}
      <Modal open={resetConfirmModal} onClose={() => setResetConfirmModal(false)} title="Reset Password" size="sm">
        {resetTarget && (
          <div className="space-y-4">
            <div className="flex gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
              <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-semibold mb-1">Confirm password reset</p>
                <p>A new temporary password will be generated for:</p>
                <p className="font-bold mt-1">{resetTarget.first_name} {resetTarget.last_name}</p>
                <p className="text-amber-700">{resetTarget.email}</p>
                <p className="mt-2">The user must change their password on next login.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setResetConfirmModal(false)} className="btn-secondary flex-1">Cancel</button>
              <button onClick={handleConfirmReset} className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors">Reset Password</button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Reset Password — Done ─────────────────────────────────────────────── */}
      <Modal open={resetDoneModal} onClose={() => setResetDoneModal(false)} title="Password Reset Successful" size="sm">
        {resetTarget && (
          <div className="space-y-4">
            <div className="flex gap-3 bg-green-50 border border-green-200 rounded-xl p-4">
              <CheckCircle2 size={18} className="text-green-600 shrink-0 mt-0.5" />
              <div className="text-sm text-green-800">
                <p className="font-semibold">Password reset for {resetTarget.first_name} {resetTarget.last_name}</p>
                <p className="text-green-700 mt-0.5">Sent to <strong>{resetTarget.email}</strong></p>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Temporary Password</p>
              <div className="flex items-center gap-2 bg-gray-900 rounded-xl px-4 py-3">
                <code className="text-green-400 font-mono text-base flex-1 tracking-widest select-all">{generatedPassword}</code>
                <button onClick={copyPassword} className="shrink-0 text-gray-400 hover:text-white p-1" title="Copy">
                  {copied ? <CheckCircle2 size={16} className="text-green-400" /> : <Copy size={16} />}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-2">Shown once — share securely or confirm email delivery.</p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700">
              User will be redirected to change their password immediately after their next login.
            </div>
            <button onClick={() => setResetDoneModal(false)} className="btn-primary w-full">Done</button>
          </div>
        )}
      </Modal>

      {/* ── Bulk Upload Modal ─────────────────────────────────────────────────── */}
      <BulkUploadModal<BulkUser>
        open={showBulk}
        onClose={() => setShowBulk(false)}
        title="Bulk Import Users"
        entity="users"
        columns={USER_COLUMNS}
        parseRow={parseUserRow}
        onImport={handleBulkImport}
      />

      {/* ── Bulk Import Done — Generated Passwords ────────────────────────────── */}
      <Modal open={showBulkDone} onClose={() => setShowBulkDone(false)} title="Import Complete — Temporary Passwords" size="lg">
        <div className="space-y-4">
          <div className="flex gap-3 bg-green-50 border border-green-200 rounded-xl p-4">
            <CheckCircle2 size={18} className="text-green-600 shrink-0 mt-0.5" />
            <div className="text-sm text-green-800">
              <p className="font-semibold">{bulkDone.length} user{bulkDone.length > 1 ? 's' : ''} imported successfully</p>
              <p className="text-green-700 mt-0.5">Each user has a temporary password and must change it on first login.</p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-100 overflow-hidden max-h-60 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  {['Name', 'Email', 'Temporary Password'].map(h => (
                    <th key={h} className="px-3 py-2 text-left text-gray-500 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {bulkDone.map((u, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-700">{u.first_name} {u.last_name}</td>
                    <td className="px-3 py-2 text-gray-600">{u.email}</td>
                    <td className="px-3 py-2 font-mono text-green-700 font-semibold tracking-wide">{u._tempPassword}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-gray-400">Download this list now — passwords cannot be recovered after closing this window.</p>

          <div className="flex gap-3">
            <button onClick={() => downloadPasswordsCsv(bulkDone)} className="btn-secondary flex-1 flex items-center justify-center gap-2">
              <Download size={14} /> Download Passwords CSV
            </button>
            <button onClick={() => setShowBulkDone(false)} className="btn-primary flex-1">Done</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
