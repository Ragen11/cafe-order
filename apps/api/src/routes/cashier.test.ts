import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { orders } from '../db/schema.js'
import {
  createFakeGateway,
  createTestOrder,
  loginAs,
  resetDb,
  seedFixtures,
  seedUsers,
  signedNotification,
  type Fixtures,
} from '../test/helpers.js'

let app: FastifyInstance
let fx: Fixtures
let cashierCookie: string
let adminCookie: string

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  await seedUsers()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
  cashierCookie = (await loginAs(app, 'kasir@test.local')).cookie
  adminCookie = (await loginAs(app, 'admin@test.local')).cookie
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

const call = (method: 'GET' | 'PATCH', url: string, cookie?: string) =>
  app.inject({ method, url, headers: cookie ? { cookie } : {} })

const pay = (orderNumber: string, total: number, overrides: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/webhooks/midtrans',
    payload: signedNotification(orderNumber, total, overrides),
  })

async function paidOrder() {
  const order = await createTestOrder(app, fx)
  await pay(order.orderNumber, order.total)
  return order
}

async function idOf(orderNumber: string) {
  const [row] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.orderNumber, orderNumber))
  return row.id
}

const complete = async (orderNumber: string, cookie = cashierCookie) =>
  call('PATCH', `/api/cashier/orders/${await idOf(orderNumber)}/complete`, cookie)

const numbersOf = (body: { orders: { orderNumber: string }[] }) =>
  body.orders.map((o) => o.orderNumber)

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('akses', () => {
  it('401 tanpa login di semua endpoint kasir', async () => {
    const endpoints = [
      ['GET', '/api/cashier/orders/active'],
      ['GET', '/api/cashier/orders/history'],
      ['PATCH', '/api/cashier/orders/1/complete'],
    ] as const

    for (const [method, url] of endpoints) {
      const res = await call(method, url)
      expect(res.statusCode).toBe(401)
      expect(res.json().error.code).toBe('UNAUTHENTICATED')
    }
  })

  it('admin juga boleh mengakses endpoint kasir', async () => {
    const res = await call('GET', '/api/cashier/orders/active', adminCookie)
    expect(res.statusCode).toBe(200)
  })
})

describe('GET /api/cashier/orders/active', () => {
  it('hanya order yang sudah dibayar, urut berdasarkan waktu bayar', async () => {
    const first = await createTestOrder(app, fx)
    const second = await createTestOrder(app, fx)
    const unpaid = await createTestOrder(app, fx)

    await pay(second.orderNumber, second.total)
    await sleep(10)
    await pay(first.orderNumber, first.total)

    const res = await call('GET', '/api/cashier/orders/active', cashierCookie)
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')

    const numbers = numbersOf(res.json())
    expect(numbers).not.toContain(unpaid.orderNumber)
    expect(numbers.indexOf(second.orderNumber)).toBeGreaterThanOrEqual(0)
    expect(numbers.indexOf(second.orderNumber)).toBeLessThan(numbers.indexOf(first.orderNumber))
  })

  it('menampilkan item beserta varian dan harga snapshot', async () => {
    const order = await createTestOrder(app, fx, [
      {
        productId: fx.kopiSusu.id,
        variantIds: [fx.variantIds.L, fx.variantIds.Hot],
        quantity: 2,
      },
    ])
    await pay(order.orderNumber, order.total)

    const body = (await call('GET', '/api/cashier/orders/active', cashierCookie)).json()
    const found = body.orders.find((o: any) => o.orderNumber === order.orderNumber)

    expect(found.tableNumber).toBe('01')
    expect(found.paymentMethod).toBe('qris')
    expect(found.items).toEqual([
      {
        name: 'Kopi Susu',
        variants: { Ukuran: 'L', Suhu: 'Hot' },
        quantity: 2,
        unitPrice: 27000,
        subtotal: 54000,
      },
    ])
  })
})

