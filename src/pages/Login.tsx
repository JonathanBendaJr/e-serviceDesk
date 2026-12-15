import { useState, type FormEvent } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useOrg } from '../context/OrgContext'
import { Eye, EyeOff, AlertCircle, Mail, CheckCircle2, Copy, X } from 'lucide-react'
import { profiles } from '../data/mock'
import { setPasswordReset, generateTempPassword } from '../data/resetStore'

// ── Forgot Password Modal ────────────────────────────────────────────────────
function ForgotPasswordModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'email' | 'sent'>('email')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [tempPassword, setTempPassword] = useState('')
  const [copied, setCopied] = useState(false)

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    // Simulate a small async delay (network call in production)
    setTimeout(() => {
      const profile = profiles.find(p => p.email.toLowerCase() === email.trim().toLowerCase())
      if (!profile) {
        setError('No account found with that email address.')
        setLoading(false)
        return
      }
      if (!profile.is_active) {
        setError('This account is inactive. Contact an administrator.')
        setLoading(false)
        return
      }

      const tempPw = generateTempPassword()
      setPasswordReset(profile.id, profile.email, tempPw)
      setTempPassword(tempPw)
      setLoading(false)
      setStep('sent')
    }, 800)
  }

  function copyPassword() {
    navigator.clipboard.writeText(tempPassword).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    // Backdrop
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm relative">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X size={18} />
        </button>

        {step === 'email' ? (
          <div className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-lra-navy/10 flex items-center justify-center">
                <Mail size={18} className="text-lra-navy" />
              </div>
              <div>
                <h2 className="font-semibold text-gray-800">Forgot Password</h2>
                <p className="text-xs text-gray-500">Enter your account email address</p>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2.5 text-sm mb-4">
                <AlertCircle size={15} /> {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Email address</label>
                <input
                  type="email" required value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="input" placeholder="you@list-lib.com"
                  autoFocus
                />
              </div>
              <p className="text-xs text-gray-400 leading-relaxed">
                If an account with this email exists, a temporary password will be generated and sent to that address. You will be required to set a new password on your first login.
              </p>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
                {loading ? 'Checking…' : 'Send Temporary Password'}
              </button>
            </form>
          </div>
        ) : (
          <div className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-green-100 flex items-center justify-center">
                <CheckCircle2 size={18} className="text-green-600" />
              </div>
              <div>
                <h2 className="font-semibold text-gray-800">Password Sent</h2>
                <p className="text-xs text-gray-500">Check your email inbox</p>
              </div>
            </div>

            <p className="text-sm text-gray-600 mb-4">
              A temporary password has been sent to <span className="font-semibold text-gray-800">{email}</span>.
            </p>

            <div className="mb-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Temporary Password</p>
              <div className="flex items-center gap-2 bg-gray-900 rounded-xl px-4 py-3">
                <code className="text-green-400 font-mono text-sm flex-1 tracking-widest select-all">{tempPassword}</code>
                <button
                  onClick={copyPassword}
                  className="shrink-0 text-gray-400 hover:text-white transition-colors p-1"
                  title="Copy password"
                >
                  {copied ? <CheckCircle2 size={15} className="text-green-400" /> : <Copy size={15} />}
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-2">
                This password is shown here for demo purposes. In production it would only be delivered by email.
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 mb-4">
              You will be required to change this password immediately after signing in.
            </div>

            <button onClick={onClose} className="btn-primary w-full justify-center py-2.5">
              Back to Sign in
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Login Page ────────────────────────────────────────────────────────────────
export function Login() {
  const { user, login } = useAuth()
  const { orgProfile } = useOrg()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showForgot, setShowForgot] = useState(false)

  if (user) return <Navigate to="/" replace />

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const result = await login(email, password)
    setLoading(false)
    if (result.success) navigate('/')
    else setError(result.error ?? 'Sign-in failed')
  }

  return (
    <>
      {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}

      <div className="min-h-screen bg-gradient-to-br from-lra-navy via-navy-700 to-navy-900 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          {/* Logo */}
          <div className="text-center mb-8">
            {orgProfile.logoUrl
              ? <img src={orgProfile.logoUrl} alt="logo" className="w-16 h-16 rounded-2xl object-contain bg-white p-1 mb-4 mx-auto" />
              : <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-lra-accent text-lra-navy font-black text-2xl mb-4">{orgProfile.acronym}</div>
            }
            <h1 className="text-white text-2xl font-bold">e-Ticketing System</h1>
            <p className="text-blue-200 text-sm mt-1">Management Information System Division</p>
          </div>

          {/* Card */}
          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <h2 className="text-lg font-semibold text-gray-800 mb-6">Sign in to your account</h2>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2.5 text-sm mb-4">
                <AlertCircle size={16} /> {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Email address</label>
                <input
                  type="email" required value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="input" placeholder="you@list-lib.com"
                  autoComplete="username"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="label mb-0">Password</label>
                  <button
                    type="button"
                    onClick={() => setShowForgot(true)}
                    className="text-xs text-lra-navy hover:underline font-medium"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'} required value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="input pr-10" placeholder="••••••••"
                    autoComplete="current-password"
                  />
                  <button type="button" onClick={() => setShowPass(s => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <p className="text-xs text-gray-400 text-center mt-6 leading-relaxed">
              Need help? Contact MISD at extension 200.
            </p>
          </div>

          {/* Demo hint */}
          <div className="mt-4 bg-white/10 rounded-xl p-4 text-xs text-blue-100">
            <p className="font-semibold mb-2 text-white">Demo accounts:</p>
            <div className="space-y-1">
              <p><span className="text-lra-accent">Admin:</span> admin@list-lib.com</p>
              <p><span className="text-lra-accent">Team Lead:</span> j.kollie@list-lib.com</p>
              <p><span className="text-lra-accent">Technician:</span> m.johnson@list-lib.com</p>
              <p><span className="text-lra-accent">User:</span> s.weah@list-lib.com</p>
            </div>
            <p className="mt-2 text-blue-200">Password: any text</p>
          </div>
        </div>
      </div>
    </>
  )
}
