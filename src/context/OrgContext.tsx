import { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react'
import type { Department, Division, Unit } from '../types'
import { departments as initDepts, divisions as initDivs, units as initUnits } from '../data/mock'

export interface OrgProfile {
  name: string
  acronym: string
  division: string
  address: string
  city: string
  country: string
  phone: string
  email: string
  website: string
  timezone: string
  logoUrl: string
}

const DEFAULT_ORG: OrgProfile = {
  name: 'LIST',
  acronym: 'LIST',
  division: 'Management Information Systems Division',
  address: 'Broad Street, Monrovia, Liberia',
  city: 'Monrovia',
  country: 'Liberia',
  phone: '+231 77 000 0000',
  email: 'info@list-lib.com',
  website: 'https://www.list-lib.com',
  timezone: 'Africa/Monrovia',
  logoUrl: '',
}

const ORG_META_KEY = 'lra_org_meta'  // serialised text fields
const ORG_LOGO_KEY = 'lra_org_logo'  // logo data-URL (stored separately — can be large)

// ── BroadcastChannel ─────────────────────────────────────────────────────────
// Sends the full profile directly between tabs of the same origin.
// Unlike localStorage, BroadcastChannel is not size-limited, so a large
// base64 logo travels fine.  Falls back gracefully in very old browsers.
let orgBroadcast: BroadcastChannel | null = null
try { orgBroadcast = new BroadcastChannel('lra_org_sync') } catch { /* unsupported */ }

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Remove all existing <link rel="icon"> elements and create a fresh one.
 *  Browsers cache the favicon by element identity — mutating href alone is
 *  frequently ignored; remove-and-recreate forces an immediate reload. */
function applyFavicon(logoUrl: string) {
  document.querySelectorAll('link[rel~="icon"]').forEach(el => el.remove())
  const link = document.createElement('link')
  link.rel = 'icon'
  if (logoUrl) {
    link.href = logoUrl
    link.type = logoUrl.startsWith('data:image/png')    ? 'image/png'
              : logoUrl.startsWith('data:image/jpeg')
              || logoUrl.startsWith('data:image/jpg')   ? 'image/jpeg'
              : logoUrl.startsWith('data:image/gif')    ? 'image/gif'
              : logoUrl.startsWith('data:image/webp')   ? 'image/webp'
              : logoUrl.startsWith('data:image/svg')    ? 'image/svg+xml'
              : 'image/png'
  } else {
    link.href = '/favicon.svg'
    link.type = 'image/svg+xml'
  }
  document.head.appendChild(link)
}

function applyTitle(name: string) {
  document.title = name
    ? `${name} e-Ticketing | MISD Support`
    : 'e-Ticketing | MISD Support'
}

function loadProfile(): OrgProfile {
  try {
    const meta = localStorage.getItem(ORG_META_KEY)
    const logo = localStorage.getItem(ORG_LOGO_KEY) ?? ''
    const base = meta ? JSON.parse(meta) : {}
    return { ...DEFAULT_ORG, ...base, logoUrl: logo }
  } catch {
    return DEFAULT_ORG
  }
}

function saveProfile(profile: OrgProfile) {
  const { logoUrl, ...meta } = profile
  try { localStorage.setItem(ORG_META_KEY, JSON.stringify(meta)) } catch {}
  // Logo is stored separately; silently skip if the data-URL is too large
  try {
    if (logoUrl) localStorage.setItem(ORG_LOGO_KEY, logoUrl)
    else         localStorage.removeItem(ORG_LOGO_KEY)
  } catch {
    localStorage.removeItem(ORG_LOGO_KEY)
  }
}

// ── Context ───────────────────────────────────────────────────────────────────

interface OrgContextType {
  orgProfile: OrgProfile
  updateOrgProfile: (patch: Partial<OrgProfile>) => void
  departments: Department[]
  divisions: Division[]
  units: Unit[]
  addDepartment:    (d: Department) => void
  updateDepartment: (d: Department) => void
  deleteDepartment: (id: string) => void
  addDivision:    (d: Division) => void
  updateDivision: (d: Division) => void
  deleteDivision: (id: string) => void
  addUnit:    (u: Unit) => void
  updateUnit: (u: Unit) => void
  deleteUnit: (id: string) => void
}

const OrgContext = createContext<OrgContextType | null>(null)

export function OrgProvider({ children }: { children: ReactNode }) {
  const [orgProfile, setOrgProfile] = useState<OrgProfile>(loadProfile)
  const profileRef = useRef(orgProfile)
  profileRef.current = orgProfile          // always current, no stale-closure risk

  const [departments, setDepts] = useState<Department[]>(initDepts)
  const [divisions,   setDivs]  = useState<Division[]>(initDivs)
  const [units,       setUnits] = useState<Unit[]>(initUnits)

  // Apply saved favicon + title on initial mount (restores across page refreshes)
  useEffect(() => {
    applyFavicon(orgProfile.logoUrl)
    applyTitle(orgProfile.name)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── BroadcastChannel listener (primary cross-tab sync) ───────────────────
  // Receives the full profile including the logo data-URL from the Settings tab.
  // This works even when the logo is too large to fit in localStorage.
  useEffect(() => {
    if (!orgBroadcast) return
    function onMessage(e: MessageEvent<{ profile: OrgProfile }>) {
      const p = e.data?.profile
      if (!p) return
      setOrgProfile(p)
      applyFavicon(p.logoUrl)
      applyTitle(p.name)
    }
    orgBroadcast.addEventListener('message', onMessage)
    return () => orgBroadcast!.removeEventListener('message', onMessage)
  }, [])

  // ── storage event listener (fallback + page-refresh sync) ────────────────
  // Fires when another tab writes to localStorage.  Used as a fallback when
  // BroadcastChannel is unavailable and to sync text-only profile changes.
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== ORG_META_KEY && e.key !== ORG_LOGO_KEY) return
      const updated = loadProfile()
      setOrgProfile(updated)
      applyFavicon(updated.logoUrl)
      applyTitle(updated.name)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // ── updateOrgProfile ──────────────────────────────────────────────────────
  // Builds next profile from the ref (always current), applies it to React
  // state, persists to localStorage, broadcasts to all other tabs via
  // BroadcastChannel (bypassing localStorage size limits), and immediately
  // updates the favicon + document title in this tab.
  function updateOrgProfile(patch: Partial<OrgProfile>) {
    const next = { ...profileRef.current, ...patch }
    setOrgProfile(next)
    saveProfile(next)
    orgBroadcast?.postMessage({ profile: next })   // push full profile to other tabs
    if ('logoUrl' in patch) applyFavicon(patch.logoUrl ?? '')
    if ('name'    in patch) applyTitle(patch.name ?? '')
  }

  return (
    <OrgContext.Provider value={{
      orgProfile,
      updateOrgProfile,
      departments, divisions, units,
      addDepartment:    d  => setDepts(p => [...p, d]),
      updateDepartment: d  => setDepts(p => p.map(x => x.id === d.id ? d : x)),
      deleteDepartment: id => setDepts(p => p.filter(x => x.id !== id)),
      addDivision:    d  => setDivs(p => [...p, d]),
      updateDivision: d  => setDivs(p => p.map(x => x.id === d.id ? d : x)),
      deleteDivision: id => setDivs(p => p.filter(x => x.id !== id)),
      addUnit:    u  => setUnits(p => [...p, u]),
      updateUnit: u  => setUnits(p => p.map(x => x.id === u.id ? u : x)),
      deleteUnit: id => setUnits(p => p.filter(x => x.id !== id)),
    }}>
      {children}
    </OrgContext.Provider>
  )
}

export function useOrg() {
  const ctx = useContext(OrgContext)
  if (!ctx) throw new Error('useOrg must be inside OrgProvider')
  return ctx
}
