import { useState, useMemo, type KeyboardEvent } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft, MessageSquare, Paperclip, AlertCircle, Image as ImageIcon,
  PauseCircle, PlayCircle, CheckCircle2, XCircle, UserCheck, ChevronRight, Bot,
  ArrowRight, Users,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTickets } from '../../context/TicketContext'
import { useToast } from '../../components/ui/Toast'
import { Modal } from '../../components/ui/Modal'
import { profiles, teams, teamMembers, getProfile, getCaseType, getTeam, getDept, fullName } from '../../data/mock'
import { priorityColor, statusColor, formatDateTime, relativeTime, getSLATargets, isBreach } from '../../utils'
import type { TicketPriority } from '../../types'

/** Ordered lifecycle steps for the progress indicator */
const LIFECYCLE = ['Submitted', 'Open', 'Assigned', 'In Progress', 'Pending', 'Resolved', 'Awaiting Confirmation', 'Closed'] as const

export function TicketDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const {
    tickets, comments, updateTicket, addComment, addNotification,
    pendTicket, resumeTicket, confirmResolution, rejectResolution,
    handOffToNextTeam, assignPipelineStep,
  } = useTickets()
  const { toast } = useToast()

  const [comment, setComment] = useState('')
  const [previewImg, setPreviewImg] = useState<string | null>(null)

  // Pending modal
  const [pendModal, setPendModal] = useState(false)
  const [pendReason, setPendReason] = useState('')

  // Resolve modal (requires a resolution note)
  const [resolveModal, setResolveModal] = useState(false)
  const [resolveNote, setResolveNote] = useState('')

  // Hand-off modal (complete current pipeline step, send to next team)
  const [handoffModal, setHandoffModal] = useState(false)
  const [handoffNotes, setHandoffNotes] = useState('')

  // Pipeline step assign modal (team lead assigns within their team for a step)
  const [pipeAssignModal, setPipeAssignModal] = useState(false)
  const [pipeAssignStep, setPipeAssignStep] = useState(0)  // order number
  const [pipeAssignTo, setPipeAssignTo]     = useState('')

  // Manual assign modal (admin/lead)
  const [assignModal, setAssignModal] = useState(false)
  const [assignTo, setAssignTo] = useState('')
  const [assignPriority, setAssignPriority] = useState<TicketPriority>('Medium')

  const ticket = tickets.find(t => t.id === id)
  if (!ticket) return (
    <div className="card p-10 text-center text-gray-400">
      <AlertCircle size={40} className="mx-auto mb-3 text-gray-300" />
      Ticket not found or you don't have access.
      <button onClick={() => navigate(-1)} className="btn-secondary mt-4 mx-auto block">Go back</button>
    </div>
  )

  const t = ticket
  const ticketComments = comments.filter(c => c.ticket_id === id).sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  const requester = getProfile(t.created_by)
  const assignee = t.assigned_to ? getProfile(t.assigned_to) : null
  const caseType = getCaseType(t.case_type_id ?? '')
  const team = getTeam(t.team_id ?? '')
  const slaTargets = getSLATargets(t)
  const assignBreached = isBreach(t, 'assign')
  const resolveBreached = isBreach(t, 'resolve')

  const isAdmin    = user?.role === 'admin'
  const isLead     = !!user?.is_team_lead
  const isTech     = user?.role === 'technician'
  const isRequester = t.created_by === user?.id
  const isAssigned  = t.assigned_to === user?.id

  // Lead can manage only tickets belonging to their own led team(s)
  const isMyTeamTicket = isLead && (user?.led_team_ids ?? []).some(tid => tid === t.team_id)
  const canManage  = isAdmin || isMyTeamTicket
  const canAct     = canManage || (isTech && isAssigned)

  // Ticket has no team (e.g. "Other IT Issue") — only admin can initially assign
  const isUnrouted = !t.team_id

  // Can the current user open the assign/reassign modal?
  const canReassign = isAdmin || isMyTeamTicket

  // Pipeline helpers
  const pipeline     = t.pipeline ?? []
  const pipelineStep = t.pipeline_step ?? 0
  const isMultiTeam  = pipeline.length > 1
  const activeStep   = pipeline[pipelineStep]
  const isLastStep   = pipelineStep >= pipeline.length - 1
  // Can the current user act on the ACTIVE pipeline step?
  const isActiveStepMyTeam = isLead && activeStep && (user?.led_team_ids ?? []).includes(activeStep.team_id)
  // Current user is assigned to the active step
  const isActiveStepAssigned = activeStep?.assigned_to === user?.id

  // For pipeline-step assignment: technicians in the given step's team
  const pipeStepCandidates = useMemo(() => {
    const stepObj = pipeline.find(s => s.order === pipeAssignStep)
    if (!stepObj) return []
    return profiles.filter(p => p.role === 'technician' && p.is_active && (p.team_ids ?? []).includes(stepObj.team_id))
      .sort((a, b) => a.first_name.localeCompare(b.first_name))
  }, [pipeline, pipeAssignStep])

  // Active-ticket workload counts for the reassign modal
  const { tickets: allTickets } = useTickets()
  const workloadMap = useMemo(() => {
    const m = new Map<string, number>()
    allTickets.forEach(tk => {
      if (['Open','Assigned','In Progress','Pending'].includes(tk.status) && tk.assigned_to)
        m.set(tk.assigned_to, (m.get(tk.assigned_to) ?? 0) + 1)
    })
    return m
  }, [allTickets])

  // For the assign modal — if admin is assigning an unrouted ticket, they pick team first
  const [assignTeamId, setAssignTeamId] = useState(t.team_id ?? '')

  // Candidates for reassignment:
  //   • Admin on a routed ticket    → technicians in this ticket's team
  //   • Admin on an unrouted ticket → technicians in the selected team
  //   • Team lead                   → technicians in their own led team
  const targetTeamId = isAdmin ? (assignTeamId || t.team_id) : (user?.led_team_ids?.[0] ?? t.team_id)
  const assignCandidates = useMemo(() => profiles.filter(p =>
    p.role === 'technician' && p.is_active &&
    (targetTeamId ? p.team_ids?.includes(targetTeamId) : true)
  ).sort((a, b) => a.first_name.localeCompare(b.first_name)), [targetTeamId])

  // ── Action handlers ───────────────────────────────────────────────────────

  function sysComment(content: string) {
    addComment({ ticket_id: t.id, user_id: user!.id, content, is_system: true })
  }

  function notify(userId: string, message: string) {
    addNotification({ user_id: userId, ticket_id: t.id, type: 'status_changed', message, is_read: false })
  }

  function handleStartWorking() {
    updateTicket(t.id, { status: 'In Progress' })
    if (isMultiTeam && activeStep) {
      const teamName = teams.find(tm => tm.id === activeStep.team_id)?.name ?? 'your team'
      sysComment(`Step ${activeStep.order} (${teamName}) work started. SLA clock running.`)
    } else {
      sysComment('Ticket acknowledged. Work is now in progress.')
    }
    notify(t.created_by, `Your ticket "${t.title}" is now In Progress.`)
    toast('success', 'Ticket is now In Progress.')
  }

  function handleHandOff() {
    if (!handoffNotes.trim()) { toast('error', 'Please provide handoff notes.'); return }
    const stepTeam = teams.find(tm => tm.id === activeStep?.team_id)?.name ?? ''
    const nextTeam = pipeline[pipelineStep + 1]
    const nextTeamName = nextTeam ? (teams.find(tm => tm.id === nextTeam.team_id)?.name ?? '') : ''
    handOffToNextTeam(t.id, handoffNotes.trim(), user!.id)
    if (isLastStep) {
      sysComment(`Step ${activeStep?.order} (${stepTeam}) completed. All pipeline steps done — awaiting requester confirmation.`)
      notify(t.created_by, `Your ticket "${t.title}" has been fully resolved — please confirm or reject the solution.`)
    } else {
      sysComment(`Step ${activeStep?.order} (${stepTeam}) completed. Ticket handed off to ${nextTeamName} for the next step. Notes: ${handoffNotes.trim()}`)
      notify(t.created_by, `Your ticket "${t.title}" has been passed to ${nextTeamName} for further work.`)
    }
    toast('success', isLastStep ? 'All steps complete — awaiting confirmation.' : `Handed off to ${nextTeamName}.`)
    setHandoffModal(false); setHandoffNotes('')
  }

  function handlePipelineAssign() {
    if (!pipeAssignTo) return
    assignPipelineStep(t.id, pipeAssignStep, pipeAssignTo, user!.id)
    const tech = getProfile(pipeAssignTo)
    const techName = tech ? fullName(tech) : pipeAssignTo
    sysComment(`Step ${pipeAssignStep} assigned to ${techName} by ${fullName(user as Parameters<typeof fullName>[0])}.`)
    notify(t.created_by, `Your ticket "${t.title}" has been assigned to ${techName} for the next phase.`)
    toast('success', `Step ${pipeAssignStep} assigned to ${techName}.`)
    setPipeAssignModal(false); setPipeAssignTo('')
  }

  function handlePend() {
    if (!pendReason.trim()) { toast('error', 'Please provide a reason.'); return }
    pendTicket(t.id, pendReason.trim())
    sysComment(`Ticket set to Pending — SLA paused. Reason: ${pendReason.trim()}`)
    notify(t.created_by, `Your ticket "${t.title}" is Pending. SLA timer paused.`)
    toast('success', 'Ticket is now Pending — SLA paused.')
    setPendModal(false); setPendReason('')
  }

  function handleResume() {
    resumeTicket(t.id)
    sysComment('Ticket resumed from Pending. SLA timer restarted.')
    notify(t.created_by, `Your ticket "${t.title}" is back In Progress.`)
    toast('success', 'Ticket resumed — SLA running.')
  }

  function handleMarkResolved() {
    if (!resolveNote.trim()) { toast('error', 'Please describe the resolution applied.'); return }
    updateTicket(t.id, { status: 'Awaiting Confirmation' })
    addComment({ ticket_id: t.id, user_id: user!.id, content: resolveNote.trim(), is_system: false })
    sysComment('Issue resolved. Awaiting confirmation from requester.')
    notify(t.created_by, `Your ticket "${t.title}" has been resolved — please confirm or reject the solution.`)
    if (t.assigned_to && t.assigned_to !== user!.id) notify(t.assigned_to, `Ticket "${t.title}" marked resolved, awaiting user confirmation.`)
    toast('success', 'Marked resolved — awaiting requester confirmation.')
    setResolveModal(false); setResolveNote('')
  }

  function handleConfirm() {
    confirmResolution(t.id)
    sysComment('Requester confirmed the resolution. Ticket closed.')
    if (t.assigned_to) notify(t.assigned_to, `Requester confirmed resolution of "${t.title}". Ticket closed.`)
    toast('success', 'Resolution confirmed — ticket closed.')
  }

  function handleReject() {
    rejectResolution(t.id)
    sysComment('Requester indicated the issue is not resolved. Ticket re-opened to In Progress.')
    if (t.assigned_to) notify(t.assigned_to, `Requester rejected the resolution of "${t.title}". Ticket re-opened.`)
    toast('info', 'Resolution rejected — ticket re-opened.')
  }

  function handleAssign() {
    if (!assignTo) return
    const wasUnassigned  = !t.assigned_to
    const prevAssignee   = t.assigned_to
    const resolvedTeamId = isUnrouted ? assignTeamId : t.team_id
    const tech = getProfile(assignTo)
    const techName = tech ? fullName(tech) : assignTo
    updateTicket(t.id, {
      status: 'Assigned', assigned_to: assignTo, priority: assignPriority,
      team_id: resolvedTeamId || t.team_id,
      auto_assigned: false,
    })
    sysComment(wasUnassigned
      ? `Ticket manually assigned to ${techName} by ${user!.first_name} ${user!.last_name}.`
      : `Ticket re-assigned from ${prevAssignee ? fullName(getProfile(prevAssignee)!) : 'previous assignee'} to ${techName} by ${user!.first_name} ${user!.last_name}.`)
    notify(assignTo, `You have been ${wasUnassigned ? 'assigned' : 're-assigned'} ticket "${t.title}".`)
    if (!wasUnassigned && prevAssignee && prevAssignee !== assignTo)
      notify(prevAssignee, `Ticket "${t.title}" has been re-assigned away from you.`)
    notify(t.created_by, `Your ticket "${t.title}" has been ${wasUnassigned ? 'assigned to' : 're-assigned to'} ${techName}.`)
    toast('success', `Ticket assigned to ${techName}.`)
    setAssignModal(false); setAssignTo('')
  }

  function handleClose() {
    updateTicket(t.id, { status: 'Closed' })
    sysComment('Ticket closed by administrator.')
    notify(t.created_by, `Your ticket "${t.title}" has been closed.`)
    toast('success', 'Ticket closed.')
  }

  function handleComment() {
    if (!comment.trim()) { toast('error', 'Comment cannot be empty.'); return }
    addComment({ ticket_id: t.id, user_id: user!.id, content: comment.trim(), is_system: false })
    if (user!.id !== t.created_by) {
      notify(t.created_by, `${user!.first_name} commented on your ticket "${t.title}".`)
    }
    toast('success', 'Comment added.')
    setComment('')
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleComment()
  }

  // ── Lifecycle step index ─────────────────────────────────────────────────
  const stepIdx = LIFECYCLE.indexOf(t.status as typeof LIFECYCLE[number])

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={() => navigate(-1)} className="btn-ghost p-2"><ArrowLeft size={18} /></button>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-gray-800 truncate">{t.title}</h2>
          <span className="text-xs text-gray-400">#{t.id}</span>
        </div>
        <span className={`badge ${statusColor[t.status]}`}>{t.status}</span>
        <span className={`badge ${priorityColor[t.priority]}`}>{t.priority}</span>

        {/* Contextual action buttons */}
        {/* Assign / Reassign */}
        {canReassign && !['Closed', 'Awaiting Confirmation', 'Resolved'].includes(t.status) && (
          <button
            onClick={() => {
              setAssignTo(t.assigned_to ?? '')
              setAssignPriority(t.priority)
              setAssignTeamId(t.team_id ?? '')
              setAssignModal(true)
            }}
            className="btn-secondary text-xs py-1.5 flex items-center gap-1.5"
          >
            <UserCheck size={13} /> {t.assigned_to ? 'Reassign' : 'Assign'}
          </button>
        )}

        {/* Start Working: Assigned → In Progress */}
        {t.status === 'Assigned' && canAct && (
          <button onClick={handleStartWorking} className="btn-primary text-xs py-1.5 flex items-center gap-1.5">
            <ChevronRight size={13} /> Start Working
          </button>
        )}

        {/* Set Pending: In Progress → Pending */}
        {t.status === 'In Progress' && canAct && (
          <button
            onClick={() => setPendModal(true)}
            className="btn-secondary text-xs py-1.5 flex items-center gap-1.5 text-orange-700 border-orange-200 hover:bg-orange-50"
          >
            <PauseCircle size={13} /> Set Pending
          </button>
        )}

        {/* Resume: Pending → In Progress */}
        {t.status === 'Pending' && canAct && (
          <button
            onClick={handleResume}
            className="btn-secondary text-xs py-1.5 flex items-center gap-1.5 text-green-700 border-green-200 hover:bg-green-50"
          >
            <PlayCircle size={13} /> Resume
          </button>
        )}

        {/* Complete & Hand Off (multi-team, non-last step) */}
        {['In Progress', 'Pending'].includes(t.status) && isMultiTeam && !isLastStep &&
          (canAct || isActiveStepAssigned) && (
          <button
            onClick={() => setHandoffModal(true)}
            className="btn-primary text-xs py-1.5 flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700"
          >
            <ArrowRight size={13} /> Complete &amp; Hand Off
          </button>
        )}

        {/* Mark Resolved: last step of pipeline OR single-team */}
        {['In Progress', 'Pending'].includes(t.status) && canAct && (!isMultiTeam || isLastStep) && (
          <button
            onClick={() => setResolveModal(true)}
            className="btn-primary text-xs py-1.5 flex items-center gap-1.5 bg-green-600 hover:bg-green-700"
          >
            <CheckCircle2 size={13} /> Mark Resolved
          </button>
        )}

        {/* Requester confirms / rejects */}
        {t.status === 'Awaiting Confirmation' && (isRequester || isAdmin) && (
          <>
            <button
              onClick={handleConfirm}
              className="btn-primary text-xs py-1.5 flex items-center gap-1.5 bg-green-600 hover:bg-green-700"
            >
              <CheckCircle2 size={13} /> Confirm Solution
            </button>
            <button
              onClick={handleReject}
              className="btn-secondary text-xs py-1.5 flex items-center gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
            >
              <XCircle size={13} /> Reject / Reopen
            </button>
          </>
        )}

        {/* Admin force-close */}
        {isAdmin && !(['Closed', 'Submitted', 'Open'] as string[]).includes(t.status) && t.status !== 'Awaiting Confirmation' && (
          <button
            onClick={handleClose}
            className="btn-secondary text-xs py-1.5 text-gray-500 hover:text-gray-700"
          >
            Close
          </button>
        )}
      </div>

      {/* Lifecycle progress bar */}
      <div className="card px-5 py-4">
        <div className="flex items-center gap-0">
          {LIFECYCLE.filter(s => s !== 'Resolved').map((step, i, arr) => {
            // Map display index to actual lifecycle index (skip 'Resolved' in display since it auto-transitions)
            const realIdx = LIFECYCLE.indexOf(step)
            const done = stepIdx > realIdx
            const active = stepIdx === realIdx
            const isLast = i === arr.length - 1
            return (
              <div key={step} className="flex items-center flex-1 min-w-0">
                <div className="flex flex-col items-center flex-1 min-w-0">
                  <div className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    done ? 'bg-green-500 text-white' : active ? 'bg-lra-navy text-white' : 'bg-gray-200 text-gray-400'
                  }`}>
                    {done ? '✓' : i + 1}
                  </div>
                  <span className={`text-[9px] mt-1 text-center leading-tight ${active ? 'text-lra-navy font-semibold' : done ? 'text-green-600' : 'text-gray-400'}`}>
                    {step}
                  </span>
                </div>
                {!isLast && (
                  <div className={`h-0.5 flex-1 mx-1 mb-4 ${done ? 'bg-green-400' : 'bg-gray-200'}`} />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Pipeline Progress (multi-team tickets only) ───────────────────────── */}
      {isMultiTeam && (
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Users size={15} className="text-indigo-500" />
            <h3 className="text-sm font-semibold text-gray-700">Multi-Team Pipeline</h3>
            <span className="ml-auto text-xs text-gray-400">Step {pipelineStep + 1} of {pipeline.length}</span>
          </div>
          <div className="flex items-stretch gap-0">
            {pipeline.map((step, i) => {
              const teamName  = teams.find(tm => tm.id === step.team_id)?.name ?? step.team_id
              const techProf  = step.assigned_to ? getProfile(step.assigned_to) : null
              const isDone    = step.status === 'completed'
              const isActive  = step.status === 'active'
              const isPending = step.status === 'pending'
              const isLast_   = i === pipeline.length - 1
              const myTeam    = isLead && (user?.led_team_ids ?? []).includes(step.team_id)
              const needsAssign = isActive && !step.assigned_to && (isAdmin || myTeam)

              return (
                <div key={step.order} className="flex items-stretch flex-1 min-w-0">
                  <div className={`flex-1 rounded-xl border-2 p-3 relative ${isDone ? 'border-green-300 bg-green-50' : isActive ? 'border-indigo-300 bg-indigo-50' : 'border-gray-200 bg-gray-50/50'}`}>
                    {/* Step number */}
                    <div className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center mb-2 ${isDone ? 'bg-green-500 text-white' : isActive ? 'bg-indigo-600 text-white' : 'bg-gray-300 text-gray-500'}`}>
                      {isDone ? '✓' : step.order}
                    </div>
                    <div className={`text-[11px] font-semibold truncate ${isActive ? 'text-indigo-700' : isDone ? 'text-green-700' : 'text-gray-400'}`}>{teamName}</div>
                    <div className={`text-[10px] mt-0.5 ${isActive ? 'text-indigo-500' : isDone ? 'text-green-600' : 'text-gray-400'}`}>
                      {step.allocation_pct}% of points
                    </div>
                    {techProf && (
                      <div className="text-[10px] mt-1 text-gray-600 truncate">
                        {isDone ? '✓ ' : ''}{techProf.first_name} {techProf.last_name[0]}.
                      </div>
                    )}
                    {isActive && !techProf && (
                      <div className="text-[10px] mt-1 text-amber-600 italic">Unassigned</div>
                    )}
                    {needsAssign && (
                      <button
                        onClick={() => { setPipeAssignStep(step.order); setPipeAssignTo(''); setPipeAssignModal(true) }}
                        className="mt-1.5 text-[10px] badge bg-indigo-100 text-indigo-700 cursor-pointer hover:bg-indigo-200 flex items-center gap-0.5"
                      >
                        <UserCheck size={9} /> Assign
                      </button>
                    )}
                    {step.handoff_notes && (
                      <div className="mt-1 text-[10px] text-gray-500 truncate" title={step.handoff_notes}>
                        📝 {step.handoff_notes}
                      </div>
                    )}
                  </div>
                  {!isLast_ && (
                    <div className="flex items-center px-1">
                      <ArrowRight size={14} className={isDone ? 'text-green-400' : 'text-gray-300'} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main */}
        <div className="lg:col-span-2 space-y-5">
          {/* Awaiting Confirmation banner for requester */}
          {t.status === 'Awaiting Confirmation' && isRequester && (
            <div className="flex gap-3 bg-teal-50 border border-teal-200 rounded-xl px-4 py-4 text-sm text-teal-800">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-teal-500" />
              <div>
                <p className="font-semibold">Your ticket has been resolved</p>
                <p className="text-xs mt-0.5 mb-3">Please review the resolution notes below and confirm whether the issue has been fixed.</p>
                <div className="flex gap-2">
                  <button onClick={handleConfirm} className="btn-primary text-xs py-1.5 bg-teal-600 hover:bg-teal-700">Confirm Solution</button>
                  <button onClick={handleReject} className="btn-secondary text-xs py-1.5 text-red-600 border-red-200 hover:bg-red-50">Reject / Reopen</button>
                </div>
              </div>
            </div>
          )}

          {/* Pending banner */}
          {t.status === 'Pending' && (
            <div className="flex gap-3 bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 text-sm text-orange-800">
              <PauseCircle size={16} className="shrink-0 mt-0.5 text-orange-500" />
              <div>
                <p className="font-semibold">SLA timer paused</p>
                <p className="text-xs mt-0.5">Work is temporarily suspended. The SLA countdown resumes when the ticket is set back to In Progress.</p>
                {t.pending_reason && <p className="text-xs mt-1 font-medium">Reason: {t.pending_reason}</p>}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-600 mb-3">Description</h3>
            <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{t.description}</p>
          </div>

          {/* Attachments */}
          {t.image_urls && t.image_urls.length > 0 && (
            <div className="card p-5">
              <h3 className="text-sm font-semibold text-gray-600 mb-3 flex items-center gap-2"><Paperclip size={15} /> Attachments</h3>
              <div className="flex flex-wrap gap-3">
                {t.image_urls.map((url, i) => (
                  <div key={i} className="border border-gray-200 rounded-lg overflow-hidden w-32 h-24 relative group cursor-pointer" onClick={() => setPreviewImg(url)}>
                    <img src={url} alt={`Attachment ${i + 1}`} className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <ImageIcon size={20} className="text-white" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Comments & Activity */}
          <div className="card">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-2">
              <MessageSquare size={15} className="text-gray-500" />
              <h3 className="text-sm font-semibold text-gray-600">Comments & Activity</h3>
              <span className="badge bg-gray-100 text-gray-500 ml-auto">{ticketComments.length}</span>
            </div>
            <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
              {ticketComments.length === 0 ? (
                <div className="p-6 text-sm text-gray-400 text-center">No comments yet.</div>
              ) : ticketComments.map(c => {
                const author = getProfile(c.user_id)
                return (
                  <div key={c.id} className={`px-5 py-4 ${c.is_system ? 'bg-blue-50/40' : ''}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-6 h-6 rounded-full text-white text-[10px] font-bold flex items-center justify-center ${c.is_system ? 'bg-gray-400' : 'bg-lra-navy'}`}>
                        {author ? author.first_name[0] + author.last_name[0] : '?'}
                      </div>
                      <span className="text-xs font-semibold text-gray-700">{author ? `${author.first_name} ${author.last_name}` : 'System'}</span>
                      {c.is_system && <span className="badge bg-gray-100 text-gray-400 text-[10px]">System</span>}
                      <span className="text-[10px] text-gray-400 ml-auto">{relativeTime(c.created_at)}</span>
                    </div>
                    <p className="text-sm text-gray-700 leading-relaxed">{c.content}</p>
                  </div>
                )
              })}
            </div>
            {/* Add comment */}
            {t.status !== 'Closed' && (
              <div className="px-5 py-4 border-t border-gray-100">
                <textarea
                  value={comment} onChange={e => setComment(e.target.value)} onKeyDown={handleKeyDown}
                  placeholder="Add a comment… (Ctrl+Enter to submit)"
                  className="input resize-none" rows={3}
                />
                <button onClick={handleComment} disabled={!comment.trim()} className="btn-primary mt-2 ml-auto block">Add Comment</button>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-5">
          <div className="card p-5 space-y-4 text-sm">
            <h3 className="font-semibold text-gray-600 text-xs uppercase tracking-wide">Details</h3>
            <div>
              <span className="text-gray-400 text-xs">Case Type</span>
              <p className="font-medium text-gray-800 mt-0.5">{caseType?.title ?? 'General'}</p>
            </div>
            <div>
              <span className="text-gray-400 text-xs">Team</span>
              <p className="font-medium text-gray-800 mt-0.5">
                {team?.name ?? <span className="italic text-amber-600">Unrouted — needs assignment</span>}
              </p>
            </div>
            <div>
              <span className="text-gray-400 text-xs">Created</span>
              <p className="font-medium text-gray-800 mt-0.5">{formatDateTime(t.created_at)}</p>
            </div>
            <div>
              <span className="text-gray-400 text-xs">Requester</span>
              <p className="font-medium text-gray-800 mt-0.5">{requester ? `${requester.first_name} ${requester.last_name}` : 'Unknown'}</p>
              {requester?.phone && <p className="text-xs text-gray-500">{requester.phone}</p>}
              {requester?.department_id && <p className="text-xs text-gray-500">{getDept(requester.department_id)?.name}</p>}
            </div>
            <div>
              <span className="text-gray-400 text-xs">Assignee</span>
              <div className="mt-0.5">
                {assignee
                  ? <div>
                      <p className="font-medium text-gray-800">{assignee.first_name} {assignee.last_name}</p>
                      {t.auto_assigned && (
                        <div className="flex items-center gap-1 mt-1 text-[10px] text-blue-600 bg-blue-50 rounded px-2 py-0.5 w-fit">
                          <Bot size={10} /> Auto-assigned by Service Desk Agent
                        </div>
                      )}
                    </div>
                  : <span className="italic text-amber-600">Unassigned</span>}
              </div>
            </div>
          </div>

          {/* Unrouted ticket alert for admin */}
          {isUnrouted && t.status === 'Open' && isAdmin && (
            <div className="card p-4 border border-amber-200 bg-amber-50 text-sm text-amber-800 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle size={15} /> Manual Assignment Required
              </div>
              <p className="text-xs">This ticket has no associated team (case type: <strong>{caseType?.title}</strong>). Please assign it to the appropriate team and technician.</p>
              <button onClick={() => { setAssignTo(''); setAssignTeamId(''); setAssignPriority(t.priority); setAssignModal(true) }}
                className="btn-primary text-xs py-1.5 flex items-center gap-1.5">
                <UserCheck size={12} /> Assign Now
              </button>
            </div>
          )}

          {/* SLA card */}
          <div className="card p-5 space-y-3 text-sm">
            <h3 className="font-semibold text-gray-600 text-xs uppercase tracking-wide">SLA</h3>
            <div className="flex justify-between">
              <span className="text-gray-500">Assign target</span>
              <span className={`font-semibold ${assignBreached ? 'text-red-600' : 'text-green-600'}`}>
                {slaTargets.assign}h {assignBreached ? '⚠ Breach' : '✓'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Resolve target</span>
              <span className={`font-semibold ${resolveBreached ? 'text-red-600' : 'text-green-600'}`}>
                {slaTargets.resolve}h {resolveBreached ? '⚠ Breach' : '✓'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">SLA clock</span>
              <span className={`font-medium ${t.status === 'Pending' ? 'text-orange-600' : t.status === 'Closed' || t.status === 'Resolved' ? 'text-gray-400' : 'text-gray-700'}`}>
                {t.status === 'Pending' ? '⏸ Paused' : t.status === 'Closed' ? '■ Stopped' : '▶ Running'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}

      {/* Pending modal */}
      <Modal open={pendModal} onClose={() => setPendModal(false)} title="Set Ticket to Pending" size="sm">
        <div className="space-y-4">
          <div className="flex gap-3 bg-orange-50 border border-orange-200 rounded-xl p-4 text-sm text-orange-800">
            <PauseCircle size={16} className="shrink-0 mt-0.5 text-orange-500" />
            <p>The <strong>SLA countdown will pause</strong> while the ticket is Pending. Provide a reason so the team knows what is blocking progress.</p>
          </div>
          <div>
            <label className="label">Reason *</label>
            <textarea
              value={pendReason} onChange={e => setPendReason(e.target.value)}
              className="input resize-none" rows={3}
              placeholder="e.g. Waiting for user to provide error logs, awaiting hardware delivery…"
              autoFocus
            />
          </div>
          <div className="flex gap-3">
            <button onClick={() => { setPendModal(false); setPendReason('') }} className="btn-secondary flex-1">Cancel</button>
            <button onClick={handlePend} className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors">
              Set Pending
            </button>
          </div>
        </div>
      </Modal>

      {/* Resolve modal */}
      <Modal open={resolveModal} onClose={() => setResolveModal(false)} title="Mark as Resolved" size="sm">
        <div className="space-y-4">
          <div className="flex gap-3 bg-green-50 border border-green-200 rounded-xl p-4 text-sm text-green-800">
            <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-green-500" />
            <p>The ticket will be sent to <strong>Awaiting Confirmation</strong>. The requester will be notified to verify the solution.</p>
          </div>
          <div>
            <label className="label">Resolution Notes *</label>
            <textarea
              value={resolveNote} onChange={e => setResolveNote(e.target.value)}
              className="input resize-none" rows={4}
              placeholder="Describe what was done to resolve the issue…"
              autoFocus
            />
          </div>
          <div className="flex gap-3">
            <button onClick={() => { setResolveModal(false); setResolveNote('') }} className="btn-secondary flex-1">Cancel</button>
            <button onClick={handleMarkResolved} className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors">
              Submit Resolution
            </button>
          </div>
        </div>
      </Modal>

      {/* Assign modal */}
      <Modal open={assignModal} onClose={() => setAssignModal(false)} title={t.assigned_to ? 'Reassign Ticket' : 'Assign Ticket'} size="sm">
        <div className="space-y-4">
          <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3">{t.title}</div>

          {/* Auto-assign note for reassignment */}
          {t.auto_assigned && t.assigned_to && (
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700">
              <Bot size={14} className="shrink-0 mt-0.5" />
              <span>This ticket was <strong>auto-assigned</strong> by the Service Desk Agent. You are overriding that assignment.</span>
            </div>
          )}

          {/* Team selector — only shown for unrouted tickets (admin only) */}
          {isUnrouted && isAdmin && (
            <div>
              <label className="label">Team *</label>
              <select value={assignTeamId} onChange={e => { setAssignTeamId(e.target.value); setAssignTo('') }} className="input">
                <option value="">— Select team —</option>
                {teams.map(team => <option key={team.id} value={team.id}>{team.name} ({team.specialization})</option>)}
              </select>
            </div>
          )}

          {/* Technician selector with workload indicator */}
          <div>
            <label className="label">
              {isLead ? 'Assign to (your team members) *' : 'Assign to *'}
            </label>
            <select value={assignTo} onChange={e => setAssignTo(e.target.value)} className="input"
              disabled={isUnrouted && !assignTeamId}>
              <option value="">— Select technician —</option>
              {assignCandidates.map(p => {
                const load = workloadMap.get(p.id) ?? 0
                const isLead_ = p.is_team_lead ? ' · Lead' : ''
                return (
                  <option key={p.id} value={p.id}>
                    {p.first_name} {p.last_name}{isLead_} — {load} active ticket{load !== 1 ? 's' : ''}
                  </option>
                )
              })}
            </select>
            {isUnrouted && !assignTeamId && (
              <p className="text-xs text-amber-600 mt-1">Select a team first.</p>
            )}
            {assignCandidates.length === 0 && (assignTeamId || t.team_id) && (
              <p className="text-xs text-amber-600 mt-1">No active technicians found in this team.</p>
            )}

            {/* Workload summary cards */}
            {assignCandidates.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {assignCandidates.map(p => {
                  const load = workloadMap.get(p.id) ?? 0
                  const minLoad = Math.min(...assignCandidates.map(c => workloadMap.get(c.id) ?? 0))
                  const isLowest = load === minLoad
                  return (
                    <button key={p.id} type="button"
                      onClick={() => setAssignTo(p.id)}
                      className={`text-left rounded-lg p-2.5 border text-xs transition-colors cursor-pointer ${assignTo === p.id ? 'border-lra-navy bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                      <div className="flex items-center gap-1.5 mb-1">
                        <div className="w-6 h-6 rounded-full bg-lra-navy text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                          {p.first_name[0]}{p.last_name[0]}
                        </div>
                        <span className="font-medium text-gray-800 truncate">{p.first_name} {p.last_name[0]}.</span>
                        {p.is_team_lead && <span className="badge bg-purple-100 text-purple-700 text-[9px] shrink-0">Lead</span>}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className={`font-semibold ${isLowest ? 'text-green-600' : 'text-gray-600'}`}>
                          {load} active
                        </span>
                        {isLowest && <span className="text-[9px] badge bg-green-100 text-green-700">Least workload</span>}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <label className="label">Priority</label>
            <select value={assignPriority} onChange={e => setAssignPriority(e.target.value as TicketPriority)} className="input">
              {(['Low', 'Medium', 'High', 'Critical'] as TicketPriority[]).map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setAssignModal(false)} className="btn-secondary flex-1">Cancel</button>
            <button onClick={handleAssign} disabled={!assignTo || (isUnrouted && !assignTeamId)} className="btn-primary flex-1">
              {t.assigned_to ? 'Reassign' : 'Assign'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Hand-off modal */}
      <Modal open={handoffModal} onClose={() => { setHandoffModal(false); setHandoffNotes('') }}
        title="Complete & Hand Off to Next Team" size="sm">
        {(() => {
          const nextStep = pipeline[pipelineStep + 1]
          const nextTeam = nextStep ? teams.find(tm => tm.id === nextStep.team_id) : null
          return (
            <div className="space-y-4">
              <div className="flex gap-3 bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-sm text-indigo-800">
                <ArrowRight size={16} className="shrink-0 mt-0.5 text-indigo-500" />
                <div>
                  <p className="font-semibold mb-1">Handing off to: {nextTeam?.name ?? 'Next Team'}</p>
                  {nextStep && (
                    <p className="text-xs opacity-80">
                      Step {nextStep.order} · {nextStep.allocation_pct}% of work allocation
                    </p>
                  )}
                </div>
              </div>
              <div>
                <label className="label">Handoff Notes *</label>
                <textarea
                  value={handoffNotes} onChange={e => setHandoffNotes(e.target.value)}
                  className="input resize-none" rows={4}
                  placeholder="Describe what was completed and what the next team needs to do…"
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setHandoffModal(false); setHandoffNotes('') }} className="btn-secondary flex-1">Cancel</button>
                <button
                  onClick={handleHandOff}
                  disabled={!handoffNotes.trim()}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold text-sm px-4 py-2 rounded-xl transition-colors">
                  Complete & Hand Off
                </button>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Pipeline step assign modal */}
      <Modal open={pipeAssignModal} onClose={() => { setPipeAssignModal(false); setPipeAssignTo('') }}
        title="Assign Pipeline Step" size="sm">
        {(() => {
          const step = pipeline[pipeAssignStep]
          const stepTeam = step ? teams.find(tm => tm.id === step.team_id) : null
          return (
            <div className="space-y-4">
              {step && (
                <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3">
                  <span className="font-medium">{stepTeam?.name}</span> — Step {step.order} · {step.allocation_pct}% allocation
                </div>
              )}
              <div>
                <label className="label">Assign to *</label>
                {pipeStepCandidates.length === 0 ? (
                  <p className="text-xs text-amber-600">No active technicians found in this team.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    {pipeStepCandidates.map(p => {
                      const load = workloadMap.get(p.id) ?? 0
                      const minLoad = Math.min(...pipeStepCandidates.map(c => workloadMap.get(c.id) ?? 0))
                      const isLowest = load === minLoad
                      return (
                        <button key={p.id} type="button"
                          onClick={() => setPipeAssignTo(p.id)}
                          className={`text-left rounded-lg p-2.5 border text-xs transition-colors cursor-pointer ${pipeAssignTo === p.id ? 'border-lra-navy bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}>
                          <div className="flex items-center gap-1.5 mb-1">
                            <div className="w-6 h-6 rounded-full bg-lra-navy text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                              {p.first_name[0]}{p.last_name[0]}
                            </div>
                            <span className="font-medium text-gray-800 truncate">{p.first_name} {p.last_name[0]}.</span>
                            {p.is_team_lead && <span className="badge bg-purple-100 text-purple-700 text-[9px] shrink-0">Lead</span>}
                          </div>
                          <div className="flex items-center justify-between">
                            <span className={`font-semibold ${isLowest ? 'text-green-600' : 'text-gray-600'}`}>
                              {load} active
                            </span>
                            {isLowest && <span className="text-[9px] badge bg-green-100 text-green-700">Least workload</span>}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setPipeAssignModal(false); setPipeAssignTo('') }} className="btn-secondary flex-1">Cancel</button>
                <button
                  onClick={handlePipelineAssign}
                  disabled={!pipeAssignTo}
                  className="btn-primary flex-1 disabled:opacity-50">
                  Assign
                </button>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Image preview */}
      {previewImg && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setPreviewImg(null)}>
          <img src={previewImg} alt="Preview" className="max-w-full max-h-full rounded-xl object-contain" />
        </div>
      )}
    </div>
  )
}
