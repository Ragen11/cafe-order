import type { AdminTable } from './types'

// Sama dengan aturan di backend
const TABLE_NUMBER = /^[A-Z0-9][A-Z0-9 _-]{0,9}$/

export const MAX_TABLES_AT_ONCE = 50

export const normalizeTableNumber = (value: string) => value.trim().toUpperCase()

export function tableNumberError(value: string) {
  const number = normalizeTableNumber(value)
  if (!number) return 'Nomor meja wajib diisi'
  if (!TABLE_NUMBER.test(number)) {
    return 'Maksimal 10 karakter: huruf, angka, spasi, strip, atau garis bawah'
  }
  return undefined
}

// Daftar nomor yang akan dibuat, atau alasan kenapa belum bisa
export function planTables(input: {
  mode: 'single' | 'range'
  single: string
  prefix: string
  from: string
  to: string
}): { names: string[]; error?: string } {
  if (input.mode === 'single') {
    const error = tableNumberError(input.single)
    return error ? { names: [], error } : { names: [normalizeTableNumber(input.single)] }
  }

  const from = Number(input.from)
  const to = Number(input.to)
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) {
    return { names: [], error: 'Isi nomor awal dan akhir dengan angka bulat mulai dari 1' }
  }
  if (to < from) {
    return { names: [], error: 'Nomor akhir tidak boleh lebih kecil dari nomor awal' }
  }
  if (to - from + 1 > MAX_TABLES_AT_ONCE) {
    return { names: [], error: `Maksimal ${MAX_TABLES_AT_ONCE} meja sekaligus` }
  }

  const prefix = normalizeTableNumber(input.prefix)
  const names: string[] = []
  for (let n = from; n <= to; n++) names.push(`${prefix}${String(n).padStart(2, '0')}`)

  const invalid = names.find((name) => tableNumberError(name))
  if (invalid) {
    return { names: [], error: `Nomor "${invalid}" terlalu panjang atau memuat karakter yang tidak diizinkan` }
  }
  return { names }
}

// Alamat QR yang masih menunjuk ke komputer pengembangan tidak boleh dicetak.
// Hasilnya alamat (host) yang bermasalah, atau null kalau tampak sudah resmi.
export function devHostOf(orderUrl: string): string | null {
  try {
    const { hostname, host } = new URL(orderUrl)
    const isLocal =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.endsWith('.local') ||
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
    return isLocal ? host : null
  } catch {
    return null
  }
}

// Potongan akhir alamat (memuat token) ikut menjadi tanda versi, jadi setelah QR dibuat ulang
// browser pasti mengambil gambar yang baru.
export const qrSrc = (table: AdminTable, download = false) =>
  `/api/admin/tables/${table.id}/qr?v=${encodeURIComponent(table.orderUrl.slice(-12))}${
    download ? '&download=1' : ''
  }`