import { useState } from 'react'
import { Plus, Edit2, Trash2, CheckCircle, Search, BookOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTickets } from '../context/TicketContext'
import { useToast } from '../components/ui/Toast'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { formatDate, fuzzyMatch } from '../utils'
import type { KnowledgeEntry } from '../types'

type Source = KnowledgeEntry['source']
const SOURCES: Source[] = ['manual', 'chat', 'ticket']
const SOURCE_LABELS: Record<Source, string> = { manual: 'FAQ', chat: 'Chat Capture', ticket: 'Resolution' }

export function KnowledgeBase() {
  const { user } = useAuth()
  const { knowledge, addKnowledge, updateKnowledge, deleteKnowledge } = useTickets()
  const { toast } = useToast()

  const [search, setSearch] = useState('')
  const [srcFilter, setSrcFilter] = useState<Source | 'all'>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState<KnowledgeEntry | null>(null)
  const [form, setForm] = useState({ question: '', answer: '', source: 'manual' as Source, category: '' })

  const isAdmin = user?.role === 'admin'
  const isTech = user?.role === 'technician'

  const filtered = knowledge.filter(k => {
    const matchSrc = srcFilter === 'all' || k.source === srcFilter
    const matchSearch = !search || fuzzyMatch(`${k.question} ${k.answer}`, search)
    const matchVisible = isAdmin || k.is_approved
    return matchSrc && matchSearch && matchVisible
  })
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)

  function openCreate() {
    setEditing(null)
    setForm({ question: '', answer: '', source: 'manual', category: '' })
    setModal(true)
  }

  function openEdit(k: KnowledgeEntry) {
    setEditing(k)
    setForm({ question: k.question, answer: k.answer, source: k.source, category: k.category ?? '' })
    setModal(true)
  }

  function handleSave() {
    if (!form.question.trim() || !form.answer.trim()) { toast('error', 'Question and answer are required.'); return }
    if (editing) {
      updateKnowledge(editing.id, { question: form.question.trim(), answer: form.answer.trim(), source: form.source, category: form.category || undefined })
      toast('success', 'Entry updated.')
    } else {
      addKnowledge({ question: form.question.trim(), answer: form.answer.trim(), source: form.source, category: form.category || undefined, is_approved: isAdmin, created_by: user!.id })
      toast('success', isAdmin ? 'Entry published.' : 'Entry submitted for review.')
    }
    setModal(false)
  }

  function handleApprove(id: string) { updateKnowledge(id, { is_approved: true }); toast('success', 'Entry approved.') }
  function handleDelete(id: string) { deleteKnowledge(id); toast('info', 'Entry deleted.') }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search knowledge base…" className="input pl-9" />
        </div>
        <select value={srcFilter} onChange={e => { setSrcFilter(e.target.value as Source | 'all'); setPage(1) }} className="input w-44">
          <option value="all">All types</option>
          {SOURCES.map(s => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
        </select>
        {(isAdmin || isTech) && (
          <button onClick={openCreate} className="btn-primary flex items-center gap-2"><Plus size={15} /> Add Entry</button>
        )}
      </div>

      {isAdmin && knowledge.some(k => !k.is_approved) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3 text-sm text-yellow-800 font-medium flex items-center gap-2">
          <span>⏳</span> {knowledge.filter(k => !k.is_approved).length} entries pending approval
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card p-10 text-center text-gray-400">
          <BookOpen size={36} className="mx-auto mb-3 text-gray-300" />
          No entries found.
        </div>
      ) : (
        <div className="space-y-3">
          {paged.map(k => (
            <div key={k.id} className={`card p-5 ${!k.is_approved ? 'border-yellow-300 bg-yellow-50/50' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <h3 className="font-semibold text-gray-800">{k.question}</h3>
                    <span className="badge bg-blue-50 text-blue-700 text-xs">{SOURCE_LABELS[k.source]}</span>
                    {k.category && <span className="badge bg-gray-100 text-gray-500 text-xs">{k.category}</span>}
                    {!k.is_approved && <span className="badge bg-yellow-100 text-yellow-700 text-xs">Pending Review</span>}
                  </div>
                  <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-wrap">{k.answer}</p>
                  <p className="text-xs text-gray-400 mt-2">{formatDate(k.created_at)}</p>
                </div>
                {isAdmin && (
                  <div className="flex flex-col gap-2 shrink-0">
                    {!k.is_approved && (
                      <button onClick={() => handleApprove(k.id)} className="btn-ghost p-1.5 text-green-600" title="Approve">
                        <CheckCircle size={16} />
                      </button>
                    )}
                    <button onClick={() => openEdit(k)} className="btn-ghost p-1.5" title="Edit"><Edit2 size={14} /></button>
                    <button onClick={() => handleDelete(k.id)} className="btn-ghost p-1.5 text-red-500" title="Delete"><Trash2 size={14} /></button>
                  </div>
                )}
                {isTech && !isAdmin && k.created_by === user?.id && (
                  <button onClick={() => openEdit(k)} className="btn-ghost p-1.5 shrink-0" title="Edit"><Edit2 size={14} /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {filtered.length > 0 && (
        <Pagination
          total={filtered.length} page={page} pageSize={pageSize}
          onPageChange={p => setPage(p)}
          onPageSizeChange={s => { setPageSize(s); setPage(1) }}
          className="card"
        />
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Edit Entry' : 'Add Knowledge Entry'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Type</label>
              <select value={form.source} onChange={e => setForm(f => ({...f, source: e.target.value as Source}))} className="input">
                {SOURCES.map(s => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Category</label>
              <input value={form.category} onChange={e => setForm(f => ({...f, category: e.target.value}))} className="input" placeholder="e.g. Network, Hardware…" />
            </div>
          </div>
          <div>
            <label className="label">Question / Title *</label>
            <input value={form.question} onChange={e => setForm(f => ({...f, question: e.target.value}))} className="input" placeholder="Enter the question or topic…" />
          </div>
          <div>
            <label className="label">Answer / Content *</label>
            <textarea value={form.answer} onChange={e => setForm(f => ({...f, answer: e.target.value}))} className="input resize-none" rows={6} placeholder="Enter the full answer or resolution steps…" />
          </div>
          <div className="flex gap-3">
            <button onClick={() => setModal(false)} className="btn-secondary flex-1">Cancel</button>
            <button onClick={handleSave} className="btn-primary flex-1">{editing ? 'Save Changes' : (isAdmin ? 'Publish' : 'Submit for Review')}</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
