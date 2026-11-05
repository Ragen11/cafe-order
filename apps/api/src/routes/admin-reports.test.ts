import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import ExcelJS from 'exceljs'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { payments, products } from '../db/schema.js'
import { jakartaDate } from '../lib/dates.js'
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
let adminCookie: string
let cashierCookie: string

type Placed = { orderNumber: string; total: number }
let orderA: Placed // Americano x2, QRIS, dibayar: 36.000
let orderB: Placed // Kopi Susu L Hot x1, GoPay, dibayar: 27.000
let orderC: Placed // Americano x1, belum dibayar
let orderD: Placed // Americano x1, dibayar lalu dikembalikan: 18.000
let orderE: Placed // Americano x1, QRIS, dibayar, catatan berisi rumus: 18.000

const today = jakartaDate(new Date())
const daysAgo = (days: number) => jakartaDate(new Date(Date.now() - days * 86_400_000))

const get = (url: string, cookie: string = adminCookie) =>
  app.inject({ method: 'GET', url: `/api/admin/reports${url}`, headers: { cookie } })

const pay = (placed: Placed, overrides: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/webhooks/midtrans',
    payload: signedNotification(placed.orderNumber, placed.total, overrides),
  })

const todayRange = `from=${today}&to=${today}`

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  await seedUsers()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
  adminCookie = (await loginAs(app, 'admin@test.local')).cookie
  cashierCookie = (await loginAs(app, 'kasir@test.local')).cookie

  orderA = await createTestOrder(app, fx, [{ productId: fx.americano.id, quantity: 2 }])
  await pay(orderA)

  orderB = await createTestOrder(app, fx, [
    { productId: fx.kopiSusu.id, variantIds: [fx.variantIds.L, fx.variantIds.Hot], quantity: 1 },
  ])
  await pay(orderB, { payment_type: 'gopay' })

  orderC = await createTestOrder(app, fx)

  orderD = await createTestOrder(app, fx)
  await pay(orderD)
  await pay(orderD, { transaction_status: 'refund' })

  const placed = await app.inject({
    method: 'POST',
    url: '/api/orders',
    payload: {
      tableToken: fx.table.token,
      items: [{ productId: fx.americano.id, quantity: 1 }],
      notes: '=HYPERLINK("http://evil.example","klik")',
    },
  })
  expect(placed.statusCode).toBe(201)
  orderE = { orderNumber: placed.json().orderNumber, total: placed.json().total }
  await pay(orderE)
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

describe('akses', () => {
  it('401 tanpa login, 403 untuk kasir', async () => {
    const urls = [
      `/summary?${todayRange}`,
      `/transactions?${todayRange}`,
      `/export.xlsx?${todayRange}`,
      `/export.csv?${todayRange}`,
    ]

    for (const url of urls) {
      const anonymous = await app.inject({ method: 'GET', url: `/api/admin/reports${url}` })
      expect(anonymous.statusCode).toBe(401)

      const cashier = await get(url, cashierCookie)
      expect(cashier.statusCode).toBe(403)
      expect(cashier.json().error.code).toBe('FORBIDDEN')
    }
  })
})

describe('GET /summary', () => {
  it('menghitung pendapatan hanya dari pesanan yang dibayar', async () => {
    const res = await get(`/summary?${todayRange}`)
    expect(res.statusCode).toBe(200)

    const body = res.json()
    // A 36.000 + B 27.000 + E 18.000. Pesanan C (belum dibayar) dan D (dikembalikan) tidak dihitung.
    expect(body.totals).toEqual({ revenue: 81000, orders: 3, itemsSold: 4, averageOrder: 27000 })
    expect(body.refunds).toEqual({ orders: 1, amount: 18000 })
  })

  it('menampilkan setiap hari dalam rentang, termasuk yang kosong', async () => {
    const res = await get(`/summary?from=${daysAgo(2)}&to=${today}`)
    const { daily } = res.json()

    expect(daily).toHaveLength(3)
    expect(daily[0]).toEqual({ date: daysAgo(2), orders: 0, revenue: 0 })
    expect(daily[1]).toEqual({ date: daysAgo(1), orders: 0, revenue: 0 })
    expect(daily[2]).toEqual({ date: today, orders: 3, revenue: 81000 })
  })

  it('memecah pendapatan per metode bayar, yang terbesar di atas', async () => {
    const { byPaymentMethod } = (await get(`/summary?${todayRange}`)).json()

    expect(byPaymentMethod).toEqual([
      { method: 'qris', orders: 2, revenue: 54000 },
      { method: 'gopay', orders: 1, revenue: 27000 },
    ])
  })

  it('mengurutkan produk terlaris menurut jumlah terjual', async () => {
    const { topProducts } = (await get(`/summary?${todayRange}`)).json()

    expect(topProducts).toEqual([
      { name: 'Americano', quantity: 3, revenue: 54000 },
      { name: 'Kopi Susu', quantity: 1, revenue: 27000 },
    ])
  })

  it('rentang tanpa penjualan menghasilkan nol, bukan error', async () => {
    const res = await get('/summary?from=2000-01-01&to=2000-01-02')
    expect(res.statusCode).toBe(200)

    const body = res.json()
    expect(body.totals).toEqual({ revenue: 0, orders: 0, itemsSold: 0, averageOrder: 0 })
    expect(body.daily).toHaveLength(2)
    expect(body.byPaymentMethod).toEqual([])
    expect(body.topProducts).toEqual([])
  })

  it('tanpa parameter memakai hari ini', async () => {
    const res = await get('/summary')
    expect(res.json().range).toEqual({ from: today, to: today })
    expect(res.json().totals.revenue).toBe(81000)
  })

  it('menolak tanggal dan rentang yang tidak valid', async () => {
    const nonexistent = await get('/summary?from=2026-02-31&to=2026-03-01')
    expect(nonexistent.statusCode).toBe(400)
    expect(nonexistent.json().error.code).toBe('INVALID_DATE')

    const reversed = await get('/summary?from=2026-03-02&to=2026-03-01')
    expect(reversed.statusCode).toBe(400)
    expect(reversed.json().error.code).toBe('INVALID_DATE_RANGE')

    const tooLarge = await get('/summary?from=2024-01-01&to=2026-01-01')
    expect(tooLarge.statusCode).toBe(400)
    expect(tooLarge.json().error.code).toBe('RANGE_TOO_LARGE')

    const garbage = await get('/summary?from=abc')
    expect(garbage.statusCode).toBe(400)
    expect(garbage.json().error.code).toBe('VALIDATION_ERROR')
  })
})

