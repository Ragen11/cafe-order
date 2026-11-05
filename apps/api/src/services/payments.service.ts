import { eq } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { db } from '../db/client.js'
import { orders, payments } from '../db/schema.js'
import { env } from '../config.js'
import { AppError } from '../errors.js'
import type { PaymentGateway } from './payment-gateway.js'

type OrderForPayment = {
  orderId: number
  orderNumber: string
  publicToken: string
  total: number
  items: {
    name: string
    variants: Record<string, string> | null
    quantity: number
    unitPrice: number
  }[]
}

function itemLabel(name: string, variants: Record<string, string> | null) {
  const label = variants ? `${name} (${Object.values(variants).join(', ')})` : name
  return label.slice(0, 50) // batas panjang nama item di Midtrans
}

export async function startPayment(
  gateway: PaymentGateway,
  log: FastifyBaseLogger,
  order: OrderForPayment,
) {
  try {
    const snap = await gateway.createTransaction({
      orderId: order.orderNumber,
      grossAmount: order.total,
      items: order.items.map((item, index) => ({
        id: String(index + 1),
        name: itemLabel(item.name, item.variants),
        price: item.unitPrice,
        quantity: item.quantity,
      })),
      expiryMinutes: env.PAYMENT_EXPIRY_MINUTES,
      finishUrl: `${env.FRONTEND_URL}/order/${order.publicToken}`,
    })

    await db.insert(payments).values({
      orderId: order.orderId,
      gateway: 'midtrans',
      gatewayOrderId: order.orderNumber,
      snapToken: snap.token,
      redirectUrl: snap.redirectUrl,
      amount: order.total,
    })

    return { snapToken: snap.token, redirectUrl: snap.redirectUrl }
  } catch (err) {
    log.error({ err, orderNumber: order.orderNumber }, 'Gagal membuat transaksi pembayaran')
    await db
      .update(orders)
      .set({ status: 'cancelled', paymentStatus: 'failed' })
      .where(eq(orders.id, order.orderId))
    throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', 'Pembayaran tidak dapat dibuat, silakan coba lagi')
  }
}