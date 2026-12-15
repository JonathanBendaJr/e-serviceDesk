import { useState } from 'react'
import { Plus, Megaphone } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/ui/Toast'
import { Modal } from '../components/ui/Modal'
import { formatDateTime } from '../utils'
import type { Announcement } from '../types'

export function Announcements() {
  const { user } = useAuth()
  const { toast } = useToast()
  const isAdmin = user?.role === 'admin'

  const [announcements, setAnnouncements] = useState<Announcement[]>([
    {
      id: 'ann-1', title: 'System Maintenance Notice',
      content: 'The e-Ticketing system will undergo scheduled maintenance on Saturday from 11 PM to 2 AM. Services may be briefly unavailable during this window. Please plan accordingly.',
      created_by: 'admin-1', target_roles: ['admin', 'technician', 'user', 'viewer'],
      created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'ann-2', title: 'New SLA Policy Effective January 2026',
      content: 'The updated SLA policy goes into effect on January 1, 2026. Critical tickets must now be assigned within 30 minutes and resolved within 4 hours. Please review the updated procedures on the Knowledge Base.',
      created_by: 'admin-1', target_roles: ['admin', 'technician'],
      created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
    },
  ])

  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ title: '', content: '', target_roles: ['admin', 'technician', 'user', 'viewer'] as string[] })

  const ROLES = ['admin', 'technician', 'user', 'viewer']

  function toggleRole(r: string) {
    setForm(f => ({
      ...f,
      target_roles: f.target_roles.includes(r) ? f.target_roles.filter(x => x !== r) : [...f.target_roles, r]
    }))
  }

  function handlePost() {
    if (!form.title.trim() || !form.content.trim()) { toast('error', 'Title and content are required.'); return }
    if (form.target_roles.length === 0) { toast('error', 'Select at least one recipient group.'); return }
    const ann: Announcement = {
      id: `ann-${Date.now()}`,
      title: form.title.trim(),
      content: form.content.trim(),
      created_by: user!.id,
      target_roles: form.target_roles,
      created_at: new Date().toISOString(),
    }
    setAnnouncements(prev => [ann, ...prev])
    toast('success', 'Announcement posted.')
    setModal(false)
    setForm({ title: '', content: '', target_roles: ['admin', 'technician', 'user', 'viewer'] })
  }

  const visible = announcements.filter(a => a.target_roles.includes(user?.role ?? ''))

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {isAdmin && (
        <div className="flex justify-end">
          <button onClick={() => setModal(true)} className="btn-primary flex items-center gap-2"><Plus size={15} /> New Announcement</button>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="card p-10 text-center text-gray-400">
          <Megaphone size={36} className="mx-auto mb-3 text-gray-300" />
          No announcements at this time.
        </div>
      ) : visible.map(a => (
        <div key={a.id} className="card p-6">
          <div className="flex items-start gap-3">
            <Megaphone size={18} className="text-lra-accent mt-1 shrink-0" />
            <div className="flex-1">
              <h3 className="font-semibold text-gray-800 mb-1">{a.title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">{a.content}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <span className="text-xs text-gray-400">{formatDateTime(a.created_at)}</span>
                <span className="text-xs text-gray-300">·</span>
                <span className="text-xs text-gray-400">To: {a.target_roles.join(', ')}</span>
              </div>
            </div>
          </div>
        </div>
      ))}

      <Modal open={modal} onClose={() => setModal(false)} title="New Announcement" size="lg">
        <div className="space-y-4">
          <div>
            <label className="label">Title *</label>
            <input value={form.title} onChange={e => setForm(f => ({...f, title: e.target.value}))} className="input" placeholder="Announcement subject…" />
          </div>
          <div>
            <label className="label">Message *</label>
            <textarea value={form.content} onChange={e => setForm(f => ({...f, content: e.target.value}))} className="input resize-none" rows={6} placeholder="Write the announcement body…" />
          </div>
          <div>
            <label className="label">Recipient Groups</label>
            <div className="flex flex-wrap gap-3 mt-2">
              {ROLES.map(r => (
                <label key={r} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={form.target_roles.includes(r)} onChange={() => toggleRole(r)} className="w-4 h-4" />
                  <span className="capitalize">{r}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-3 mt-2">
            <button onClick={() => setModal(false)} className="btn-secondary flex-1">Cancel</button>
            <button onClick={handlePost} className="btn-primary flex-1">Post Announcement</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
