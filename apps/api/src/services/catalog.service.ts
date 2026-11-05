import { asc, count, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db/client.js'
import {
  categories,
  products,
  productVariantGroups,
  productVariants,
} from '../db/schema.js'
import { AppError, pgErrorCode } from '../errors.js'
import { imageUrls, removeImageFiles } from './product-images.service.js'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export type VariantGroupInput = {
  name: string
  isRequired: boolean
  variants: { name: string; priceAdjustment: number; isAvailable: boolean }[]
}

const FK_VIOLATION = '23503'

const categoryNotFound = () =>
  new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan')
const categoryMissing = () =>
  new AppError(422, 'CATEGORY_NOT_FOUND', 'Kategori yang dipilih tidak ada')
const productNotFound = () => new AppError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan')

// ---------- Kategori ----------

const categoryColumns = {
  id: categories.id,
  name: categories.name,
  sortOrder: categories.sortOrder,
  isActive: categories.isActive,
}

export async function listCategories() {
  const rows = await db
    .select({ ...categoryColumns, productCount: count(products.id) })
    .from(categories)
    .leftJoin(products, eq(products.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.sortOrder), asc(categories.id))

  return { categories: rows }
}

async function nextCategorySortOrder() {
  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${categories.sortOrder}), 0)`.mapWith(Number) })
    .from(categories)
  return row.max + 1
}

export async function createCategory(input: {
  name: string
  sortOrder?: number
  isActive: boolean
}) {
  const sortOrder = input.sortOrder ?? (await nextCategorySortOrder())
  const [category] = await db
    .insert(categories)
    .values({ name: input.name, sortOrder, isActive: input.isActive })
    .returning(categoryColumns)
  return { category }
}

export async function updateCategory(
  id: number,
  patch: { name?: string; sortOrder?: number; isActive?: boolean },
) {
  const [category] = await db
    .update(categories)
    .set(patch)
    .where(eq(categories.id, id))
    .returning(categoryColumns)
  if (!category) throw categoryNotFound()
  return { category }
}

export async function reorderCategories(ids: number[]) {
  await db.transaction(async (tx) => {
    const all = await tx.select({ id: categories.id }).from(categories)
    const existing = new Set(all.map((c) => c.id))

    // Daftar harus persis sama dengan isi database. Kalau tidak, layar admin sudah basi.
    if (existing.size !== ids.length || ids.some((id) => !existing.has(id))) {
      throw new AppError(
        409,
        'CATEGORY_LIST_CHANGED',
        'Daftar kategori sudah berubah, muat ulang halaman lalu coba lagi',
      )
    }

    for (const [index, id] of ids.entries()) {
      await tx
        .update(categories)
        .set({ sortOrder: index + 1 })
        .where(eq(categories.id, id))
    }
  })

  return listCategories()
}

export async function deleteCategory(id: number) {
  try {
    const [deleted] = await db
      .delete(categories)
      .where(eq(categories.id, id))
      .returning({ id: categories.id })
    if (!deleted) throw categoryNotFound()
  } catch (err) {
    if (err instanceof AppError) throw err
    if (pgErrorCode(err) === FK_VIOLATION) {
      throw new AppError(
        409,
        'CATEGORY_NOT_EMPTY',
        'Kategori masih memiliki produk. Pindahkan atau hapus produknya terlebih dahulu, atau nonaktifkan kategori ini',
      )
    }
    throw err
  }
}

// ---------- Produk ----------

const productColumns = {
  id: products.id,
  categoryId: products.categoryId,
  name: products.name,
  description: products.description,
  price: products.price,
  image: products.image,
  isAvailable: products.isAvailable,
  sortOrder: products.sortOrder,
}

// Melampirkan grup varian dan varian ke setiap produk dengan dua query saja
async function attachVariants<T extends { id: number; image: string | null }>(rows: T[]) {
  if (rows.length === 0) return []

  const groups = await db
    .select()
    .from(productVariantGroups)
    .where(inArray(productVariantGroups.productId, rows.map((r) => r.id)))
    .orderBy(asc(productVariantGroups.sortOrder), asc(productVariantGroups.id))

  const variants = groups.length
    ? await db
        .select()
        .from(productVariants)
        .where(inArray(productVariants.variantGroupId, groups.map((g) => g.id)))
        .orderBy(asc(productVariants.sortOrder), asc(productVariants.id))
    : []

  return rows.map((row) => ({
    ...row,
    ...imageUrls(row.image),
    variantGroups: groups
      .filter((g) => g.productId === row.id)
      .map((g) => ({
        id: g.id,
        name: g.name,
        isRequired: g.isRequired,
        sortOrder: g.sortOrder,
        variants: variants
          .filter((v) => v.variantGroupId === g.id)
          .map((v) => ({
            id: v.id,
            name: v.name,
            priceAdjustment: v.priceAdjustment,
            isAvailable: v.isAvailable,
            sortOrder: v.sortOrder,
          })),
      })),
  }))
}

export async function listProducts(categoryId?: number) {
  const rows = await db
    .select(productColumns)
    .from(products)
    .where(categoryId ? eq(products.categoryId, categoryId) : undefined)
    .orderBy(asc(products.categoryId), asc(products.sortOrder), asc(products.id))

  return { products: await attachVariants(rows) }
}

export async function getProduct(id: number) {
  const [row] = await db.select(productColumns).from(products).where(eq(products.id, id)).limit(1)
  if (!row) throw productNotFound()

  const [product] = await attachVariants([row])
  return { product }
}

async function nextProductSortOrder(categoryId: number) {
  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${products.sortOrder}), 0)`.mapWith(Number) })
    .from(products)
    .where(eq(products.categoryId, categoryId))
  return row.max + 1
}

