export type Variant = { id: number; name: string; priceAdjustment: number }

export type VariantGroup = {
  id: number
  name: string
  isRequired: boolean
  variants: Variant[]
}

export type Product = {
  id: number
  name: string
  description: string | null
  price: number
  isAvailable: boolean
  image: string | null
  thumb: string | null
  variantGroups: VariantGroup[]
}

export type MenuCategory = { id: number; name: string; products: Product[] }
export type MenuResponse = { categories: MenuCategory[] }
export type TableResponse = { tableNumber: string }

export type OrderStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled'
export type PaymentStatus = 'unpaid' | 'paid' | 'failed' | 'expired' | 'refunded'

export type OrderItem = {
  name: string
  variants: Record<string, string> | null
  quantity: number
  unitPrice: number
  subtotal: number
}

export type CreateOrderResponse = {
  orderNumber: string
  publicToken: string
  tableNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  subtotal: number
  total: number
  items: OrderItem[]
  payment: { snapToken: string; redirectUrl: string }
}

export type OrderStatusResponse = {
  orderNumber: string
  tableNumber: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  subtotal: number
  total: number
  notes: string | null
  createdAt: string
  expiresAt: string | null
  items: OrderItem[]
  payment: {
    method: string | null
    paidAt: string | null
    snapToken: string | null
    redirectUrl: string | null
  }
}