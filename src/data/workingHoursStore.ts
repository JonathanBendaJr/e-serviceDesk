/** Module-level working-hours configuration store.
 *  WorkingHoursContext reads/writes here; utils.ts functions read it directly
 *  so they stay as plain functions (no React hook dependency).
 */

export interface WorkingConfig {
  /** Days of week that count as working days. 0=Sun, 1=Mon, …, 6=Sat */
  workDays: number[]
  /** Hour of day when work starts (inclusive), 0-23 */
  startHour: number
  /** Hour of day when work ends (exclusive), 0-23 */
  endHour: number
  /** Holiday dates as 'YYYY-MM-DD' strings */
  holidays: string[]
}

let config: WorkingConfig = {
  workDays: [1, 2, 3, 4, 5], // Mon–Fri
  startHour: 8,
  endHour: 17,
  holidays: [],
}

export function getWorkingConfig(): WorkingConfig { return config }
export function setWorkingConfig(c: WorkingConfig) { config = { ...c } }

/** Count working hours between two ISO timestamps (or from → now).
 *  Skips weekends, holidays, and hours outside the working window.
 *  Subtracts any hold time accumulated on the ticket.
 */
export function effectiveSLAHours(
  fromIso: string,
  toIso?: string,
  holdTotalMs = 0,
): number {
  const from = new Date(fromIso).getTime()
  const rawTo = toIso ? new Date(toIso).getTime() : Date.now()
  // Subtract hold time from the "to" endpoint so we don't count it
  const to = rawTo - holdTotalMs

  if (to <= from) return 0

  const cfg = config
  const msPerHour = 3_600_000
  let workingMs = 0
  let cursor = from

  while (cursor < to) {
    const d = new Date(cursor)
    const dayOfWeek = d.getDay()
    const hour = d.getHours()
    const dateStr = d.toISOString().slice(0, 10)

    const isWorkDay = cfg.workDays.includes(dayOfWeek)
    const isHoliday = cfg.holidays.includes(dateStr)
    const isWorkHour = hour >= cfg.startHour && hour < cfg.endHour

    if (isWorkDay && !isHoliday && isWorkHour) {
      const sliceEnd = Math.min(cursor + msPerHour, to)
      workingMs += sliceEnd - cursor
    }

    cursor += msPerHour
  }

  return workingMs / msPerHour
}
