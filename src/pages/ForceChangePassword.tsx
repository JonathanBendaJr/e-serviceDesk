import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Lock, Eye, EyeOff, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useOrg } from '../context/OrgContext'
import { useToast } from '../components/ui/Toast'

interface Rule { label: string; test: (pw: string) => boolean }
const RULES: Rule[] = [
  { label: 'At least 8 characters',              test: pw => pw.length >= 8 },
  { label: 'At least one uppercase letter (A–Z)', test: pw => /[A-Z]/.test(pw) },
  { label: 'At least one lowercase letter (a–z)', test: pw => /[a-z]/.test(pw) },
  { label: 'At least one number (0–9)',           test: pw => /\d/.test(pw) },
  { label: 'At least one special character (@#!%*?&)', test: pw => /[@#!%*?&]/.test(pw) },
]

export function ForceChangePassword() {
  const { user, changePassword, logout } = useAuth()
  const { orgProfile } = useOrg()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // If not logged in → go to login
  if (!user) return <Navigate to="/login" replace />
  // If no forced change needed → go to dashboard
  if (!user.must_change_password) return <Navigate to="/" replace />

  const allPassed = RULES.every(r => r.test(newPw))
  const matches = newPw === confirmPw && confirmPw.length > 0
  const canSubmit = allPassed && matches && !submitting

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setSubmitting(true)
    // Simulate a brief save delay
    setTimeout(() => {
      changePassword(newPw)
      toast('success', 'Password changed successfully. Welcome!')
      navigate('/', { replace: true })
    }, 600)
  }

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-lra-navy via-blue-900 to-blue-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="bg-lra-navy px-8 py-6 text-center">
            <div className="w-14 h-14 rounded-full bg-lra-accent flex items-center justify-center mx-auto mb-3">
              <Lock size={26} className="text-lra-navy" />
            </div>
            <h1 className="text-white font-bold text-lg">Password Change Required</h1>
            <p className="text-blue-200 text-sm mt-1">
              Your account requires a new password before you can continue.
            </p>
          </div>

          {/* Body */}
          <div className="px-8 py-6 space-y-5">
            {/* Info banner */}
            <div className="flex gap-3 bg-amber-50 border border-amber-200 rounded-xl p-3">
              <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800">
                Your password was reset by an administrator. Please set a new password to access the system.
                A temporary password was sent to <span className="font-semibold">{user.email}</span>.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* New password */}
              <div>
                <label className="label">New Password *</label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPw}
                    onChange={e => setNewPw(e.target.value)}
                    className="input pr-10"
                    placeholder="Enter your new password"
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Confirm password */}
              <div>
                <label className="label">Confirm New Password *</label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPw}
                    onChange={e => setConfirmPw(e.target.value)}
                    className="input pr-10"
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                  />
                  <button type="button" onClick={() => setShowConfirm(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {confirmPw && !matches && (
                  <p className="text-xs text-red-500 mt-1 flex items-center gap-1"><XCircle size={12} /> Passwords do not match</p>
                )}
                {confirmPw && matches && (
                  <p className="text-xs text-green-600 mt-1 flex items-center gap-1"><CheckCircle2 size={12} /> Passwords match</p>
                )}
              </div>

              {/* Password rules */}
              {newPw && (
                <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Password requirements</p>
                  {RULES.map(r => {
                    const passed = r.test(newPw)
                    return (
                      <div key={r.label} className={`flex items-center gap-2 text-xs ${passed ? 'text-green-600' : 'text-gray-400'}`}>
                        {passed
                          ? <CheckCircle2 size={13} className="shrink-0" />
                          : <XCircle size={13} className="shrink-0 text-gray-300" />}
                        {r.label}
                      </div>
                    )
                  })}
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="btn-primary w-full py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? 'Saving…' : 'Set New Password & Continue'}
              </button>
            </form>

            <div className="text-center pt-1 border-t border-gray-100">
              <button onClick={handleLogout} className="text-xs text-gray-400 hover:text-gray-600 transition-colors">
                Sign out instead
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-blue-200 text-xs mt-4">{orgProfile.acronym} e-Ticketing · MISD Support Portal</p>
      </div>
    </div>
  )
}