describe('GET /transactions', () => {
  it('menampilkan semua transaksi (termasuk yang belum dibayar), yang terbaru di atas', async () => {
    const res = await get(`/transactions?${todayRange}&limit=100`)
    expect(res.statusCode).toBe(200)

    const body = res.json()
    expect(body.total).toBe(5)
    expect(body.orders[0].orderNumber).toBe(orderE.orderNumber)
    expect(body.orders.map((o: any) => o.orderNumber)).toContain(orderC.orderNumber)
  })

  it('menyaring menurut status pembayaran', async () => {
    const numbersOf = async (status: string) =>
      (await get(`/transactions?${todayRange}&status=${status}&limit=100`))
        .json()
        .orders.map((o: any) => o.orderNumber)

    expect((await numbersOf('paid')).sort()).toEqual(
      [orderA, orderB, orderE].map((o) => o.orderNumber).sort(),
    )
    expect(await numbersOf('unpaid')).toEqual([orderC.orderNumber])
    expect(await numbersOf('refunded')).toEqual([orderD.orderNumber])
    expect(await numbersOf('expired')).toEqual([])
  })

  it('menampilkan rincian: snapshot harga, varian, metode, dan referensi pembayaran', async () => {
    const { orders } = (await get(`/transactions?${todayRange}&status=paid&limit=100`)).json()
    const b = orders.find((o: any) => o.orderNumber === orderB.orderNumber)

    expect(b).toMatchObject({
      tableNumber: '01',
      status: 'confirmed',
      paymentStatus: 'paid',
      total: 27000,
      paymentMethod: 'gopay',
    })
    expect(typeof b.paymentReference).toBe('string')
    expect(b.paidAt).not.toBeNull()
    expect(b.items).toEqual([
      {
        name: 'Kopi Susu',
        variants: { Ukuran: 'L', Suhu: 'Hot' },
        quantity: 1,
        basePrice: 22000,
        adjustment: 5000,
        unitPrice: 27000,
        subtotal: 27000,
      },
    ])
  })

  it('membagi hasil per halaman', async () => {
    const page1 = (await get(`/transactions?${todayRange}&limit=2&page=1`)).json()
    const page3 = (await get(`/transactions?${todayRange}&limit=2&page=3`)).json()

    expect(page1.total).toBe(5)
    expect(page1.orders).toHaveLength(2)
    expect(page3.orders).toHaveLength(1)
  })

  it('menolak status dan batas yang tidak valid', async () => {
    expect((await get('/transactions?status=nope')).statusCode).toBe(400)
    expect((await get('/transactions?limit=101')).statusCode).toBe(400)
    expect((await get('/transactions?page=0')).statusCode).toBe(400)
  })
})

