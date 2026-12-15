import { createContext, useContext, useState, type ReactNode } from 'react'
import { type WorkingConfig, getWorkingConfig, setWorkingConfig } from '../data/workingHoursStore'

interface WorkingHoursContextType {
  config: WorkingConfig
  updateConfig: (c: WorkingConfig) => void
  addHoliday: (date: string, label?: string) => void
  removeHoliday: (date: string) => void
  holidayLabels: Record<string, string>
}

const Ctx = createContext<WorkingHoursContextType | null>(null)

export function WorkingHoursProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<WorkingConfig>(getWorkingConfig)
  const [holidayLabels, setHolidayLabels] = useState<Record<string, string>>({
    '2026-01-01': "New Year's Day",
    '2026-02-11': 'Armed Forces Day',
    '2026-03-15': 'J.J. Roberts Birthday',
    '2026-04-10': 'Fast & Prayer Day',
    '2026-05-14': 'National Unification Day',
    '2026-07-26': 'Independence Day',
    '2026-08-24': 'Flag Day',
    '2026-11-07': 'Election Day',
    '2026-11-29': 'Thanksgiving Day',
    '2026-12-25': 'Christmas Day',
  })

  function updateConfig(c: WorkingConfig) {
    setWorkingConfig(c)
    setConfig({ ...c })
  }

  function addHoliday(date: string, label = '') {
    setHolidayLabels(prev => ({ ...prev, [date]: label }))
    const next: WorkingConfig = { ...config, holidays: [...new Set([...config.holidays, date])] }
    updateConfig(next)
  }

  function removeHoliday(date: string) {
    setHolidayLabels(prev => { const n = { ...prev }; delete n[date]; return n })
    const next: WorkingConfig = { ...config, holidays: config.holidays.filter(d => d !== date) }
    updateConfig(next)
  }

  return (
    <Ctx.Provider value={{ config, updateConfig, addHoliday, removeHoliday, holidayLabels }}>
      {children}
    </Ctx.Provider>
  )
}

export function useWorkingHours() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useWorkingHours must be inside WorkingHoursProvider')
  return ctx
}
