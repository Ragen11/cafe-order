import { AppError } from '../errors.js'

// Semua tanggal laporan dihitung dalam WIB (UTC+7). Indonesia tidak memakai jam musim panas,
// jadi satu hari selalu tepat 24 jam.
const DAY_MS = 86_400_000

export const MAX_REPORT_DAYS = 366

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })

// Tanggal dalam bentuk YYYY-MM-DD
export const jakartaDate = (date: Date) => dayFormat.format(date)

// Awal hari (pukul 00.00 WIB) dari tanggal berbentuk YYYY-MM-DD
export function startOfJakartaDay(date: string) {
  const start = new Date(`${date}T00:00:00+07:00`)
  // Pemeriksaan bolak-balik menangkap tanggal yang tidak ada, misalnya 31 Februari
  if (Number.isNaN(start.getTime()) || jakartaDate(start) !== date) {
    throw new AppError(400, 'INVALID_DATE', 'Tanggal tidak valid')
  }
  return start
}

// Daftar tanggal berurutan mulai dari `from`, sebanyak `days` hari
export function listDates(from: string, days: number) {
  const start = startOfJakartaDay(from).getTime()
  return Array.from({ length: days }, (_, index) => jakartaDate(new Date(start + index * DAY_MS)))
}

export type ReportRange = {
  from: string
  to: string
  start: Date // awal hari "from"
  end: Date // akhir hari "to" (eksklusif)
  days: number
}

export function reportRange(fromParam?: string, toParam?: string): ReportRange {
  const today = jakartaDate(new Date())
  const from = fromParam ?? today
  const to = toParam ?? today

  const start = startOfJakartaDay(from)
  const end = new Date(startOfJakartaDay(to).getTime() + DAY_MS)
  if (start >= end) {
    throw new AppError(400, 'INVALID_DATE_RANGE', 'Tanggal awal tidak boleh setelah tanggal akhir')
  }

  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS)
  if (days > MAX_REPORT_DAYS) {
    throw new AppError(400, 'RANGE_TOO_LARGE', `Rentang laporan maksimal ${MAX_REPORT_DAYS} hari`)
  }

  return { from, to, start, end, days }
}

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23', // tengah malam tertulis 00, bukan 24
})

// Tanggal dan jam (WIB) sebagai teks, untuk kolom di file ekspor
export function jakartaDateTime(date: Date) {
  const parts = Object.fromEntries(
    dateTimeFormat.formatToParts(date).map((part) => [part.type, part.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  }
}