describe('ekspor CSV', () => {
  it('transaksi: judul kolom, BOM, nama file, dan hanya pesanan dibayar atau dikembalikan', async () => {
    const res = await get(`/export.csv?${todayRange}&type=transactions`)
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('text/csv')
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="4senz-transaksi-${today}_${today}.csv"`,
    )
    expect([...res.rawPayload.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])

    const lines = res.body.replace(/^\uFEFF/, '').trim().split('\r\n')
    expect(lines[0]).toBe(
      'Tanggal bayar,Jam bayar,No. pesanan,Meja,Metode bayar,Status,Subtotal,Total,Catatan pelanggan,Referensi pembayaran',
    )
    expect(lines).toHaveLength(5) // judul + A, B, D, E
    expect(res.body).toContain(orderA.orderNumber)
    expect(res.body).toContain(orderD.orderNumber)
    expect(res.body).not.toContain(orderC.orderNumber)
  })

  it('rumus di catatan pelanggan dinetralkan', async () => {
    const res = await get(`/export.csv?${todayRange}&type=transactions`)

    expect(res.body).toContain(`"'=HYPERLINK(""http://evil.example"",""klik"")"`)
    expect(res.body).not.toContain(',=HYPERLINK')
  })

  it('item dan produk', async () => {
    const items = await get(`/export.csv?${todayRange}&type=items`)
    const itemLines = items.body.replace(/^\uFEFF/, '').trim().split('\r\n')
    expect(itemLines[0]).toBe(
      'Tanggal bayar,No. pesanan,Produk,Varian,Jumlah,Harga dasar,Tambahan varian,Harga satuan,Subtotal',
    )
    expect(itemLines).toHaveLength(5)
    expect(items.body).toContain('Ukuran L, Suhu Hot')

    const productCsv = await get(`/export.csv?${todayRange}&type=products`)
    const productLines = productCsv.body.replace(/^\uFEFF/, '').trim().split('\r\n')
    expect(productLines).toEqual([
      'Produk,Jumlah terjual,Pendapatan',
      'Americano,3,54000',
      'Kopi Susu,1,27000',
    ])
  })

  it('menolak jenis yang tidak dikenal', async () => {
    const res = await get(`/export.csv?${todayRange}&type=nope`)
    expect(res.statusCode).toBe(400)
  })
})

describe('ekspor Excel', () => {
  it('berisi empat sheet dengan data yang benar', async () => {
    const res = await get(`/export.xlsx?${todayRange}`)
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet')
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="laporan-4senz-${today}_${today}.xlsx"`,
    )
    expect(res.rawPayload.subarray(0, 2).toString()).toBe('PK') // file xlsx adalah arsip zip

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(res.rawPayload as unknown as ArrayBuffer)
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Ringkasan',
      'Transaksi',
      'Item',
      'Produk terlaris',
    ])

    // Judul + pesanan A, B, D, E
    expect(workbook.getWorksheet('Transaksi')?.rowCount).toBe(5)
    expect(workbook.getWorksheet('Item')?.rowCount).toBe(5)
    expect(workbook.getWorksheet('Produk terlaris')?.rowCount).toBe(3)

    const totals: Record<string, unknown> = {}
    workbook.getWorksheet('Ringkasan')?.eachRow((row) => {
      totals[String(row.getCell(1).value)] = row.getCell(2).value
    })
    expect(totals['Total pendapatan (Rp)']).toBe(81000)
    expect(totals['Jumlah pesanan dibayar']).toBe(3)
    expect(totals['Pesanan dikembalikan']).toBe(1)

    // Angka tersimpan sebagai angka, bukan teks
    const transactionSheet = workbook.getWorksheet('Transaksi')
    let totalOfA: unknown
    transactionSheet?.eachRow((row) => {
      if (row.getCell(3).value === orderA.orderNumber) totalOfA = row.getCell(8).value
    })
    expect(totalOfA).toBe(36000)
  })
})

// Dua test terakhir mengubah data, jadi dijalankan paling akhir
describe('keandalan angka', () => {
  it('riwayat tidak berubah saat harga produk diubah (FR-06.7)', async () => {
    const before = (await get(`/summary?${todayRange}`)).json().totals

    await db.update(products).set({ price: 99999 }).where(eq(products.id, fx.americano.id))
    try {
      const after = (await get(`/summary?${todayRange}`)).json().totals
      expect(after).toEqual(before)

      const { orders } = (await get(`/transactions?${todayRange}&status=paid&limit=100`)).json()
      const a = orders.find((o: any) => o.orderNumber === orderA.orderNumber)
      expect(a.items[0].unitPrice).toBe(18000)
    } finally {
      await db.update(products).set({ price: 18000 }).where(eq(products.id, fx.americano.id))
    }
  })

  it('tanggal laporan mengikuti waktu pembayaran, bukan waktu pesanan dibuat', async () => {
    const orderF = await createTestOrder(app, fx)
    await pay(orderF)
    await db
      .update(payments)
      .set({ paidAt: new Date(Date.now() - 3 * 86_400_000) })
      .where(eq(payments.gatewayOrderId, orderF.orderNumber))

    const onlyToday = (await get(`/summary?${todayRange}`)).json().totals.revenue
    const withPast = (await get(`/summary?from=${daysAgo(3)}&to=${today}`)).json().totals.revenue

    expect(onlyToday).toBe(81000)
    expect(withPast).toBe(81000 + orderF.total)
  })
})