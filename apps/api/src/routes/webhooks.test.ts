import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { createHash, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { orders, payments } from '../db/schema.js'
import { createFakeGateway, resetDb, seedFixtures, type Fixtures } from '../test/helpers.js'

const SERVER_KEY = process.env.MIDTRANS_SERVER_KEY!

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

async function newOrder() {
  const res = await app.inject({
    method: 'POST',
    url: '/api/orders',
    payload: {
      tableToken: fx.table.token,
      items: [{ productId: fx.americano.id, quantity: 1 }],
    },
  })
  expect(res.statusCode).toBe(201)
  const body = res.json()
  return { orderNumber: body.orderNumber as string, total: body.total as number }
}

// Membuat notifikasi lengkap dengan signature yang dihitung seperti Midtrans
function notification(
  orderNumber: string,
  total: number,
  overrides: Record<string, string> = {},
) {
  const base: Record<string, string> = {
    order_id: orderNumber,
    status_code: '200',
    gross_amount: `${total}.00`,
    transaction_status: 'settlement',
    payment_type: 'qris',
    transaction_id: randomUUID(),
    ...overrides,
  }
  const signature_key = createHash('sha512')
    .update(base.order_id + base.status_code + base.gross_amount + SERVER_KEY)
    .digest('hex')
  return { ...base, signature_key }
}

const send = (payload: object) =>
  app.inject({ method: 'POST', url: '/api/webhooks/midtrans', payload })

async function stateOf(orderNumber: string) {
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.gatewayOrderId, orderNumber))
  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber))
  return { payment, order }
}

describe('POST /api/webhooks/midtrans: keamanan', () => {
  it('403 untuk signature yang salah, dan tidak mengubah apa pun', async () => {
    const { orderNumber, total } = await newOrder()
    const res = await send({
      ...notification(orderNumber, total),
      signature_key: 'a'.repeat(128),
    })

    expect(res.statusCode).toBe(403)
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('pending')
    expect(order.paymentStatus).toBe('unpaid')
  })

  it('400 untuk nominal yang tidak cocok, walau signature sah', async () => {
    const { orderNumber, total } = await newOrder()
    const res = await send(notification(orderNumber, total + 1000))

    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('AMOUNT_MISMATCH')
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('pending')
    expect(order.status).toBe('pending')
  })

  it('400 untuk payload yang tidak lengkap', async () => {
    const res = await send({ order_id: 'ORD-00001' })
    expect(res.statusCode).toBe(400)
  })

  it('200 untuk order yang tidak dikenal, tanpa error', async () => {
    const res = await send(notification('ORD-99999', 18000))
    expect(res.statusCode).toBe(200)
  })
})

describe('POST /api/webhooks/midtrans: perpindahan status', () => {
  it('settlement membuat pembayaran sukses dan order confirmed', async () => {
    const { orderNumber, total } = await newOrder()
    const res = await send(notification(orderNumber, total))

    expect(res.statusCode).toBe(200)
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('success')
    expect(payment.paidAt).not.toBeNull()
    expect(payment.paymentMethod).toBe('qris')
    expect(payment.rawResponse).toMatchObject({
      order_id: orderNumber,
      transaction_status: 'settlement',
    })
    expect(order.paymentStatus).toBe('paid')
    expect(order.status).toBe('confirmed')
  })

  it('notifikasi ganda tidak mengubah hasil (idempotent)', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total))
    const first = await stateOf(orderNumber)

    const again = await send(notification(orderNumber, total))
    expect(again.statusCode).toBe(200)
    const second = await stateOf(orderNumber)

    expect(second.payment.status).toBe('success')
    expect(second.payment.paidAt!.getTime()).toBe(first.payment.paidAt!.getTime())
    expect(second.order.status).toBe('confirmed')
  })

  it('lima notifikasi kembar yang datang bersamaan diproses dengan aman', async () => {
    const { orderNumber, total } = await newOrder()
    const payload = notification(orderNumber, total)

    const results = await Promise.all(Array.from({ length: 5 }, () => send(payload)))

    expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200, 200, 200])
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('success')
    expect(order.status).toBe('confirmed')
  })

  it('pending hanya mencatat metode bayar, status tetap', async () => {
    const { orderNumber, total } = await newOrder()
    const res = await send(
      notification(orderNumber, total, { transaction_status: 'pending', status_code: '201' }),
    )

    expect(res.statusCode).toBe(200)
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('pending')
    expect(payment.paymentMethod).toBe('qris')
    expect(order.status).toBe('pending')
    expect(order.paymentStatus).toBe('unpaid')
  })

  it('expire membuat pembayaran expired dan order dibatalkan', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total, { transaction_status: 'expire', status_code: '407' }))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('expired')
    expect(order.paymentStatus).toBe('expired')
    expect(order.status).toBe('cancelled')
  })

  it('deny membuat pembayaran gagal dan order dibatalkan', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total, { transaction_status: 'deny', status_code: '202' }))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('failed')
    expect(order.paymentStatus).toBe('failed')
    expect(order.status).toBe('cancelled')
  })

  it('expire yang datang terlambat tidak menurunkan order yang sudah dibayar', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total))
    await send(notification(orderNumber, total, { transaction_status: 'expire', status_code: '407' }))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('success')
    expect(order.paymentStatus).toBe('paid')
    expect(order.status).toBe('confirmed')
  })

  it('settlement setelah expire tetap diterima (uang sudah masuk)', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total, { transaction_status: 'expire', status_code: '407' }))
    await send(notification(orderNumber, total))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('success')
    expect(order.paymentStatus).toBe('paid')
    expect(order.status).toBe('confirmed')
  })

  it('kartu kredit: capture challenge menunggu, capture accept sukses', async () => {
    const { orderNumber, total } = await newOrder()

    await send(
      notification(orderNumber, total, {
        transaction_status: 'capture',
        payment_type: 'credit_card',
        fraud_status: 'challenge',
      }),
    )
    expect((await stateOf(orderNumber)).payment.status).toBe('pending')

    await send(
      notification(orderNumber, total, {
        transaction_status: 'capture',
        payment_type: 'credit_card',
        fraud_status: 'accept',
      }),
    )
    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('success')
    expect(order.status).toBe('confirmed')
  })

  it('refund setelah sukses mengubah status pembayaran, order tetap confirmed', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total))
    await send(notification(orderNumber, total, { transaction_status: 'refund' }))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('refunded')
    expect(order.paymentStatus).toBe('refunded')
    expect(order.status).toBe('confirmed')
  })

  it('refund untuk pembayaran yang belum sukses diabaikan', async () => {
    const { orderNumber, total } = await newOrder()
    await send(notification(orderNumber, total, { transaction_status: 'refund' }))

    const { payment, order } = await stateOf(orderNumber)
    expect(payment.status).toBe('pending')
    expect(order.paymentStatus).toBe('unpaid')
  })
})