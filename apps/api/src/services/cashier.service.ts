import { and, asc, count, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm'
import { db } from '../db/client.js'
import { orderItems, orders, payments } from '../db/schema.js'
import { AppError } from '../errors.js'

const orderColumns = {
  id: orders.id,
  orderNumber: orders.orderNumber,
  tableNumber: orders.tableNumberSnapshot,
  status: orders.status,
  paymentStatus: orders.paymentStatus,
  total: orders.total,
  notes: orders.notes,
  createdAt: orders.createdAt,
  paidAt: payments.paidAt,
  paymentMethod: payments.paymentMethod,
}

// Melampirkan item ke setiap order dengan satu query, bukan satu query per order
async function withItems<T extends { id: number }>(rows: T[]) {
  if (rows.length === 0) return []

  const items = await db
    .select()
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    .orderBy(asc(orderItems.id))

  const byOrder = new Map<number, typeof items>()
  for (const item of items) {
    const list = byOrder.get(item.orderId) ?? []
    list.push(item)
    byOrder.set(item.orderId, list)
  }

  return rows.map((row) => ({
    ...row,
    items: (byOrder.get(row.id) ?? []).map((i) => ({
      name: i.productNameSnapshot,
      variants: i.variantSnapshot,
      quantity: i.quantity,
      unitPrice: i.priceSnapshot + i.priceAdjustmentSnapshot,
      subtotal: i.subtotal,
    })),
  }))
}

// Order yang sudah dibayar dan menunggu diselesaikan, yang dibayar paling dulu di atas
export async function listActiveOrders() {
  const rows = await db
    .select(orderColumns)
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(and(eq(orders.status, 'confirmed'), eq(orders.paymentStatus, 'paid')))
    .orderBy(asc(payments.paidAt), asc(orders.id))
    .limit(200)

  return { orders: await withItems(rows) }
}

// Tanggal dihitung dalam zona waktu WIB (UTC+7, Indonesia tidak memakai DST)
const jakartaDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d)

function startOfDay(date: string) {
  const d = new Date(`${date}T00:00:00+07:00`)
  // Pemeriksaan bolak-balik menangkap tanggal yang tidak ada, misalnya 31 Februari
  if (Number.isNaN(d.getTime()) || jakartaDate(d) !== date) {
    throw new AppError(400, 'INVALID_DATE', 'Tanggal tidak valid')
  }
  return d
}

type HistoryQuery = {
  from?: string
  to?: string
  status?: 'confirmed' | 'completed' | 'cancelled'
  page: number
  limit: number
}

export async function listOrderHistory(q: HistoryQuery) {
  const today = jakartaDate(new Date())
  const from = q.from ?? today
  const to = q.to ?? today

  const start = startOfDay(from)
  const end = new Date(startOfDay(to).getTime() + 86_400_000) // akhir hari "to" (eksklusif)
  if (start >= end) {
    throw new AppError(400, 'INVALID_DATE_RANGE', 'Tanggal awal tidak boleh setelah tanggal akhir')
  }

  // Tanpa filter status, order yang belum dibayar (pending) tidak ditampilkan ke kasir
  const where = and(
    gte(orders.createdAt, start),
    lt(orders.createdAt, end),
    q.status ? eq(orders.status, q.status) : ne(orders.status, 'pending'),
  )

  const [{ total }] = await db.select({ total: count() }).from(orders).where(where)

  const rows = await db
    .select(orderColumns)
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(q.limit)
    .offset((q.page - 1) * q.limit)

  return {
    range: { from, to },
    page: q.page,
    limit: q.limit,
    total,
    orders: await withItems(rows),
  }
}

export async function completeOrder(id: number) {
  // Satu perintah atomik: hanya order yang sudah dibayar dan berstatus confirmed yang berubah
  const [updated] = await db
    .update(orders)
    .set({ status: 'completed' })
    .where(
      and(eq(orders.id, id), eq(orders.status, 'confirmed'), eq(orders.paymentStatus, 'paid')),
    )
    .returning({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
    })
  if (updated) return { order: updated }

  const [existing] = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
    })
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1)

  if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan')
  // Sudah selesai: dianggap berhasil, supaya dobel-tap kasir tidak menampilkan error
  if (existing.status === 'completed') return { order: existing }
  throw new AppError(409, 'ORDER_NOT_COMPLETABLE', 'Pesanan ini belum bisa diselesaikan')
}