describe('PATCH /api/cashier/orders/:id/complete', () => {
  it('menyelesaikan order, dan order itu hilang dari daftar aktif', async () => {
    const order = await paidOrder()
    const res = await complete(order.orderNumber)

    expect(res.statusCode).toBe(200)
    expect(res.json().order.status).toBe('completed')

    const [row] = await db.select().from(orders).where(eq(orders.orderNumber, order.orderNumber))
    expect(row.status).toBe('completed')

    const active = (await call('GET', '/api/cashier/orders/active', cashierCookie)).json()
    expect(numbersOf(active)).not.toContain(order.orderNumber)
  })

  it('idempotent: menyelesaikan dua kali tetap 200', async () => {
    const order = await paidOrder()
    expect((await complete(order.orderNumber)).statusCode).toBe(200)
    expect((await complete(order.orderNumber)).statusCode).toBe(200)
  })

  it('dua permintaan bersamaan sama-sama berhasil dan hasilnya konsisten', async () => {
    const order = await paidOrder()
    const results = await Promise.all([complete(order.orderNumber), complete(order.orderNumber)])

    expect(results.map((r) => r.statusCode)).toEqual([200, 200])
    const [row] = await db.select().from(orders).where(eq(orders.orderNumber, order.orderNumber))
    expect(row.status).toBe('completed')
  })

  it('409 untuk order yang belum dibayar', async () => {
    const order = await createTestOrder(app, fx)
    const res = await complete(order.orderNumber)

    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe('ORDER_NOT_COMPLETABLE')
  })

  it('409 untuk order yang sudah dibatalkan', async () => {
    const order = await createTestOrder(app, fx)
    await pay(order.orderNumber, order.total, { transaction_status: 'expire', status_code: '407' })

    const res = await complete(order.orderNumber)
    expect(res.statusCode).toBe(409)
  })

  it('404 untuk id yang tidak ada', async () => {
    const res = await call('PATCH', '/api/cashier/orders/999999/complete', cashierCookie)
    expect(res.statusCode).toBe(404)
    expect(res.json().error.code).toBe('ORDER_NOT_FOUND')
  })

  it('400 untuk id yang bukan angka', async () => {
    const res = await call('PATCH', '/api/cashier/orders/abc/complete', cashierCookie)
    expect(res.statusCode).toBe(400)
  })
})

describe('GET /api/cashier/orders/history', () => {
  it('default hari ini: order terbayar dan selesai muncul, yang belum dibayar tidak', async () => {
    const unpaid = await createTestOrder(app, fx)
    const paid = await paidOrder()
    const done = await paidOrder()
    await complete(done.orderNumber)

    const res = await call('GET', '/api/cashier/orders/history?limit=100', cashierCookie)
    expect(res.statusCode).toBe(200)

    const body = res.json()
    const numbers = numbersOf(body)
    expect(numbers).toContain(paid.orderNumber)
    expect(numbers).toContain(done.orderNumber)
    expect(numbers).not.toContain(unpaid.orderNumber)
    expect(body.total).toBeGreaterThanOrEqual(2)
  })

  it('filter status completed', async () => {
    const confirmed = await paidOrder()
    const done = await paidOrder()
    await complete(done.orderNumber)

    const body = (
      await call('GET', '/api/cashier/orders/history?status=completed&limit=100', cashierCookie)
    ).json()

    expect(numbersOf(body)).toContain(done.orderNumber)
    expect(numbersOf(body)).not.toContain(confirmed.orderNumber)
    expect(body.orders.every((o: any) => o.status === 'completed')).toBe(true)
  })

  it('filter status cancelled', async () => {
    const order = await createTestOrder(app, fx)
    await pay(order.orderNumber, order.total, { transaction_status: 'expire', status_code: '407' })

    const body = (
      await call('GET', '/api/cashier/orders/history?status=cancelled&limit=100', cashierCookie)
    ).json()

    expect(numbersOf(body)).toContain(order.orderNumber)
    expect(body.orders.every((o: any) => o.status === 'cancelled')).toBe(true)
  })

  it('400 untuk tanggal yang tidak valid atau rentang terbalik', async () => {
    const nonexistent = await call(
      'GET',
      '/api/cashier/orders/history?from=2026-02-31&to=2026-03-01',
      cashierCookie,
    )
    expect(nonexistent.statusCode).toBe(400)
    expect(nonexistent.json().error.code).toBe('INVALID_DATE')

    const garbage = await call('GET', '/api/cashier/orders/history?from=abc', cashierCookie)
    expect(garbage.statusCode).toBe(400)
    expect(garbage.json().error.code).toBe('VALIDATION_ERROR')

    const reversed = await call(
      'GET',
      '/api/cashier/orders/history?from=2026-03-02&to=2026-03-01',
      cashierCookie,
    )
    expect(reversed.statusCode).toBe(400)
    expect(reversed.json().error.code).toBe('INVALID_DATE_RANGE')
  })

  it('rentang tanggal lama menghasilkan daftar kosong', async () => {
    const body = (
      await call('GET', '/api/cashier/orders/history?from=2000-01-01&to=2000-01-02', cashierCookie)
    ).json()

    expect(body.total).toBe(0)
    expect(body.orders).toEqual([])
  })

  it('pagination: halaman berbeda berisi order berbeda', async () => {
    await paidOrder()
    await paidOrder()

    const page1 = (await call('GET', '/api/cashier/orders/history?limit=1&page=1', cashierCookie)).json()
    const page2 = (await call('GET', '/api/cashier/orders/history?limit=1&page=2', cashierCookie)).json()

    expect(page1.orders).toHaveLength(1)
    expect(page2.orders).toHaveLength(1)
    expect(page1.orders[0].orderNumber).not.toBe(page2.orders[0].orderNumber)
    expect(page1.total).toBeGreaterThanOrEqual(2)
  })
})