import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app.js'
import { pool } from '../db/client.js'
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

const getStatus = (key: string) => app.inject({ method: 'GET', url: `/api/orders/${key}` })

describe('GET /api/orders/:publicToken', () => {
  it('menampilkan order yang masih menunggu pembayaran', async () => {
    const { orderNumber, publicToken, total } = await createTestOrder(app, fx)
    const res = await getStatus(publicToken)

    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')

    const body = res.json()
    expect(body.orderNumber).toBe(orderNumber)
    expect(body.status).toBe('pending')
    expect(body.paymentStatus).toBe('unpaid')
    expect(body.total).toBe(total)
    expect(body.items).toHaveLength(1)
    expect(body.payment.snapToken).toBe(`fake-token-${orderNumber}`)
    expect(body.payment.redirectUrl).toBe(`https://example.test/pay/${orderNumber}`)
    expect(body.expiresAt).not.toBeNull()
    expect(body.id).toBeUndefined()
    expect(body.publicToken).toBeUndefined()
  })

  it('setelah dibayar: confirmed, dan snap token tidak lagi ditampilkan', async () => {
    const { orderNumber, publicToken, total } = await createTestOrder(app, fx)
    await app.inject({
      method: 'POST',
      url: '/api/webhooks/midtrans',
      payload: signedNotification(orderNumber, total),
    })

    const body = (await getStatus(publicToken)).json()
    expect(body.status).toBe('confirmed')
    expect(body.paymentStatus).toBe('paid')
    expect(body.payment.method).toBe('qris')
    expect(body.payment.paidAt).not.toBeNull()
    expect(body.payment.snapToken).toBeNull()
    expect(body.payment.redirectUrl).toBeNull()
    expect(body.expiresAt).toBeNull()
  })

  it('404 untuk token yang tidak ada', async () => {
    const res = await getStatus('a'.repeat(64))
    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe('ORDER_NOT_FOUND')
  })

  it('404 untuk token dengan format salah', async () => {
    const res = await getStatus('abc')
    expect(res.statusCode).toBe(404)
  })

  it('nomor order tidak bisa dipakai untuk membuka pesanan', async () => {
    const { orderNumber } = await createTestOrder(app, fx)
    const res = await getStatus(orderNumber)
    expect(res.statusCode).toBe(404)
  })
})