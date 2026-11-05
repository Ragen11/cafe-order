import { asc, eq } from 'drizzle-orm'
import { db } from '../db/client.js'
import { orderItems, orders, payments } from '../db/schema.js'
import { env } from '../config.js'
import { AppError } from '../errors.js'

export async function getOrderStatus(publicToken: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.publicToken, publicToken))
    .limit(1)
  if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan')

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.id))

  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.orderId, order.id))
    .limit(1)

  const awaitingPayment = order.status === 'pending' && order.paymentStatus === 'unpaid'

  return {
    orderNumber: order.orderNumber,
    tableNumber: order.tableNumberSnapshot,
    status: order.status,
    paymentStatus: order.paymentStatus,
    subtotal: order.subtotal,
    total: order.total,
    notes: order.notes,
    createdAt: order.createdAt,
    // Perkiraan batas bayar. Midtrans menghitung dari saat transaksinya dibuat,
    // beberapa detik setelah order dibuat.
    expiresAt: awaitingPayment
      ? new Date(order.createdAt.getTime() + env.PAYMENT_EXPIRY_MINUTES * 60_000)
      : null,
    items: items.map((i) => ({
      name: i.productNameSnapshot,
      variants: i.variantSnapshot,
      quantity: i.quantity,
      unitPrice: i.priceSnapshot + i.priceAdjustmentSnapshot,
      subtotal: i.subtotal,
    })),
    payment: {
      method: payment?.paymentMethod ?? null,
      paidAt: payment?.paidAt ?? null,
      // Token hanya ada selama masih menunggu pembayaran, supaya customer bisa melanjutkan
      snapToken: awaitingPayment ? (payment?.snapToken ?? null) : null,
      redirectUrl: awaitingPayment ? (payment?.redirectUrl ?? null) : null,
    },
  }
}