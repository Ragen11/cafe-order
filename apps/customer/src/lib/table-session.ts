const KEY = '4senz:table'
const MAX_AGE_MS = 8 * 60 * 60 * 1000 // 8 jam

export type TableSession = { token: string; tableNumber: string }

export function saveTableSession(session: TableSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...session, savedAt: Date.now() }))
  } catch {
    // Penyimpanan diblokir browser (misalnya mode privat), abaikan
  }
}

export function loadTableSession(): TableSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null

    const data = JSON.parse(raw)
    const valid =
      typeof data?.token === 'string' &&
      typeof data?.tableNumber === 'string' &&
      typeof data?.savedAt === 'number' &&
      Date.now() - data.savedAt <= MAX_AGE_MS

    if (!valid) {
      localStorage.removeItem(KEY)
      return null
    }
    return { token: data.token, tableNumber: data.tableNumber }
  } catch {
    return null
  }
}

export function clearTableSession() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Penyimpanan diblokir browser, abaikan
  }
}