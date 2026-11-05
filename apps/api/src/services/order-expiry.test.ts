import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { orders, payments } from '../db/schema.js'
import { expireStaleOrders } from './order-expiry.service.js'
import {
  createFakeGateway,
  createTestOrder,
  resetDb,
  seedFixtures,
  signedNotification,
  type Fixtures,
} from '../test/helpers.js'

let app: FastifyInstance
let fx: Fixtures

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

// Satu jam dari sekarang: jauh melewati batas bayar (30 menit) + tenggang (5 menit)
const anHourLater = () => new Date(Date.now() + 60 * 60_000)

async function stateOf(orderNumber: string) {
  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber))
  const [payment] = await db.select().from(payments).where(eq(payments.orderId, order.id))
  return { order, payment }
}

const pay = (orderNumber: string, total: number) =>
  app.inject({
    method: 'POST',
    url: '/api/webhooks/midtrans',
    payload: signedNotification(orderNumber, total),
  })

describe('expireStaleOrders', () => {
  it('tidak menyentuh order yang baru dibuat', async () => {
    const { orderNumber } = await createTestOrder(app, fx)
    await expireStaleOrders()

    const { order, payment } = await stateOf(orderNumber)
    expect(order.status).toBe('pending')
    expect(payment.status).toBe('pending')
  })

  it('membatalkan order yang melewati batas waktu bayar', async () => {
    const { orderNumber } = await createTestOrder(app, fx)
    const count = await expireStaleOrders(anHourLater())

    expect(count).toBeGreaterThanOrEqual(1)
    const { order, payment } = await stateOf(orderNumber)
    expect(order.status).toBe('cancelled')
    expect(order.paymentStatus).toBe('expired')
    expect(payment.status).toBe('expired')
  })

  it('tidak menyentuh order yang sudah dibayar', async () => {
    const { orderNumber, total } = await createTestOrder(app, fx)
    await pay(orderNumber, total)
    await expireStaleOrders(anHourLater())

    const { order, payment } = await stateOf(orderNumber)
    expect(order.status).toBe('confirmed')
    expect(order.paymentStatus).toBe('paid')
    expect(payment.status).toBe('success')
  })

  it('membatalkan order yang tidak punya data pembayaran', async () => {
    const { orderNumber } = await createTestOrder(app, fx)
    const [row] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber))
    await db.delete(payments).where(eq(payments.orderId, row.id))

    await expireStaleOrders(anHourLater())

    const [after] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber))
    expect(after.status).toBe('cancelled')
    expect(after.paymentStatus).toBe('expired')
  })

  it('pembayaran yang masuk setelah order dibatalkan tetap diterima', async () => {
    const { orderNumber, total } = await createTestOrder(app, fx)
    await expireStaleOrders(anHourLater())
    expect((await stateOf(orderNumber)).order.status).toBe('cancelled')

    await pay(orderNumber, total)

    const { order, payment } = await stateOf(orderNumber)
    expect(order.status).toBe('confirmed')
    expect(order.paymentStatus).toBe('paid')
    expect(payment.status).toBe('success')
  })

  it('menjalankan job dua kali berturut-turut tidak mengubah apa pun lagi', async () => {
    await createTestOrder(app, fx)
    const first = await expireStaleOrders(anHourLater())
    const second = await expireStaleOrders(anHourLater())

    expect(first).toBeGreaterThanOrEqual(1)
    expect(second).toBe(0)
  })
})