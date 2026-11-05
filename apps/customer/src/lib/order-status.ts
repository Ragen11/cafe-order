import type { OrderStatus, PaymentStatus } from './types'

export function describeOrder(status: OrderStatus, paymentStatus: PaymentStatus) {
  switch (status) {
    case 'completed':
      return { title: 'Pesanan selesai', detail: 'Selamat menikmati.' }
    case 'confirmed':
      return {
        title: 'Sedang disiapkan',
        detail: 'Pembayaran sudah diterima. Pesananmu sedang dibuat.',
      }
    case 'cancelled':
      return paymentStatus === 'expired'
        ? {
            title: 'Waktu pembayaran habis',
            detail: 'Pesanan dibatalkan karena belum dibayar. Kamu bisa memesan lagi.',
          }
        : {
            title: 'Pesanan dibatalkan',
            detail: 'Pembayaran tidak berhasil. Kamu bisa memesan lagi.',
          }
    default:
      return {
        title: 'Menunggu pembayaran',
        detail: 'Selesaikan pembayaran supaya pesananmu diproses. Halaman ini diperbarui otomatis.',
      }
  }
}

const METHOD_LABELS: Record<string, string> = {
  qris: 'QRIS',
  gopay: 'GoPay',
  shopeepay: 'ShopeePay',
  bank_transfer: 'transfer bank',
  echannel: 'Mandiri Bill',
  credit_card: 'kartu kredit',
}

export const paymentMethodLabel = (method: string | null) =>
  method ? (METHOD_LABELS[method] ?? method) : null