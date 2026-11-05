import type { QueryClient } from '@tanstack/react-query'
import type { CartLine } from '../stores/cart'
import { api, ApiError } from './api'
import { resolveCart } from './cart'
import { menuQuery } from './queries'
import type { CreateOrderResponse } from './types'

export async function submitOrder(input: {
  queryClient: QueryClient
  tableToken: string
  lines: CartLine[]
  expectedTotal: number
  notes: string
}): Promise<CreateOrderResponse> {
  // Ambil menu terbaru dulu: harga atau ketersediaan bisa berubah sejak halaman dibuka
  const menu = await input.queryClient.fetchQuery({ ...menuQuery, staleTime: 0 })
  const fresh = resolveCart(input.lines, menu)

  if (
    fresh.resolved.length === 0 ||
    fresh.missing.length > 0 ||
    fresh.total !== input.expectedTotal
  ) {
    throw new ApiError(
      409,
      'MENU_CHANGED',
      'Menu atau harga baru saja berubah. Periksa keranjangmu lagi, lalu pesan.',
    )
  }

  const notes = input.notes.trim()
  return api<CreateOrderResponse>('/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableToken: input.tableToken,
      items: fresh.resolved.map(({ line }) => ({
        productId: line.productId,
        variantIds: line.variantIds,
        quantity: line.quantity,
      })),
      ...(notes ? { notes } : {}),
    }),
  })
}

// Hanya alamat https milik Midtrans yang boleh dibuka
export function isSafePaymentUrl(value: string) {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      (url.hostname === 'midtrans.com' || url.hostname.endsWith('.midtrans.com'))
    )
  } catch {
    return false
  }
}

export function checkoutErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Terjadi kesalahan, coba lagi.'

  switch (error.code) {
    case 'MENU_CHANGED':
    case 'NETWORK_ERROR':
      return error.message
    case 'PRODUCT_UNAVAILABLE':
      // Pesan dari server menyebut nama produknya (FR-02.6)
      return `${error.message}. Hapus dari keranjang lalu coba lagi.`
    case 'INVALID_VARIANT':
      return 'Ada pilihan varian yang baru saja berubah. Periksa keranjangmu lagi.'
    case 'TABLE_NOT_FOUND':
      return 'QR di mejamu sudah tidak berlaku. Pindai ulang QR di meja, atau minta bantuan staf.'
    case 'PAYMENT_GATEWAY_ERROR':
      return 'Pembayaran belum bisa dibuat. Pesananmu belum tersimpan, silakan coba lagi.'
  }
  if (error.status === 429) {
    return 'Terlalu banyak pesanan dalam waktu singkat. Tunggu sebentar lalu coba lagi.'
  }
  return 'Pesanan belum bisa dikirim. Coba lagi sebentar lagi.'
}