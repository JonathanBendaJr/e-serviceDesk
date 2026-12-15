import { createContext, useContext, useState, useEffect, type ReactNode } from 'react'

export type ThemeId = 'default' | 'christmas' | 'newyear' | 'independence' | 'easter' | 'ramadan'

export interface CustomColors {
  primaryRGB: string       // --t-primary  (sidebar / nav)
  primaryLightRGB: string  // --t-primary-l
  accentRGB: string        // --t-accent
  bgRGB: string            // --t-bg
}

export interface AppTheme {
  id: ThemeId
  name: string
  description: string
  emoji: string
  primaryRGB: string
  primaryLightRGB: string
  accentRGB: string
  bgRGB: string
  decoration?: 'snowflakes' | 'sparkles' | 'stars' | 'petals' | 'crescents'
}

export const THEMES: AppTheme[] = [
  {
    id: 'default',
    name: 'Default',
    description: 'Standard navy and gold — the official brand colors',
    emoji: '🏛️',
    primaryRGB: '26 35 126',
    primaryLightRGB: '57 73 171',
    accentRGB: '255 214 0',
    bgRGB: '240 244 255',
  },
  {
    id: 'christmas',
    name: 'Christmas',
    description: 'Festive crimson & holly green with falling snowflakes',
    emoji: '🎄',
    primaryRGB: '183 28 28',
    primaryLightRGB: '211 47 47',
    accentRGB: '67 160 71',
    bgRGB: '255 249 249',
    decoration: 'snowflakes',
  },
  {
    id: 'newyear',
    name: "New Year's",
    description: 'Midnight blue & champagne gold with sparkling stars',
    emoji: '🎆',
    primaryRGB: '26 26 62',
    primaryLightRGB: '45 45 95',
    accentRGB: '201 168 76',
    bgRGB: '245 240 255',
    decoration: 'sparkles',
  },
  {
    id: 'independence',
    name: 'Independence Day',
    description: 'Liberian flag red, white & blue — July 26',
    emoji: '🇱🇷',
    primaryRGB: '206 17 38',
    primaryLightRGB: '229 57 73',
    accentRGB: '0 40 104',
    bgRGB: '255 250 250',
    decoration: 'stars',
  },
  {
    id: 'easter',
    name: 'Easter',
    description: 'Deep violet & rose pastels with floating petals',
    emoji: '🐣',
    primaryRGB: '106 27 154',
    primaryLightRGB: '142 36 170',
    accentRGB: '233 30 99',
    bgRGB: '253 244 255',
    decoration: 'petals',
  },
  {
    id: 'ramadan',
    name: 'Ramadan',
    description: 'Teal & crescent gold — a serene night palette',
    emoji: '🌙',
    primaryRGB: '0 77 64',
    primaryLightRGB: '0 105 92',
    accentRGB: '255 193 7',
    bgRGB: '240 253 250',
    decoration: 'crescents',
  },
]

interface ThemeContextType {
  theme: AppTheme
  setTheme: (id: ThemeId) => void
  customColors: CustomColors | null
  /** Pass null to clear and fall back to preset theme colors */
  setCustomColors: (c: CustomColors | null) => void
  darkMode: boolean
  toggleDark: () => void
}

const ThemeContext = createContext<ThemeContextType | null>(null)

const THEME_KEY = 'lra_theme'
const CUSTOM_COLORS_KEY = 'lra_custom_colors'
const DARK_KEY = 'lra_dark'

function applyColors(theme: AppTheme, custom: CustomColors | null) {
  const root = document.documentElement
  root.style.setProperty('--t-primary',   custom?.primaryRGB      ?? theme.primaryRGB)
  root.style.setProperty('--t-primary-l', custom?.primaryLightRGB ?? theme.primaryLightRGB)
  root.style.setProperty('--t-accent',    custom?.accentRGB       ?? theme.accentRGB)
  root.style.setProperty('--t-bg',        custom?.bgRGB           ?? theme.bgRGB)
  root.setAttribute('data-theme', theme.id)
}

function applyDark(dark: boolean) {
  if (dark) document.documentElement.classList.add('dark')
  else document.documentElement.classList.remove('dark')
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const saved = localStorage.getItem(THEME_KEY) as ThemeId | null
    return THEMES.find(t => t.id === saved) ?? THEMES[0]
  })

  const [customColors, setCustomColorsState] = useState<CustomColors | null>(() => {
    try { return JSON.parse(localStorage.getItem(CUSTOM_COLORS_KEY) ?? 'null') } catch { return null }
  })

  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem(DARK_KEY)
    return saved !== null ? saved === 'true' : false
  })

  useEffect(() => { applyColors(theme, customColors) }, [theme, customColors])
  useEffect(() => { applyDark(darkMode) }, [darkMode])

  function setTheme(id: ThemeId) {
    const t = THEMES.find(x => x.id === id) ?? THEMES[0]
    localStorage.setItem(THEME_KEY, id)
    localStorage.removeItem(CUSTOM_COLORS_KEY)
    setCustomColorsState(null)
    setThemeState(t)
    applyColors(t, null)
  }

  function setCustomColors(c: CustomColors | null) {
    if (c) {
      localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(c))
    } else {
      localStorage.removeItem(CUSTOM_COLORS_KEY)
    }
    setCustomColorsState(c)
    applyColors(theme, c)
  }

  function toggleDark() {
    const next = !darkMode
    localStorage.setItem(DARK_KEY, String(next))
    setDarkMode(next)
    applyDark(next)
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme, customColors, setCustomColors, darkMode, toggleDark }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be inside ThemeProvider')
  return ctx
}
