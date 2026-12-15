import { createContext, useContext, useState, useCallback, type ReactNode, useEffect } from 'react'
import type { Profile } from '../types'
import { profiles } from '../data/mock'
import { hasPendingReset, clearPasswordReset } from '../data/resetStore'

interface AuthContextType {
  user: Profile | null
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>
  logout: () => void
  updateProfile: (data: Partial<Profile>) => void
  changePassword: (newPassword: string) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(() => {
    const saved = sessionStorage.getItem('lra_user')
    return saved ? JSON.parse(saved) : null
  })

  useEffect(() => {
    if (user) sessionStorage.setItem('lra_user', JSON.stringify(user))
    else sessionStorage.removeItem('lra_user')
  }, [user])

  const login = useCallback(async (email: string, password: string) => {
    const profile = profiles.find(p => p.email.toLowerCase() === email.toLowerCase())
    if (!profile) return { success: false, error: 'Invalid email or password.' }
    if (!profile.is_active) return { success: false, error: 'Your account is inactive. Contact an administrator.' }
    if (!password || password.length < 1) return { success: false, error: 'Password is required.' }

    // If admin reset this user's password, force change on next login
    const mustChange = profile.must_change_password || hasPendingReset(profile.id)
    setUser({ ...profile, must_change_password: mustChange })
    return { success: true }
  }, [])

  const logout = useCallback(() => setUser(null), [])

  const updateProfile = useCallback((data: Partial<Profile>) => {
    setUser(prev => prev ? { ...prev, ...data } : prev)
  }, [])

  /** Called from ForceChangePassword after user sets a new password. */
  const changePassword = useCallback((_newPassword: string) => {
    setUser(prev => {
      if (!prev) return prev
      clearPasswordReset(prev.id)
      // In production: hash + persist to DB. Here we just clear the flag.
      return { ...prev, must_change_password: false }
    })
  }, [])

  return (
    <AuthContext.Provider value={{ user, login, logout, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be inside AuthProvider')
  return ctx
}
