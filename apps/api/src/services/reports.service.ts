import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  sql,
  type SQL,
  type SQLWrapper,
} from 'drizzle-orm'
import { db } from '../db/client.js'
import { orderItems, orders, payments } from '../db/schema.js'
import { AppError } from '../errors.js'
import { listDates, type ReportRange } from '../lib/dates.js'

export const MAX_EXPORT_ORDERS = 100_000

export type PaymentStatusFilter = 'paid' | 'unpaid' | 'failed' | 'expired' | 'refunded'

// Tanggal sebuah transaksi: saat dibayar, atau saat dibuat kalau belum pernah dibayar.
// Satu rumus ini dipakai di semua laporan supaya angkanya selalu cocok satu sama lain.
const txAt = sql`coalesce(${payments.paidAt}, ${orders.createdAt})`
const timestamp = (date: Date) => sql`${date.toISOString()}::timestamptz`
const inRange = (range: ReportRange) =>
  and(gte(txAt, timestamp(range.start)), lt(txAt, timestamp(range.end)))

const sum0 = (column: SQLWrapper) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number)
const dayOf = sql<string>`to_char(${txAt} at time zone 'Asia/Jakarta', 'YYYY-MM-DD')`

async function itemsSoldFor(where: SQL | undefined) {
  const [row] = await db
    .select({ quantity: sum0(orderItems.quantity) })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)
  return row.quantity
}

// Penjualan per produk (nama saat dibeli), yang paling banyak terjual di atas
export async function productTotals(range: ReportRange) {
  const rows = await db
    .select({
      name: orderItems.productNameSnapshot,
      quantity: sum0(orderItems.quantity),
      revenue: sum0(orderItems.subtotal),
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(and(eq(orders.paymentStatus, 'paid'), inRange(range)))
    .groupBy(orderItems.productNameSnapshot)

  return rows.sort(
    (a, b) => b.quantity - a.quantity || b.revenue - a.revenue || a.name.localeCompare(b.name, 'id'),
  )
}

export async function buildSummary(range: ReportRange) {
  const paid = and(eq(orders.paymentStatus, 'paid'), inRange(range))
  const refunded = and(eq(orders.paymentStatus, 'refunded'), inRange(range))

  const [totals] = await db
    .select({ orders: count(), revenue: sum0(orders.total) })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(paid)

  const [refundTotals] = await db
    .select({ orders: count(), amount: sum0(orders.total) })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(refunded)

  const itemsSold = await itemsSoldFor(paid)

  const dailyRows = await db
    .select({ date: dayOf, orders: count(), revenue: sum0(orders.total) })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(paid)
    .groupBy(dayOf)

  // Hari tanpa penjualan tetap ada, bernilai nol
  const byDay = new Map(dailyRows.map((row) => [row.date, row]))
  const daily = listDates(range.from, range.days).map((date) => ({
    date,
    orders: byDay.get(date)?.orders ?? 0,
    revenue: byDay.get(date)?.revenue ?? 0,
  }))

  const byPaymentMethod = await db
    .select({ method: payments.paymentMethod, orders: count(), revenue: sum0(orders.total) })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(paid)
    .groupBy(payments.paymentMethod)
    .orderBy(desc(sum0(orders.total)))

  const products = await productTotals(range)

  return {
    range: { from: range.from, to: range.to },
    totals: {
      revenue: totals.revenue,
      orders: totals.orders,
      itemsSold,
      averageOrder: totals.orders > 0 ? Math.round(totals.revenue / totals.orders) : 0,
    },
    refunds: { orders: refundTotals.orders, amount: refundTotals.amount },
    daily,
    byPaymentMethod,
    topProducts: products.slice(0, 10),
  }
}

export type ReportSummary = Awaited<ReturnType<typeof buildSummary>>

export async function listTransactions(query: {
  range: ReportRange
  status?: PaymentStatusFilter
  page: number
  limit: number
}) {
  const where = and(
    inRange(query.range),
    query.status ? eq(orders.paymentStatus, query.status) : undefined,
  )

  const [{ total }] = await db
    .select({ total: count() })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)

  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      tableNumber: orders.tableNumberSnapshot,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      subtotal: orders.subtotal,
      total: orders.total,
      notes: orders.notes,
      createdAt: orders.createdAt,
      paidAt: payments.paidAt,
      paymentMethod: payments.paymentMethod,
      paymentReference: payments.paymentReference,
    })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)
    .orderBy(desc(txAt), desc(orders.id))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)

  const ids = rows.map((row) => row.id)
  const itemRows = ids.length
    ? await db
        .select()
        .from(orderItems)
        .where(inArray(orderItems.orderId, ids))
        .orderBy(asc(orderItems.id))
    : []

  const itemsByOrder = new Map<number, typeof itemRows>()
  for (const item of itemRows) {
    const list = itemsByOrder.get(item.orderId) ?? []
    list.push(item)
    itemsByOrder.set(item.orderId, list)
  }

  return {
    range: { from: query.range.from, to: query.range.to },
    page: query.page,
    limit: query.limit,
    total,
    orders: rows.map((row) => ({
      ...row,
      // Harga dan nama di sini adalah snapshot saat dibeli, bukan harga menu sekarang
      items: (itemsByOrder.get(row.id) ?? []).map((item) => ({
        name: item.productNameSnapshot,
        variants: item.variantSnapshot,
        quantity: item.quantity,
        basePrice: item.priceSnapshot,
        adjustment: item.priceAdjustmentSnapshot,
        unitPrice: item.priceSnapshot + item.priceAdjustmentSnapshot,
        subtotal: item.subtotal,
      })),
    })),
  }
}

// Data untuk file ekspor: pesanan dibayar dan dikembalikan, beserta itemnya
export async function loadExport(range: ReportRange) {
  const where = and(inArray(orders.paymentStatus, ['paid', 'refunded']), inRange(range))

  const orderRows = await db
    .select({
      orderNumber: orders.orderNumber,
      tableNumber: orders.tableNumberSnapshot,
      paymentStatus: orders.paymentStatus,
      subtotal: orders.subtotal,
      total: orders.total,
      notes: orders.notes,
      createdAt: orders.createdAt,
      paidAt: payments.paidAt,
      paymentMethod: payments.paymentMethod,
      paymentReference: payments.paymentReference,
    })
    .from(orders)
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)
    .orderBy(asc(txAt), asc(orders.id))
    .limit(MAX_EXPORT_ORDERS + 1)

  if (orderRows.length > MAX_EXPORT_ORDERS) {
    throw new AppError(
      422,
      'EXPORT_TOO_LARGE',
      'Data terlalu banyak untuk satu file. Pilih rentang tanggal yang lebih pendek.',
    )
  }

  const itemRows = await db
    .select({
      orderNumber: orders.orderNumber,
      createdAt: orders.createdAt,
      paidAt: payments.paidAt,
      name: orderItems.productNameSnapshot,
      variants: orderItems.variantSnapshot,
      quantity: orderItems.quantity,
      basePrice: orderItems.priceSnapshot,
      adjustment: orderItems.priceAdjustmentSnapshot,
      subtotal: orderItems.subtotal,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(payments, eq(payments.orderId, orders.id))
    .where(where)
    .orderBy(asc(txAt), asc(orders.id), asc(orderItems.id))

  const products = await productTotals(range)

  return { orderRows, itemRows, products }
}