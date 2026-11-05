import { queryOptions } from '@tanstack/react-query'
import { api, ApiError } from './api'
import type { MenuResponse, OrderStatusResponse } from './types'

export const menuQuery = queryOptions({
  queryKey: ['menu'],
  queryFn: () => api<MenuResponse>('/menu'),
})

export const orderQuery = (publicToken: string) =>
  queryOptions({
    queryKey: ['order', publicToken],
    queryFn: () => api<OrderStatusResponse>(`/orders/${publicToken}`),
    staleTime: 0, // kembali ke tab ini setelah membayar langsung memeriksa ulang
    // Cepat selagi menunggu pembayaran, lebih santai selagi disiapkan, berhenti kalau sudah final
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'pending') return 4_000
      if (status === 'confirmed') return 10_000
      return false
    },
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 404) && failureCount < 2,
  })