import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api, ApiError } from './api'
import type {
  ActiveOrdersResponse,
  AdminCashier,
  AdminCategory,
  AdminProduct,
  AdminTable,
  HistoryResponse,
  HistoryStatus,
  PaymentStatus,
  ReportSummary,
  ReportTransactions,
  User,
} from './types'

// "Siapa yang sedang login". Belum login bukan error: hasilnya null.
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async (): Promise<User | null> => {
    try {
      const { user } = await api<{ user: User }>('/auth/me')
      return user
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  staleTime: 60_000,
  retry: false,
})

// Antrean aktif, diperiksa tiap 5 detik (sesuai SRS), termasuk saat tab ada di latar belakang
export const activeOrdersQuery = queryOptions({
  queryKey: ['cashier', 'active'],
  queryFn: () => api<ActiveOrdersResponse>('/cashier/orders/active'),
  refetchInterval: 5_000,
  refetchIntervalInBackground: true,
})

export const PAGE_SIZE = 20

export type HistoryFilters = {
  from: string
  to: string
  status?: HistoryStatus
  page: number
}

export const historyQuery = (filters: HistoryFilters) =>
  queryOptions({
    queryKey: ['cashier', 'history', filters],
    queryFn: () => {
      const params = new URLSearchParams({
        from: filters.from,
        to: filters.to,
        page: String(filters.page),
        limit: String(PAGE_SIZE),
      })
      if (filters.status) params.set('status', filters.status)
      return api<HistoryResponse>(`/cashier/orders/history?${params}`)
    },
    // Halaman sebelumnya tetap tampil selagi halaman berikutnya dimuat
    placeholderData: keepPreviousData,
  })

export const adminCategoriesQuery = queryOptions({
  queryKey: ['admin', 'categories'],
  queryFn: () => api<{ categories: AdminCategory[] }>('/admin/categories'),
})

export const adminProductsQuery = queryOptions({
  queryKey: ['admin', 'products'],
  queryFn: () => api<{ products: AdminProduct[] }>('/admin/products'),
})

export const adminTablesQuery = queryOptions({
  queryKey: ['admin', 'tables'],
  queryFn: () => api<{ tables: AdminTable[] }>('/admin/tables'),
})

export const adminCashiersQuery = queryOptions({
  queryKey: ['admin', 'cashiers'],
  queryFn: () => api<{ cashiers: AdminCashier[] }>('/admin/cashiers'),
})

export const REPORT_PAGE_SIZE = 20

export type TransactionFilters = {
  from: string
  to: string
  status?: PaymentStatus
  page: number
}

export const reportSummaryQuery = (range: { from: string; to: string }) =>
  queryOptions({
    queryKey: ['admin', 'reports', 'summary', range],
    queryFn: () => api<ReportSummary>(`/admin/reports/summary?${new URLSearchParams(range)}`),
    // Angka rentang sebelumnya tetap tampil (agak pudar) selagi rentang baru dimuat
    placeholderData: keepPreviousData,
  })

export const reportTransactionsQuery = (filters: TransactionFilters) =>
  queryOptions({
    queryKey: ['admin', 'reports', 'transactions', filters],
    queryFn: () => {
      const params = new URLSearchParams({
        from: filters.from,
        to: filters.to,
        page: String(filters.page),
        limit: String(REPORT_PAGE_SIZE),
      })
      if (filters.status) params.set('status', filters.status)
      return api<ReportTransactions>(`/admin/reports/transactions?${params}`)
    },
    placeholderData: keepPreviousData,
  })