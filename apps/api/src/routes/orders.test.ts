import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq, desc } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { orders, orderItems, products, payments } from '../db/schema.js'
import { createFakeGateway, resetDb, seedFixtures, type Fixtures } from '../test/helpers.js'

let app: FastifyInstance
let fx: Fixtures

const gateway = createFakeGateway()

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  app = await buildApp({ gateway })
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

const post = (payload: object) =>
  app.inject({ method: 'POST', url: '/api/orders', payload })

describe('POST /api/orders', () => {
  it('membuat order dan menghitung total di server', async () => {
    const res = await post({
      tableToken: fx.table.token,
      items: [
        { productId: fx.kopiSusu.id, variantIds: [fx.variantIds.L, fx.variantIds.Hot], quantity: 2 },
        { productId: fx.americano.id, quantity: 1 },
      ],
    })

    expect(res.statusCode).toBe(201)
    const body = res.json()
    // (22000 + 5000) x 2 + 18000 x 1
    expect(body.total).toBe(72000)
    expect(body.orderNumber).toMatch(/^ORD-\d{5}$/)
    expect(body.status).toBe('pending')
    expect(body.paymentStatus).toBe('unpaid')

    const [saved] = await db.select().from(orders).where(eq(orders.orderNumber, body.orderNumber))
    expect(saved.total).toBe(72000)
    expect(saved.tableNumberSnapshot).toBe('01')

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, saved.id))
    expect(items).toHaveLength(2)
    const kopi = items.find((i) => i.productNameSnapshot === 'Kopi Susu')!
    expect(kopi.priceSnapshot).toBe(22000)
    expect(kopi.priceAdjustmentSnapshot).toBe(5000)
    expect(kopi.variantSnapshot).toEqual({ Ukuran: 'L', Suhu: 'Hot' })
  })

  it('mengabaikan harga dan total yang dikirim client', async () => {
    const res = await post({
      tableToken: fx.table.token,
      total: 1,
      items: [{ productId: fx.americano.id, quantity: 1, price: 1 }],
    })

    expect(res.statusCode).toBe(201)
    expect(res.json().total).toBe(18000)
  })

  it('snapshot tidak berubah saat harga menu naik', async () => {
    const res = await post({
      tableToken: fx.table.token,
      items: [{ productId: fx.americano.id, quantity: 1 }],
    })
    const orderNumber = res.json().orderNumber

    await db.update(products).set({ price: 99999 }).where(eq(products.id, fx.americano.id))
    try {
      const [saved] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber))
      const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, saved.id))
      expect(item.priceSnapshot).toBe(18000)
    } finally {
      await db.update(products).set({ price: 18000 }).where(eq(products.id, fx.americano.id))
    }
  })

  it('404 untuk meja yang tidak ada atau nonaktif', async () => {
    const items = [{ productId: fx.americano.id, quantity: 1 }]

    const unknown = await post({ tableToken: 'a'.repeat(64), items })
    expect(unknown.statusCode).toBe(404)

    const inactive = await post({ tableToken: fx.inactiveTable.token, items })
    expect(inactive.statusCode).toBe(404)
  })

  it('422 untuk produk yang habis atau tidak ada', async () => {
    const soldOut = await post({
      tableToken: fx.table.token,
      items: [{ productId: fx.soldOut.id, quantity: 1 }],
    })
    expect(soldOut.statusCode).toBe(422)
    expect(soldOut.json().error.code).toBe('PRODUCT_UNAVAILABLE')

    const missing = await post({
      tableToken: fx.table.token,
      items: [{ productId: 999999, quantity: 1 }],
    })
    expect(missing.statusCode).toBe(422)
  })

  it.each([0, -1, 100, 1.5])('400 untuk quantity %s', async (quantity) => {
    const res = await post({
      tableToken: fx.table.token,
      items: [{ productId: fx.americano.id, quantity }],
    })
    expect(res.statusCode).toBe(400)
  })

  it('400 untuk keranjang kosong', async () => {
    const res = await post({ tableToken: fx.table.token, items: [] })
    expect(res.statusCode).toBe(400)
  })

  it('422 untuk pilihan varian yang tidak sah', async () => {
    const { S, L, Hot } = fx.variantIds
    const cases = [
      // varian wajib (Ukuran) tidak dipilih
      { productId: fx.kopiSusu.id, variantIds: [Hot], quantity: 1 },
      // dua pilihan dalam satu grup
      { productId: fx.kopiSusu.id, variantIds: [S, L], quantity: 1 },
      // varian milik produk lain
      { productId: fx.americano.id, variantIds: [L], quantity: 1 },
    ]

    for (const item of cases) {
      const res = await post({ tableToken: fx.table.token, items: [item] })
      expect(res.statusCode).toBe(422)
      expect(res.json().error.code).toBe('INVALID_VARIANT')
    }
  })

  it('tidak menyimpan apa pun saat validasi gagal', async () => {
    const before = await db.select().from(orders)
    await post({
      tableToken: fx.table.token,
      items: [
        { productId: fx.americano.id, quantity: 1 },
        { productId: fx.soldOut.id, quantity: 1 },
      ],
    })
    const after = await db.select().from(orders)
    expect(after).toHaveLength(before.length)
  })
})

describe('POST /api/orders: pembayaran', () => {
  it('membuat transaksi di gateway dan menyimpan data pembayaran', async () => {
    const res = await post({
      tableToken: fx.table.token,
      items: [
        { productId: fx.kopiSusu.id, variantIds: [fx.variantIds.L], quantity: 2 },
      ],
    })

    expect(res.statusCode).toBe(201)
    const body = res.json()
    expect(body.payment.snapToken).toBe(`fake-token-${body.orderNumber}`)
    expect(body.publicToken).toMatch(/^[a-f0-9]{64}$/)
    expect(body.id).toBeUndefined() // id internal tidak boleh bocor

    const call = gateway.calls.at(-1)!
    expect(call.orderId).toBe(body.orderNumber)
    expect(call.grossAmount).toBe(54000) // (22000 + 5000) x 2
    const itemsTotal = call.items.reduce((sum, i) => sum + i.price * i.quantity, 0)
    expect(itemsTotal).toBe(call.grossAmount)
    expect(call.finishUrl).toContain(body.publicToken)

    const [payment] = await db
      .select()
      .from(payments)
      .where(eq(payments.gatewayOrderId, body.orderNumber))
    expect(payment.status).toBe('pending')
    expect(payment.amount).toBe(54000)
    expect(payment.snapToken).toBe(`fake-token-${body.orderNumber}`)
    expect(payment.redirectUrl).toBe(`https://example.test/pay/${body.orderNumber}`)
  })

  it('502 dan membatalkan order saat gateway gagal', async () => {
    gateway.shouldFail = true
    try {
      const res = await post({
        tableToken: fx.table.token,
        items: [{ productId: fx.americano.id, quantity: 1 }],
      })
      expect(res.statusCode).toBe(502)
      expect(res.json().error.code).toBe('PAYMENT_GATEWAY_ERROR')

      const [last] = await db.select().from(orders).orderBy(desc(orders.id)).limit(1)
      expect(last.status).toBe('cancelled')
      expect(last.paymentStatus).toBe('failed')
    } finally {
      gateway.shouldFail = false
    }
  })
})