// Tanpa huruf yang mudah tertukar: 0 O 1 l I
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const encoder = new TextEncoder()

export function generatePassword(length = 10) {
  const out: string[] = []
  // Nilai di atas batas dibuang supaya semua huruf punya peluang yang sama
  const limit = 256 - (256 % ALPHABET.length)

  while (out.length < length) {
    const bytes = new Uint8Array(length)
    crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte < limit && out.length < length) out.push(ALPHABET.charAt(byte % ALPHABET.length))
    }
  }
  return out.join('')
}

// Sama dengan aturan di backend: minimal 8 karakter, maksimal 72 byte
export function passwordProblem(value: string) {
  if (value.length < 8) return 'Minimal 8 karakter'
  if (encoder.encode(value).length > 72) return 'Maksimal 72 byte'
  return undefined
}