async function insertVariantGroups(tx: Tx, productId: number, groups: VariantGroupInput[]) {
  for (const [groupIndex, group] of groups.entries()) {
    const [created] = await tx
      .insert(productVariantGroups)
      .values({
        productId,
        name: group.name,
        isRequired: group.isRequired,
        sortOrder: groupIndex + 1,
      })
      .returning({ id: productVariantGroups.id })

    await tx.insert(productVariants).values(
      group.variants.map((variant, variantIndex) => ({
        variantGroupId: created.id,
        name: variant.name,
        priceAdjustment: variant.priceAdjustment,
        isAvailable: variant.isAvailable,
        sortOrder: variantIndex + 1,
      })),
    )
  }
}

export async function createProduct(input: {
  categoryId: number
  name: string
  description?: string | null
  price: number
  isAvailable: boolean
  sortOrder?: number
  variantGroups: VariantGroupInput[]
}) {
  const sortOrder = input.sortOrder ?? (await nextProductSortOrder(input.categoryId))

  try {
    // Produk dan variannya tersimpan bersama, atau tidak sama sekali
    const id = await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          categoryId: input.categoryId,
          name: input.name,
          description: input.description ?? null,
          price: input.price,
          isAvailable: input.isAvailable,
          sortOrder,
        })
        .returning({ id: products.id })

      await insertVariantGroups(tx, product.id, input.variantGroups)
      return product.id
    })
    return await getProduct(id)
  } catch (err) {
    if (pgErrorCode(err) === FK_VIOLATION) throw categoryMissing()
    throw err
  }
}

export async function updateProduct(
  id: number,
  patch: {
    categoryId?: number
    name?: string
    description?: string | null
    price?: number
    isAvailable?: boolean
    sortOrder?: number
  },
) {
  try {
    const [updated] = await db
      .update(products)
      .set(patch)
      .where(eq(products.id, id))
      .returning({ id: products.id })
    if (!updated) throw productNotFound()
  } catch (err) {
    if (err instanceof AppError) throw err
    if (pgErrorCode(err) === FK_VIOLATION) throw categoryMissing()
    throw err
  }
  return getProduct(id)
}

export async function replaceVariantGroups(id: number, groups: VariantGroupInput[]) {
  await db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(eq(products.id, id))
      .for('update')
    if (!product) throw productNotFound()

    // Menghapus grup otomatis menghapus variannya (onDelete: cascade)
    await tx.delete(productVariantGroups).where(eq(productVariantGroups.productId, id))
    await insertVariantGroups(tx, id, groups)
  })
  return getProduct(id)
}

export async function deleteProduct(id: number) {
  const [deleted] = await db
    .delete(products)
    .where(eq(products.id, id))
    .returning({ id: products.id, image: products.image })
  if (!deleted) throw productNotFound()

  await removeImageFiles(deleted.image)
}