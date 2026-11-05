export type Role = 'admin' | 'cashier'

export type User = { id: number; name: string; email: string; role: Role }

export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled'
export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'expired' | 'refunded'
export type HistoryStatus = 'confirmed' | 'completed' | 'cancelled'

export type CashierOrderItem = {
  name: string
  variants: Record<string, string> | null
  quantity: number
  unitPrice: number
  subtotal: number
}

export type CashierOrder = {
  id: number
  orderNumber: string
  tableNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  total: number
  notes: string | null
  createdAt: string
  paidAt: string | null
  paymentMethod: string | null
  items: CashierOrderItem[]
}

export type ActiveOrdersResponse = { orders: CashierOrder[] }

export type HistoryResponse = {
  range: { from: string; to: string }
  page: number
  limit: number
  total: number
  orders: CashierOrder[]
}

export type CompleteOrderResponse = {
  order: { id: number; orderNumber: string; status: OrderStatus; paymentStatus: PaymentStatus }
}

export type AdminCategory = {
  id: number
  name: string
  sortOrder: number
  isActive: boolean
  productCount: number
}

export type AdminVariant = {
  id: number
  name: string
  priceAdjustment: number
  isAvailable: boolean
  sortOrder: number
}

export type AdminVariantGroup = {
  id: number
  name: string
  isRequired: boolean
  sortOrder: number
  variants: AdminVariant[]
}

export type AdminProduct = {
  id: number
  categoryId: number
  name: string
  description: string | null
  price: number
  image: string | null
  thumb: string | null
  isAvailable: boolean
  sortOrder: number
  variantGroups: AdminVariantGroup[]
}

export type AdminTable = {
  id: number
  tableNumber: string
  isActive: boolean
  orderUrl: string
  createdAt: string
}

export type AdminCashier = {
  id: number
  name: string
  email: string
  isActive: boolean
  createdAt: string
}

export type ReportRange = { from: string; to: string }

export type ReportSummary = {
  range: ReportRange
  totals: { revenue: number; orders: number; itemsSold: number; averageOrder: number }
  refunds: { orders: number; amount: number }
  daily: { date: string; orders: number; revenue: number }[]
  byPaymentMethod: { method: string | null; orders: number; revenue: number }[]
  topProducts: { name: string; quantity: number; revenue: number }[]
}

export type ReportItem = {
  name: string
  variants: Record<string, string> | null
  quantity: number
  basePrice: number
  adjustment: number
  unitPrice: number
  subtotal: number
}

export type ReportTransaction = {
  id: number
  orderNumber: string
  tableNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  subtotal: number
  total: number
  notes: string | null
  createdAt: string
  paidAt: string | null
  paymentMethod: string | null
  paymentReference: string | null
  items: ReportItem[]
}

export type ReportTransactions = {
  range: ReportRange
  page: number
  limit: number
  total: number
  orders: ReportTransaction[]
}