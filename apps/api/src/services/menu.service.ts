import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '../db/client.js'
import {
  categories,
  products,
  productVariantGroups,
  productVariants,
} from '../db/schema.js'
import { imageUrls } from './product-images.service.js'

export async function getMenu() {
  const cats = await db
    .select()
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.id))

  if (cats.length === 0) return { categories: [] }

  const prods = await db
    .select()
    .from(products)
    .where(inArray(products.categoryId, cats.map((c) => c.id)))
    .orderBy(asc(products.sortOrder), asc(products.id))

  const productIds = prods.map((p) => p.id)
  const groups = productIds.length
    ? await db
        .select()
        .from(productVariantGroups)
        .where(inArray(productVariantGroups.productId, productIds))
        .orderBy(asc(productVariantGroups.sortOrder), asc(productVariantGroups.id))
    : []

  const groupIds = groups.map((g) => g.id)
  const variants = groupIds.length
    ? await db
        .select()
        .from(productVariants)
        .where(
          and(
            inArray(productVariants.variantGroupId, groupIds),
            eq(productVariants.isAvailable, true),
          ),
        )
        .orderBy(asc(productVariants.sortOrder), asc(productVariants.id))
    : []

  return {
    categories: cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        products: prods
          .filter((p) => p.categoryId === c.id)
          .map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            price: p.price,
            isAvailable: p.isAvailable,
            ...imageUrls(p.image),
            variantGroups: groups
              .filter((g) => g.productId === p.id)
              .map((g) => ({
                id: g.id,
                name: g.name,
                isRequired: g.isRequired,
                variants: variants
                  .filter((v) => v.variantGroupId === g.id)
                  .map((v) => ({
                    id: v.id,
                    name: v.name,
                    priceAdjustment: v.priceAdjustment,
                  })),
              })),
          })),
      }))
      .filter((c) => c.products.length > 0),
  }
}