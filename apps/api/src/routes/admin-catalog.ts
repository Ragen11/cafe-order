import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getProduct,
  listCategories,
  listProducts,
  reorderCategories,
  replaceVariantGroups,
  updateCategory,
  updateProduct,
} from '../services/catalog.service.js'

const idParams = z.object({ id: z.coerce.number().int().positive() })

const nameSchema = (max: number) => z.string().trim().min(1).max(max)
const sortOrderSchema = z.number().int().min(0).max(100_000)
const priceSchema = z.number().int().min(1).max(10_000_000)
const descriptionSchema = z
  .string()
  .trim()
  .max(500)
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()

const hasDuplicates = (names: string[]) =>
  new Set(names.map((n) => n.toLowerCase())).size !== names.length

const atLeastOneField = (obj: object) => Object.keys(obj).length > 0

// ---------- Kategori ----------
const categoryCreateSchema = z.object({
  name: nameSchema(100),
  sortOrder: sortOrderSchema.optional(),
  isActive: z.boolean().default(true),
})

const categoryPatchSchema = z
  .object({
    name: nameSchema(100).optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(atLeastOneField, { message: 'Minimal satu field harus diisi' })

const reorderSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Id tidak boleh duplikat' }),
})

// ---------- Varian ----------
const variantSchema = z.object({
  name: nameSchema(100),
  priceAdjustment: z.number().int().min(0).max(10_000_000).default(0),
  isAvailable: z.boolean().default(true),
})

const variantGroupSchema = z
  .object({
    name: nameSchema(100),
    isRequired: z.boolean().default(true),
    variants: z.array(variantSchema).min(1).max(10),
  })
  .superRefine((group, ctx) => {
    if (hasDuplicates(group.variants.map((v) => v.name))) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants'],
        message: 'Nama varian dalam satu grup tidak boleh kembar',
      })
    }
    if (group.isRequired && !group.variants.some((v) => v.isAvailable)) {
      ctx.addIssue({
        code: 'custom',
        path: ['variants'],
        message: 'Grup wajib harus punya minimal satu varian yang tersedia',
      })
    }
  })

const variantGroupsSchema = z
  .array(variantGroupSchema)
  .max(5)
  .refine((groups) => !hasDuplicates(groups.map((g) => g.name)), {
    message: 'Nama grup varian tidak boleh kembar dalam satu produk',
  })

// ---------- Produk ----------
const productCreateSchema = z.object({
  categoryId: z.number().int().positive(),
  name: nameSchema(150),
  description: descriptionSchema,
  price: priceSchema,
  isAvailable: z.boolean().default(true),
  sortOrder: sortOrderSchema.optional(),
  variantGroups: variantGroupsSchema.default([]),
})

const productPatchSchema = z
  .object({
    categoryId: z.number().int().positive().optional(),
    name: nameSchema(150).optional(),
    description: descriptionSchema,
    price: priceSchema.optional(),
    isAvailable: z.boolean().optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .refine(atLeastOneField, { message: 'Minimal satu field harus diisi' })

const productListQuery = z.object({
  categoryId: z.coerce.number().int().positive().optional(),
})

export const adminCatalogRoutes: FastifyPluginAsync = async (app) => {
  // ----- Kategori -----
  app.get('/categories', async () => listCategories())

  app.post('/categories', async (request, reply) => {
    const input = categoryCreateSchema.parse(request.body)
    return reply.status(201).send(await createCategory(input))
  })

  app.put('/categories/order', async (request) => {
    const { ids } = reorderSchema.parse(request.body)
    return reorderCategories(ids)
  })

  app.patch('/categories/:id', async (request) => {
    const { id } = idParams.parse(request.params)
    const patch = categoryPatchSchema.parse(request.body)
    return updateCategory(id, patch)
  })

  app.delete('/categories/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params)
    await deleteCategory(id)
    return reply.status(204).send()
  })

  // ----- Produk -----
  app.get('/products', async (request) => {
    const { categoryId } = productListQuery.parse(request.query)
    return listProducts(categoryId)
  })

  app.get('/products/:id', async (request) => {
    const { id } = idParams.parse(request.params)
    return getProduct(id)
  })

  app.post('/products', async (request, reply) => {
    const input = productCreateSchema.parse(request.body)
    return reply.status(201).send(await createProduct(input))
  })

  app.patch('/products/:id', async (request) => {
    const { id } = idParams.parse(request.params)
    const patch = productPatchSchema.parse(request.body)
    return updateProduct(id, patch)
  })

  app.put('/products/:id/variant-groups', async (request) => {
    const { id } = idParams.parse(request.params)
    const { groups } = z.object({ groups: variantGroupsSchema }).parse(request.body)
    return replaceVariantGroups(id, groups)
  })

  app.delete('/products/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params)
    await deleteProduct(id)
    return reply.status(204).send()
  })
}