import type { CashierOrder, CashierOrderItem, PaymentStatus } from './types'

const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

// 22000 menjadi "Rp22.000"
export const formatRupiah = (amount: number) => rupiah.format(amount).replace(/\s/g, '')

const clock = new Intl.DateTimeFormat('id-ID', { timeStyle: 'short', timeZone: 'Asia/Jakarta' })
const clockWithSeconds = new Intl.DateTimeFormat('id-ID', {
  timeStyle: 'medium',
  timeZone: 'Asia/Jakarta',
})
const dayAndTime = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
})

export const formatClock = (value: string | number) => clock.format(new Date(value))
export const formatClockSeconds = (value: string | number) =>
  clockWithSeconds.format(new Date(value))
export const formatDayTime = (value: string | number) => dayAndTime.format(new Date(value))

// Tanggal dalam zona waktu WIB, bentuk YYYY-MM-DD (Indonesia tidak memakai jam musim panas)
const jakartaDateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })
export const jakartaDate = (date: Date) => jakartaDateFormat.format(date)

export function shiftDate(isoDate: string, days: number) {
  const base = new Date(`${isoDate}T00:00:00+07:00`)
  return jakartaDate(new Date(base.getTime() + days * 86_400_000))
}

export function formatElapsed(minutes: number) {
  if (minutes < 60) return `${minutes} menit`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} jam` : `${hours} jam ${rest} menit`
}

const METHOD_LABELS: Record<string, string> = {
  qris: 'QRIS',
  gopay: 'GoPay',
  shopeepay: 'ShopeePay',
  bank_transfer: 'Transfer bank',
  echannel: 'Mandiri Bill',
  credit_card: 'Kartu kredit',
}

export const paymentMethodLabel = (method: string | null) =>
  method ? (METHOD_LABELS[method] ?? method) : null

// "2 Kopi Susu (L, Hot), 1 Kentang Goreng"
export function itemSummary(items: CashierOrderItem[]) {
  return items
    .map((item) => {
      const variants = item.variants ? ` (${Object.values(item.variants).join(', ')})` : ''
      return `${item.quantity} ${item.name}${variants}`
    })
    .join(', ')
}

export function statusLabel(order: Pick<CashierOrder, 'status' | 'paymentStatus'>) {
  if (order.paymentStatus === 'refunded') return 'Dikembalikan'
  if (order.status === 'completed') return 'Selesai'
  if (order.status === 'confirmed') return 'Disiapkan'
  if (order.paymentStatus === 'expired') return 'Kedaluwarsa'
  if (order.paymentStatus === 'failed') return 'Gagal bayar'
  return 'Dibatalkan'
}

const dateOnly = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
})

export const formatDate = (value: string | number) => dateOnly.format(new Date(value))

const dayMonth = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
})

// "2026-10-12" menjadi "12 Okt". Dihitung dari tengah hari supaya tidak tergelincir zona waktu.
export const formatDayMonth = (isoDate: string) =>
  dayMonth.format(new Date(`${isoDate}T12:00:00+07:00`))

export function paymentStatusLabel(status: PaymentStatus) {
  switch (status) {
    case 'paid':
      return 'Dibayar'
    case 'unpaid':
      return 'Belum dibayar'
    case 'failed':
      return 'Gagal'
    case 'expired':
      return 'Kedaluwarsa'
    case 'refunded':
      return 'Dikembalikan'
  }
}