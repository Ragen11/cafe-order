import { createHash, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db/client.js'
import { orders, payments } from '../db/schema.js'
import { AppError } from '../errors.js'

export const notificationSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.string().min(1),
  signature_key: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional(),
  transaction_id: z.string().optional(),
  payment_type: z.string().optional(),
})
export type Notification = z.infer<typeof notificationSchema>

export function isValidSignature(n: Notification, serverKey: string) {
  const expected = createHash('sha512')
    .update(n.order_id + n.status_code + n.gross_amount + serverKey)
    .digest('hex')
  const a = Buffer.from(expected)
  const b = Buffer.from(n.signature_key.toLowerCase())
  return a.length === b.length && timingSafeEqual(a, b)
}

type Incoming = 'success' | 'pending' | 'failed' | 'expired' | 'refunded' | 'ignore'

function toIncoming(n: Notification): Incoming {
  switch (n.transaction_status) {
    case 'settlement':
      return 'success'
    case 'capture':
      // Kartu kredit: hanya sukses kalau lolos pemeriksaan fraud
      return n.fraud_status === 'accept' ? 'success' : 'pending'
    case 'pending':
    case 'authorize':
      return 'pending'
    case 'deny':
    case 'cancel':
    case 'failure':
      return 'failed'
    case 'expire':
      return 'expired'
    case 'refund':
      return 'refunded'
    default:
      return 'ignore'
  }
}

export type NotificationOutcome = 'applied' | 'ignored' | 'unknown_order'

export async function processNotification(
  n: Notification,
  raw: unknown,
): Promise<NotificationOutcome> {
  const incoming = toIncoming(n)
  if (incoming === 'ignore') return 'ignored'

  return db.transaction(async (tx): Promise<NotificationOutcome> => {
    // Kunci baris pembayaran: notifikasi ganda yang datang bersamaan diproses satu per satu
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.gatewayOrderId, n.order_id))
      .for('update')
    if (!payment) return 'unknown_order'

    const grossAmount = Number(n.gross_amount)
    if (!Number.isFinite(grossAmount) || grossAmount !== payment.amount) {
      throw new AppError(400, 'AMOUNT_MISMATCH', 'Nominal pembayaran tidak cocok')
    }

    const current = payment.status
    let next: 'success' | 'failed' | 'expired' | 'refunded' | null = null

    if (incoming === 'success' && current !== 'success' && current !== 'refunded') {
      next = 'success'
    } else if (incoming === 'refunded' && current === 'success') {
      next = 'refunded'
    } else if ((incoming === 'failed' || incoming === 'expired') && current === 'pending') {
      next = incoming
    }

    if (next === null) {
      // Tidak ada perubahan status. Notifikasi "pending" hanya mencatat metode bayarnya.
      if (incoming === 'pending' && current === 'pending') {
        await tx
          .update(payments)
          .set({
            paymentMethod: n.payment_type ?? payment.paymentMethod,
            paymentReference: n.transaction_id ?? payment.paymentReference,
            rawResponse: raw,
          })
          .where(eq(payments.id, payment.id))
      }
      return 'ignored'
    }

    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, payment.orderId))
      .for('update')

    await tx
      .update(payments)
      .set({
        status: next,
        paymentMethod: n.payment_type ?? payment.paymentMethod,
        paymentReference: n.transaction_id ?? payment.paymentReference,
        paidAt: next === 'success' ? new Date() : payment.paidAt,
        rawResponse: raw,
      })
      .where(eq(payments.id, payment.id))

    if (next === 'success') {
      await tx
        .update(orders)
        .set({
          paymentStatus: 'paid',
          status:
            order.status === 'pending' || order.status === 'cancelled' ? 'confirmed' : order.status,
        })
        .where(eq(orders.id, order.id))
    } else if (next === 'refunded') {
      await tx.update(orders).set({ paymentStatus: 'refunded' }).where(eq(orders.id, order.id))
    } else {
      await tx
        .update(orders)
        .set({
          paymentStatus: next,
          status: order.status === 'pending' ? 'cancelled' : order.status,
        })
        .where(eq(orders.id, order.id))
    }

    return 'applied'
  })
}