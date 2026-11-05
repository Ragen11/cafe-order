import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../lib/api'
import { clearLastOrder, loadLastOrder } from '../lib/last-order'
import { orderQuery } from '../lib/queries'

// Pesanan terakhir customer, hanya kalau masih berjalan (menunggu bayar atau sedang disiapkan)
export function useActiveOrder() {
  const [publicToken] = useState(loadLastOrder)
  const { data, error } = useQuery({
    ...orderQuery(publicToken ?? ''),
    enabled: publicToken !== null,
  })

  // Pesanan yang sudah tidak ada di server (misalnya database diulang) dilupakan
  const notFound = error instanceof ApiError && error.status === 404
  useEffect(() => {
    if (notFound) clearLastOrder()
  }, [notFound])

  if (!publicToken || !data) return null
  if (data.status !== 'pending' && data.status !== 'confirmed') return null

  return { publicToken, orderNumber: data.orderNumber, status: data.status }
}