/**
 * In-memory mock store for pending password resets.
 * In production this lives in the database alongside a hashed temp password.
 * Key: user ID  Value: { tempPassword, email }
 */
const store = new Map<string, { tempPassword: string; email: string }>()

export function setPasswordReset(userId: string, email: string, tempPassword: string) {
  store.set(userId, { tempPassword, email })
}

export function clearPasswordReset(userId: string) {
  store.delete(userId)
}

export function getPasswordReset(userId: string) {
  return store.get(userId)
}

export function hasPendingReset(userId: string) {
  return store.has(userId)
}

/** Generates a 12-character random password with upper, lower, digit and special chars. */
export function generateTempPassword(): string {
  const upper   = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower   = 'abcdefghjkmnpqrstuvwxyz'
  const digits  = '23456789'
  const special = '@#!%*?&'
  const all     = upper + lower + digits + special
  const required = [
    upper[Math.floor(Math.random() * upper.length)],
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    digits[Math.floor(Math.random() * digits.length)],
    special[Math.floor(Math.random() * special.length)],
  ]
  const extra = Array.from({ length: 5 }, () => all[Math.floor(Math.random() * all.length)])
  return [...required, ...extra].sort(() => Math.random() - 0.5).join('')
}
