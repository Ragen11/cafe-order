import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db/client.js'
import {
  cafeTables,
  categories,
  products,
  productVariantGroups,
  productVariants,
  orders,
  orderItems,
} from '../db/schema.js'
import { AppError } from '../errors.js'

export type CreateOrderInput = {
  tableToken: string
  items: { productId: number; variantIds: number[]; quantity: number }[]
  notes?: string
}

const listFormat = new Intl.ListFormat('id-ID', { style: 'long', type: 'conjunction' })

// Pesan yang menyebut nama setiap produk yang tidak bisa dipesan (FR-02.6).
// Nama diambil tanpa memedulikan ketersediaan, karena justru produk yang habis yang dicari.
async function unavailableError(ids: number[]) {
  const rows = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(inArray(products.id, ids))
  const names = new Map(rows.map((row) => [row.id, row.name]))
  const labels = ids.map((id) => names.get(id) ?? `Produk #${id}`)

  return new AppError(
    422,
    'PRODUCT_UNAVAILABLE',
    `${listFormat.format(labels)} sedang tidak tersedia`,
  )
}

async function findActiveTable(token: string) {
  const [table] = await db
    .select()
    .from(cafeTables)
    .where(and(eq(cafeTables.token, token), eq(cafeTables.isActive, true)))
    .limit(1)

  if (!table) throw new AppError(404, 'TABLE_NOT_FOUND', 'Meja tidak ditemukan')
  return table
}

// Mengubah isi keranjang menjadi baris order, dengan harga dari database.
async function buildLines(items: CreateOrderInput['items']) {
  const productIds = [...new Set(items.map((i) => i.productId))]

  const productRows = await db
    .select({ id: products.id, name: products.name, price: products.price })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(
      and(
        inArray(products.id, productIds),
        eq(products.isAvailable, true),
        eq(categories.isActive, true),
      ),
    )
  const productMap = new Map(productRows.map((p) => [p.id, p]))

  // Semua produk yang tidak bisa dipesan disebutkan sekaligus, bukan satu per satu
  const unavailableIds = productIds.filter((id) => !productMap.has(id))
  if (unavailableIds.length > 0) throw await unavailableError(unavailableIds)

  const groups = await db
    .select()
    .from(productVariantGroups)
    .where(inArray(productVariantGroups.productId, productIds))

  const groupIds = groups.map((g) => g.id)
  const variantRows = groupIds.length
    ? await db
        .select()
        .from(productVariants)
        .where(
          and(
            inArray(productVariants.variantGroupId, groupIds),
            eq(productVariants.isAvailable, true),
          ),
        )
    : []

  return items.map((item) => {
    const product = productMap.get(item.productId)
    if (!product) {
      throw new AppError(422, 'PRODUCT_UNAVAILABLE', `Produk #${item.productId} tidak tersedia`)
    }

    const productGroups = groups.filter((g) => g.productId === product.id)

    // Setiap varian yang dipilih harus ada, tersedia, dan milik produk ini
    const selected = item.variantIds.map((id) => {
      const variant = variantRows.find((v) => v.id === id)
      const group = variant && productGroups.find((g) => g.id === variant.variantGroupId)
      if (!variant || !group) {
        throw new AppError(422, 'INVALID_VARIANT', `Varian tidak valid untuk ${product.name}`)
      }
      return { group, variant }
    })

    // Per grup: maksimal satu pilihan, dan grup wajib harus dipilih
    for (const group of productGroups) {
      const count = selected.filter((s) => s.group.id === group.id).length
      if (count > 1 || (group.isRequired && count === 0)) {
        throw new AppError(
          422,
          'INVALID_VARIANT',
          `Pilihan ${group.name} untuk ${product.name} tidak valid`,
        )
      }
    }

    const adjustment = selected.reduce((sum, s) => sum + s.variant.priceAdjustment, 0)

    return {
      productId: product.id,
      name: product.name,
      price: product.price,
      adjustment,
      variantSnapshot: selected.length
        ? Object.fromEntries(selected.map((s) => [s.group.name, s.variant.name]))
        : null,
      quantity: item.quantity,
      subtotal: (product.price + adjustment) * item.quantity,
    }
  })
}

export async function createOrder(input: CreateOrderInput) {
  // Semua validasi dan perhitungan selesai SEBELUM menulis apa pun
  const table = await findActiveTable(input.tableToken)
  const lines = await buildLines(input.items)
  const subtotal = lines.reduce((sum, l) => sum + l.subtotal, 0)

  return db.transaction(async (tx) => {
    const seq = await tx.execute(sql`select nextval('order_number_seq') as n`)
    const orderNumber = `ORD-${String(Number(seq.rows[0].n)).padStart(5, '0')}`

    const [order] = await tx
      .insert(orders)
      .values({
        orderNumber,
        tableId: table.id,
        tableNumberSnapshot: table.tableNumber,
        subtotal,
        total: subtotal,
        notes: input.notes ?? null,
      })
      .returning()

    await tx.insert(orderItems).values(
      lines.map((l) => ({
        orderId: order.id,
        productId: l.productId,
        productNameSnapshot: l.name,
        priceSnapshot: l.price,
        variantSnapshot: l.variantSnapshot,
        priceAdjustmentSnapshot: l.adjustment,
        quantity: l.quantity,
        subtotal: l.subtotal,
      })),
    )

    return {
      orderNumber: order.orderNumber,
      id: order.id,
      publicToken: order.publicToken,
      tableNumber: order.tableNumberSnapshot,
      status: order.status,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      total: order.total,
      items: lines.map((l) => ({
        name: l.name,
        variants: l.variantSnapshot,
        quantity: l.quantity,
        unitPrice: l.price + l.adjustment,
        subtotal: l.subtotal,
      })),
    }
  })
}