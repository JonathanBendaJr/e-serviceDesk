import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, X, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTickets } from '../context/TicketContext'
import { useToast } from '../components/ui/Toast'
import { caseTypes, getProfile } from '../data/mock'
import type { TicketPriority } from '../types'

const MAX_FILES = 3
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

export function NewTicket() {
  const { user } = useAuth()
  const { addTicket, addNotification, addComment } = useTickets()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [caseTypeId, setCaseTypeId] = useState('')
  const [description, setDescription] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const selectedCase = caseTypes.find(c => c.id === caseTypeId)

  function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(e.target.files ?? [])
    setError('')
    for (const f of incoming) {
      if (!ALLOWED_TYPES.includes(f.type)) { setError(`${f.name}: only JPEG, PNG, GIF, WebP images allowed.`); return }
      if (f.size > MAX_FILE_SIZE) { setError(`${f.name}: exceeds 5 MB limit.`); return }
    }
    const combined = [...files, ...incoming].slice(0, MAX_FILES)
    if (files.length + incoming.length > MAX_FILES) setError(`Only ${MAX_FILES} images allowed. Extra files removed.`)
    setFiles(combined)
    e.target.value = ''
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!caseTypeId) { setError('Please select a case type.'); return }
    if (!description.trim()) { setError('Description is required.'); return }

    setSubmitting(true)
    // Simulate async
    await new Promise(r => setTimeout(r, 600))

    const ticket = addTicket({
      title: selectedCase!.title,
      description: description.trim(),
      status: 'Submitted',
      priority: selectedCase!.priority as TicketPriority,
      created_by: user!.id,
      team_id: selectedCase!.team_id,
      case_type_id: caseTypeId,
      image_urls: files.map(f => URL.createObjectURL(f)),
    })

    const submitterName = getProfile(user!.id)?.first_name ?? 'User'

    if (ticket.auto_assigned && ticket.assigned_to) {
      // Auto-assigned path
      const tech = getProfile(ticket.assigned_to)
      const techName = tech ? `${tech.first_name} ${tech.last_name}` : 'a technician'
      addComment({ ticket_id: ticket.id, user_id: user!.id, content: `Ticket auto-assigned to ${techName} by Service Desk Agent (least active workload).`, is_system: true })
      addNotification({ user_id: ticket.assigned_to, ticket_id: ticket.id, type: 'ticket_assigned', message: `You have been auto-assigned ticket "${ticket.title}" submitted by ${submitterName}.`, is_read: false })
      addNotification({ user_id: 'u-admin', ticket_id: ticket.id, type: 'ticket_created', message: `New ticket "${ticket.title}" auto-assigned to ${techName}.`, is_read: false })
    } else {
      // No team / no available tech — needs manual assignment
      addComment({ ticket_id: ticket.id, user_id: user!.id, content: 'No team could be determined from the case type. Ticket is pending manual assignment by the administrator.', is_system: true })
      addNotification({ user_id: 'u-admin', ticket_id: ticket.id, type: 'ticket_created', message: `New ticket "${ticket.title}" submitted by ${submitterName} — requires manual assignment (no team).`, is_read: false })
    }

    setSubmitting(false)
    toast('success', 'Ticket submitted successfully!')
    navigate('/my-tickets')
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-6">Submit a Support Request</h2>

        {error && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm mb-4">
            <AlertCircle size={16} /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Case Type */}
          <div>
            <label className="label">Case Type *</label>
            <select value={caseTypeId} onChange={e => setCaseTypeId(e.target.value)} className="input" required>
              <option value="">— Select a case type —</option>
              {caseTypes.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            {selectedCase && (
              <div className="mt-2 text-xs text-gray-500 bg-gray-50 rounded-lg p-3">
                <span className="font-medium">Default priority:</span> {selectedCase.priority} &nbsp;•&nbsp;
                {selectedCase.sla_assign_hours && <><span className="font-medium">Assignment SLA:</span> {selectedCase.sla_assign_hours}h &nbsp;•&nbsp;</>}
                {selectedCase.sla_resolution_hours && <><span className="font-medium">Resolution SLA:</span> {selectedCase.sla_resolution_hours}h</>}
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="label">Description *</label>
            <textarea
              value={description} onChange={e => setDescription(e.target.value)}
              className="input resize-none" rows={5} required
              placeholder="Describe your issue in detail — include error messages, affected devices, and when the problem started."
            />
          </div>

          {/* File upload */}
          <div>
            <label className="label">Attachments (optional — up to 3 images, 5 MB each)</label>
            <label className="flex flex-col items-center gap-2 border-2 border-dashed border-gray-200 rounded-xl p-5 cursor-pointer hover:border-lra-navy hover:bg-blue-50/30 transition-colors">
              <Upload size={20} className="text-gray-400" />
              <span className="text-sm text-gray-500">Click to select images</span>
              <input type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple className="hidden" onChange={handleFiles} disabled={files.length >= MAX_FILES} />
            </label>
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-gray-100 rounded-lg px-3 py-1.5 text-xs text-gray-700">
                    <span className="truncate max-w-[120px]">{f.name}</span>
                    <button type="button" onClick={() => setFiles(fs => fs.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500">
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={() => navigate(-1)} className="btn-secondary flex-1 justify-center">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary flex-1 justify-center">
              {submitting ? 'Submitting…' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
