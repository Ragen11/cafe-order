const KEY = '4senz:last-order'
const MAX_AGE_MS = 8 * 60 * 60 * 1000 // 8 jam

export function saveLastOrder(publicToken: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ publicToken, savedAt: Date.now() }))
  } catch {
    // Penyimpanan diblokir browser, abaikan
  }
}

export function loadLastOrder(): string | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null

    const data = JSON.parse(raw)
    const valid =
      typeof data?.publicToken === 'string' &&
      /^[a-f0-9]{64}$/.test(data.publicToken) &&
      typeof data?.savedAt === 'number' &&
      Date.now() - data.savedAt <= MAX_AGE_MS

    if (!valid) {
      localStorage.removeItem(KEY)
      return null
    }
    return data.publicToken
  } catch {
    return null
  }
}

export function clearLastOrder() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Penyimpanan diblokir browser, abaikan
  }
}