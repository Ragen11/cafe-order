import bcrypt from 'bcryptjs'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { sql } from 'drizzle-orm'
import { db } from '../db/client.js'
import {
  cafeTables,
  categories,
  products,
  productVariantGroups,
  productVariants,
  users,
} from '../db/schema.js'
import type { CreateTransactionParams } from '../services/payment-gateway.js'

export async function resetDb() {
  if (!process.env.DATABASE_URL?.includes('_test')) {
    throw new Error('Menolak menghapus data: DATABASE_URL bukan database test')
  }
  await db.execute(sql`
    truncate table payments, order_items, orders, product_variants,
      product_variant_groups, products, categories, tables, users
    restart identity cascade
  `)
  await db.execute(sql`alter sequence order_number_seq restart with 1`)
}

export async function seedFixtures() {
  const [category] = await db
    .insert(categories)
    .values({ name: 'Kopi', sortOrder: 1 })
    .returning()

  const [kopiSusu, americano, soldOut] = await db
    .insert(products)
    .values([
      { categoryId: category.id, name: 'Kopi Susu', price: 22000, sortOrder: 1 },
      { categoryId: category.id, name: 'Americano', price: 18000, sortOrder: 2 },
      { categoryId: category.id, name: 'Habis', price: 10000, isAvailable: false, sortOrder: 3 },
    ])
    .returning()

  const [ukuran, suhu] = await db
    .insert(productVariantGroups)
    .values([
      { productId: kopiSusu.id, name: 'Ukuran', isRequired: true, sortOrder: 1 },
      { productId: kopiSusu.id, name: 'Suhu', isRequired: false, sortOrder: 2 },
    ])
    .returning()

  const variantRows = await db
    .insert(productVariants)
    .values([
      { variantGroupId: ukuran.id, name: 'S', priceAdjustment: 0, sortOrder: 1 },
      { variantGroupId: ukuran.id, name: 'L', priceAdjustment: 5000, sortOrder: 2 },
      { variantGroupId: suhu.id, name: 'Hot', sortOrder: 1 },
      { variantGroupId: suhu.id, name: 'Ice', sortOrder: 2 },
    ])
    .returning()

  const [table, inactiveTable] = await db
    .insert(cafeTables)
    .values([
      { tableNumber: '01', token: randomBytes(32).toString('hex') },
      { tableNumber: '02', token: randomBytes(32).toString('hex'), isActive: false },
    ])
    .returning()

  const variantId = (name: string) => variantRows.find((v) => v.name === name)!.id

  return {
    table,
    inactiveTable,
    kopiSusu,
    americano,
    soldOut,
    variantIds: {
      S: variantId('S'),
      L: variantId('L'),
      Hot: variantId('Hot'),
      Ice: variantId('Ice'),
    },
  }
}

export type Fixtures = Awaited<ReturnType<typeof seedFixtures>>

export function createFakeGateway() {
  const gateway = {
    calls: [] as CreateTransactionParams[],
    shouldFail: false,
    async createTransaction(params: CreateTransactionParams) {
      gateway.calls.push(params)
      if (gateway.shouldFail) throw new Error('gateway sengaja dimatikan')
      return {
        token: `fake-token-${params.orderId}`,
        redirectUrl: `https://example.test/pay/${params.orderId}`,
      }
    },
  }
  return gateway
}

export async function createTestOrder(
  app: FastifyInstance,
  fx: Fixtures,
  items?: { productId: number; variantIds?: number[]; quantity: number }[],
) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/orders',
    payload: {
      tableToken: fx.table.token,
      items: items ?? [{ productId: fx.americano.id, quantity: 1 }],
    },
  })
  if (res.statusCode !== 201) throw new Error(`Gagal membuat order uji: ${res.body}`)
  const body = res.json()
  return {
    orderNumber: body.orderNumber as string,
    publicToken: body.publicToken as string,
    total: body.total as number,
  }
}

// Notifikasi Midtrans dengan signature yang dihitung seperti aslinya
export function signedNotification(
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
    .update(base.order_id + base.status_code + base.gross_amount + process.env.MIDTRANS_SERVER_KEY!)
    .digest('hex')
  return { ...base, signature_key }
}

export const TEST_PASSWORD = 'test-password-123'

export async function seedUsers() {
  const password = await bcrypt.hash(TEST_PASSWORD, 4) // biaya rendah supaya test cepat
  const [admin, cashier, inactive] = await db
    .insert(users)
    .values([
      { name: 'Admin Test', email: 'admin@test.local', password, role: 'admin' },
      { name: 'Kasir Test', email: 'kasir@test.local', password, role: 'cashier' },
      {
        name: 'Kasir Nonaktif',
        email: 'nonaktif@test.local',
        password,
        role: 'cashier',
        isActive: false,
      },
    ])
    .returning()
  return { admin, cashier, inactive }
}

export async function loginAs(app: FastifyInstance, email: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password: TEST_PASSWORD },
  })
  if (res.statusCode !== 200) throw new Error(`Login uji gagal: ${res.body}`)

  const raw = [res.headers['set-cookie']].flat().join(';')
  const token = /session=([a-f0-9]{64})/.exec(raw)?.[1]
  if (!token) throw new Error('Cookie sesi tidak ditemukan')
  return { token, cookie: `session=${token}` }
}