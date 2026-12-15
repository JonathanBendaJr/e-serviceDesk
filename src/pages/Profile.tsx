import { useState } from 'react'
import { Lock, Save } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/ui/Toast'
import { useOrg } from '../context/OrgContext'

export function Profile() {
  const { user, updateProfile } = useAuth()
  const { toast } = useToast()
  const { departments, divisions, units } = useOrg()

  const [form, setForm] = useState({
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    phone: user?.phone ?? '',
  })
  const [pwForm, setPwForm] = useState({ current: '', newPw: '', confirm: '' })
  const [tab, setTab] = useState<'info' | 'password'>('info')

  if (!user) return null

  function handleSaveInfo() {
    if (!form.first_name.trim() || !form.last_name.trim()) { toast('error', 'Name fields are required.'); return }
    updateProfile({ first_name: form.first_name.trim(), last_name: form.last_name.trim(), phone: form.phone.trim() || undefined })
    toast('success', 'Profile updated successfully.')
  }

  function handleChangePassword() {
    if (!pwForm.current) { toast('error', 'Enter your current password.'); return }
    if (pwForm.newPw.length < 8) { toast('error', 'New password must be at least 8 characters.'); return }
    if (pwForm.newPw !== pwForm.confirm) { toast('error', 'Passwords do not match.'); return }
    toast('success', 'Password changed successfully. (Demo mode — no real auth)')
    setPwForm({ current: '', newPw: '', confirm: '' })
  }

  const dept = departments.find(d => d.id === user.department_id)
  const div = divisions.find(d => d.id === user.division_id)
  const unit = units.find(u => u.id === user.unit_id)

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Profile header card */}
      <div className="card p-6 flex items-center gap-5">
        <div className="w-16 h-16 rounded-full bg-lra-navy text-white text-xl font-bold flex items-center justify-center shrink-0">
          {user.first_name[0]}{user.last_name[0]}
        </div>
        <div>
          <h2 className="text-lg font-bold text-gray-800">{user.first_name} {user.last_name}</h2>
          <p className="text-sm text-gray-500">{user.email}</p>
          <div className="flex gap-2 mt-1">
            <span className="badge bg-blue-50 text-blue-700 capitalize">{user.role}</span>
            {user.is_team_lead && <span className="badge bg-purple-100 text-purple-700">Team Lead</span>}
            <span className={`badge ${user.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{user.is_active ? 'Active' : 'Inactive'}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        {(['info', 'password'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${tab === t ? 'bg-white shadow text-lra-navy' : 'text-gray-500 hover:text-gray-700'}`}>
            {t === 'info' ? 'Profile Info' : 'Change Password'}
          </button>
        ))}
      </div>

      {tab === 'info' && (
        <div className="card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">First Name *</label>
              <input value={form.first_name} onChange={e => setForm(f => ({...f, first_name: e.target.value}))} className="input" />
            </div>
            <div>
              <label className="label">Last Name *</label>
              <input value={form.last_name} onChange={e => setForm(f => ({...f, last_name: e.target.value}))} className="input" />
            </div>
            <div>
              <label className="label">Email</label>
              <input value={user.email} disabled className="input opacity-60 cursor-not-allowed" />
            </div>
            <div>
              <label className="label">Phone</label>
              <input value={form.phone} onChange={e => setForm(f => ({...f, phone: e.target.value}))} className="input" placeholder="+231 77 000 0000" />
            </div>
          </div>
          {/* Read-only org info */}
          <div className="border-t border-gray-100 pt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            {[
              { label: 'Department', value: dept?.name },
              { label: 'Division', value: div?.name },
              { label: 'Unit', value: unit?.name },
            ].map(r => (
              <div key={r.label}>
                <p className="text-xs text-gray-400 mb-0.5">{r.label}</p>
                <p className="font-medium text-gray-700">{r.value ?? '—'}</p>
              </div>
            ))}
          </div>
          <button onClick={handleSaveInfo} className="btn-primary flex items-center gap-2 mt-2">
            <Save size={14} /> Save Changes
          </button>
        </div>
      )}

      {tab === 'password' && (
        <div className="card p-6 space-y-4">
          <div>
            <label className="label">Current Password</label>
            <input type="password" value={pwForm.current} onChange={e => setPwForm(f => ({...f, current: e.target.value}))} className="input" placeholder="••••••••" />
          </div>
          <div>
            <label className="label">New Password</label>
            <input type="password" value={pwForm.newPw} onChange={e => setPwForm(f => ({...f, newPw: e.target.value}))} className="input" placeholder="Min. 8 characters" />
          </div>
          <div>
            <label className="label">Confirm New Password</label>
            <input type="password" value={pwForm.confirm} onChange={e => setPwForm(f => ({...f, confirm: e.target.value}))} className="input" />
          </div>
          <button onClick={handleChangePassword} className="btn-primary flex items-center gap-2">
            <Lock size={14} /> Change Password
          </button>
        </div>
      )}
    </div>
  )
}
