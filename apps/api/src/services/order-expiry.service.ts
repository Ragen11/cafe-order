import { and, eq, lt } from 'drizzle-orm'
import { db } from '../db/client.js'
import { orders, payments } from '../db/schema.js'
import { env } from '../config.js'

// Waktu tunggu tambahan supaya notifikasi "expire" dari Midtrans datang lebih dulu
export const EXPIRY_GRACE_MINUTES = 5

export async function expireStaleOrders(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(
    now.getTime() - (env.PAYMENT_EXPIRY_MINUTES + EXPIRY_GRACE_MINUTES) * 60_000,
  )

  const candidates = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.status, 'pending'),
        eq(orders.paymentStatus, 'unpaid'),
        lt(orders.createdAt, cutoff),
      ),
    )
    .limit(100)

  let expired = 0
  for (const { id } of candidates) {
    const changed = await db.transaction(async (tx) => {
      // Urutan kunci sama dengan webhook: payments dulu, baru orders
      const [payment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.orderId, id))
        .for('update')
      const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update')

      // Cek ulang setelah dikunci: webhook mungkin baru saja mengubah statusnya
      if (!order || order.status !== 'pending' || order.paymentStatus !== 'unpaid') return false
      if (payment && payment.status !== 'pending') return false

      if (payment) {
        await tx.update(payments).set({ status: 'expired' }).where(eq(payments.id, payment.id))
      }
      await tx
        .update(orders)
        .set({ status: 'cancelled', paymentStatus: 'expired' })
        .where(eq(orders.id, id))
      return true
    })
    if (changed) expired++
  }
  return expired
}