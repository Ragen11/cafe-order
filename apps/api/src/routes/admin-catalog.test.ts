import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app.js'
import { pool } from '../db/client.js'
import {
  createFakeGateway,
  createTestOrder,
  loginAs,
  resetDb,
  seedFixtures,
  seedUsers,
  type Fixtures,
} from '../test/helpers.js'

let app: FastifyInstance
let fx: Fixtures
let adminCookie: string
let cashierCookie: string

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  await seedUsers()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
  adminCookie = (await loginAs(app, 'admin@test.local')).cookie
  cashierCookie = (await loginAs(app, 'kasir@test.local')).cookie
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

const api = (method: Method, url: string, payload?: object, cookie: string = adminCookie) =>
  app.inject({ method, url: `/api/admin${url}`, headers: { cookie }, payload })

async function newCategory(name: string, extra: object = {}) {
  const res = await api('POST', '/categories', { name, ...extra })
  expect(res.statusCode).toBe(201)
  return res.json().category
}

async function newProduct(categoryId: number, extra: object = {}) {
  const res = await api('POST', '/products', {
    categoryId,
    name: 'Produk Uji',
    price: 15000,
    ...extra,
  })
  expect(res.statusCode).toBe(201)
  return res.json().product
}

async function menuNames() {
  const res = await app.inject({ method: 'GET', url: '/api/menu' })
  return res.json().categories.flatMap((c: any) => c.products.map((p: any) => p.name))
}

const placeOrder = (items: object[]) =>
  app.inject({
    method: 'POST',
    url: '/api/orders',
    payload: { tableToken: fx.table.token, items },
  })

describe('akses', () => {
  it('401 tanpa login', async () => {
    const endpoints = [
      ['GET', '/api/admin/categories'],
      ['POST', '/api/admin/categories'],
      ['GET', '/api/admin/products'],
      ['DELETE', '/api/admin/products/1'],
    ] as const

    for (const [method, url] of endpoints) {
      const res = await app.inject({ method, url })
      expect(res.statusCode).toBe(401)
    }
  })

  it('403 untuk kasir', async () => {
    const list = await api('GET', '/categories', undefined, cashierCookie)
    expect(list.statusCode).toBe(403)
    expect(list.json().error.code).toBe('FORBIDDEN')

    const create = await api('POST', '/categories', { name: 'Tidak Boleh' }, cashierCookie)
    expect(create.statusCode).toBe(403)
  })
})

describe('kategori', () => {
  it('membuat kategori: nama dirapikan, urutan otomatis di paling akhir', async () => {
    const first = await api('POST', '/categories', { name: '  Urut A  ' })
    expect(first.statusCode).toBe(201)
    const second = await api('POST', '/categories', { name: 'Urut B' })

    const a = first.json().category
    const b = second.json().category
    expect(a).toMatchObject({ name: 'Urut A', isActive: true })
    expect(b.sortOrder).toBeGreaterThan(a.sortOrder)
  })

  it('400 untuk nama kosong', async () => {
    const res = await api('POST', '/categories', { name: '   ' })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('VALIDATION_ERROR')
  })

  it('daftar memuat kategori nonaktif beserta jumlah produknya', async () => {
    const category = await newCategory('Daftar Uji', { isActive: false })
    await newProduct(category.id, { name: 'Daftar Produk 1' })
    await newProduct(category.id, { name: 'Daftar Produk 2' })

    const list = (await api('GET', '/categories')).json().categories
    const found = list.find((c: any) => c.id === category.id)
    expect(found).toMatchObject({ isActive: false, productCount: 2 })
  })

  it('mengubah nama dan status aktif', async () => {
    const category = await newCategory('Nama Lama')
    const res = await api('PATCH', `/categories/${category.id}`, {
      name: 'Nama Baru',
      isActive: false,
    })

    expect(res.statusCode).toBe(200)
    expect(res.json().category).toMatchObject({ name: 'Nama Baru', isActive: false })
  })

  it('400 untuk perubahan tanpa isi, 404 untuk id yang tidak ada, 400 untuk id bukan angka', async () => {
    const category = await newCategory('Patch Uji')
    expect((await api('PATCH', `/categories/${category.id}`, {})).statusCode).toBe(400)
    expect((await api('PATCH', '/categories/999999', { name: 'X' })).statusCode).toBe(404)
    expect((await api('PATCH', '/categories/abc', { name: 'X' })).statusCode).toBe(400)
  })

  it('mengatur ulang urutan kategori', async () => {
    await newCategory('Urutan 1')
    await newCategory('Urutan 2')

    const before = (await api('GET', '/categories')).json().categories.map((c: any) => c.id)
    const reversed = [...before].reverse()

    const res = await api('PUT', '/categories/order', { ids: reversed })
    expect(res.statusCode).toBe(200)
    expect(res.json().categories.map((c: any) => c.id)).toEqual(reversed)
  })

  it('409 kalau daftar urutan tidak lengkap atau memuat id asing', async () => {
    const all = (await api('GET', '/categories')).json().categories.map((c: any) => c.id)

    const missingOne = await api('PUT', '/categories/order', { ids: all.slice(1) })
    expect(missingOne.statusCode).toBe(409)
    expect(missingOne.json().error.code).toBe('CATEGORY_LIST_CHANGED')

    const foreign = await api('PUT', '/categories/order', { ids: [...all, 999999] })
    expect(foreign.statusCode).toBe(409)
  })

  it('400 kalau urutan memuat id ganda', async () => {
    const res = await api('PUT', '/categories/order', { ids: [1, 1] })
    expect(res.statusCode).toBe(400)
  })

  it('menghapus kategori yang kosong', async () => {
    const category = await newCategory('Akan Dihapus')
    const res = await api('DELETE', `/categories/${category.id}`)
    expect(res.statusCode).toBe(204)

    const list = (await api('GET', '/categories')).json().categories
    expect(list.some((c: any) => c.id === category.id)).toBe(false)
  })

  it('409 menghapus kategori yang masih punya produk, dan bisa setelah produknya dihapus', async () => {
    const category = await newCategory('Tidak Kosong')
    const product = await newProduct(category.id)

    const blocked = await api('DELETE', `/categories/${category.id}`)
    expect(blocked.statusCode).toBe(409)
    expect(blocked.json().error.code).toBe('CATEGORY_NOT_EMPTY')

    await api('DELETE', `/products/${product.id}`)
    expect((await api('DELETE', `/categories/${category.id}`)).statusCode).toBe(204)
  })

  it('404 menghapus kategori yang tidak ada', async () => {
    const res = await api('DELETE', '/categories/999999')
    expect(res.statusCode).toBe(404)
  })

  it('kategori yang dinonaktifkan hilang dari menu customer', async () => {
    const category = await newCategory('Menu Uji')
    await newProduct(category.id, { name: 'Produk Menu Uji' })
    expect(await menuNames()).toContain('Produk Menu Uji')

    await api('PATCH', `/categories/${category.id}`, { isActive: false })
    expect(await menuNames()).not.toContain('Produk Menu Uji')
  })
})

describe('produk', () => {
  it('membuat produk dengan varian: tampil di menu dan bisa dipesan dengan harga benar', async () => {
    const category = await newCategory('Produk Uji A')
    const product = await newProduct(category.id, {
      name: 'Teh Uji',
      price: 10000,
      variantGroups: [
        { name: 'Ukuran', variants: [{ name: 'S' }, { name: 'L', priceAdjustment: 3000 }] },
      ],
    })

    const variants = product.variantGroups[0].variants
    expect(variants.map((v: any) => v.name)).toEqual(['S', 'L'])
    expect(await menuNames()).toContain('Teh Uji')

    const order = await createTestOrder(app, fx, [
      { productId: product.id, variantIds: [variants[1].id], quantity: 2 },
    ])
    expect(order.total).toBe(26000) // (10000 + 3000) x 2
  })

  it.each([0, -1, 1.5])('400 untuk harga %s', async (price) => {
    const category = await newCategory(`Harga ${price}`)
    const res = await api('POST', '/products', { categoryId: category.id, name: 'X', price })
    expect(res.statusCode).toBe(400)
  })

  it('422 untuk kategori yang tidak ada', async () => {
    const res = await api('POST', '/products', { categoryId: 999999, name: 'X', price: 1000 })
    expect(res.statusCode).toBe(422)
    expect(res.json().error.code).toBe('CATEGORY_NOT_FOUND')
  })

  it('400 untuk nama grup varian yang kembar', async () => {
    const category = await newCategory('Grup Kembar')
    const res = await api('POST', '/products', {
      categoryId: category.id,
      name: 'X',
      price: 1000,
      variantGroups: [
        { name: 'Ukuran', variants: [{ name: 'S' }] },
        { name: 'ukuran', variants: [{ name: 'L' }] },
      ],
    })
    expect(res.statusCode).toBe(400)
  })

  it('400 untuk grup wajib yang tidak punya varian tersedia', async () => {
    const category = await newCategory('Grup Kosong')
    const res = await api('POST', '/products', {
      categoryId: category.id,
      name: 'X',
      price: 1000,
      variantGroups: [
        { name: 'Suhu', isRequired: true, variants: [{ name: 'Hot', isAvailable: false }] },
      ],
    })
    expect(res.statusCode).toBe(400)
  })

  it('mengubah harga tidak mengubah id varian', async () => {
    const category = await newCategory('Ubah Harga')
    const product = await newProduct(category.id, {
      variantGroups: [{ name: 'Ukuran', variants: [{ name: 'S' }, { name: 'L' }] }],
    })
    const idsBefore = product.variantGroups[0].variants.map((v: any) => v.id)

    const res = await api('PATCH', `/products/${product.id}`, { price: 20000 })
    expect(res.statusCode).toBe(200)
    expect(res.json().product.price).toBe(20000)

    const after = (await api('GET', `/products/${product.id}`)).json().product
    expect(after.variantGroups[0].variants.map((v: any) => v.id)).toEqual(idsBefore)
  })

  it('tombol cepat ketersediaan: produk hilang dari menu dan tidak bisa dipesan', async () => {
    const category = await newCategory('Toggle')
    const product = await newProduct(category.id, { name: 'Produk Toggle' })
    expect(await menuNames()).toContain('Produk Toggle')

    await api('PATCH', `/products/${product.id}`, { isAvailable: false })
    expect(await menuNames()).not.toContain('Produk Toggle')

    const order = await placeOrder([{ productId: product.id, quantity: 1 }])
    expect(order.statusCode).toBe(422)
    expect(order.json().error.code).toBe('PRODUCT_UNAVAILABLE')

    await api('PATCH', `/products/${product.id}`, { isAvailable: true })
    expect(await menuNames()).toContain('Produk Toggle')
  })

  it('mengganti grup varian: yang lama hilang dan id lamanya tidak lagi valid', async () => {
    const category = await newCategory('Ganti Varian')
    const product = await newProduct(category.id, {
      variantGroups: [{ name: 'Ukuran', variants: [{ name: 'S' }, { name: 'L' }] }],
    })
    const oldVariantId = product.variantGroups[0].variants[0].id

    const res = await api('PUT', `/products/${product.id}/variant-groups`, {
      groups: [{ name: 'Suhu', variants: [{ name: 'Hot' }, { name: 'Ice' }] }],
    })
    expect(res.statusCode).toBe(200)

    const groups = res.json().product.variantGroups
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('Suhu')
    expect(groups[0].variants.map((v: any) => v.name)).toEqual(['Hot', 'Ice'])

    const order = await placeOrder([
      { productId: product.id, variantIds: [oldVariantId], quantity: 1 },
    ])
    expect(order.statusCode).toBe(422)
  })

  it('mengganti dengan daftar kosong menghapus semua grup varian', async () => {
    const category = await newCategory('Hapus Varian')
    const product = await newProduct(category.id, {
      variantGroups: [{ name: 'Ukuran', variants: [{ name: 'S' }] }],
    })

    const res = await api('PUT', `/products/${product.id}/variant-groups`, { groups: [] })
    expect(res.statusCode).toBe(200)
    expect(res.json().product.variantGroups).toEqual([])
  })

  it('menghapus produk tidak merusak riwayat order', async () => {
    const category = await newCategory('Hapus Produk')
    const product = await newProduct(category.id, { name: 'Akan Dihapus', price: 12000 })
    const order = await createTestOrder(app, fx, [{ productId: product.id, quantity: 2 }])

    const del = await api('DELETE', `/products/${product.id}`)
    expect(del.statusCode).toBe(204)

    const status = (
      await app.inject({ method: 'GET', url: `/api/orders/${order.publicToken}` })
    ).json()
    expect(status.items[0].name).toBe('Akan Dihapus')
    expect(status.total).toBe(24000)
  })

  it('404 untuk produk yang tidak ada', async () => {
    expect((await api('GET', '/products/999999')).statusCode).toBe(404)
    expect((await api('PATCH', '/products/999999', { price: 1000 })).statusCode).toBe(404)
    expect((await api('DELETE', '/products/999999')).statusCode).toBe(404)
    expect(
      (await api('PUT', '/products/999999/variant-groups', { groups: [] })).statusCode,
    ).toBe(404)
  })

  it('daftar produk bisa difilter per kategori', async () => {
    const category = await newCategory('Filter')
    await newProduct(category.id, { name: 'Satu' })
    await newProduct(category.id, { name: 'Dua' })

    const res = await api('GET', `/products?categoryId=${category.id}`)
    expect(res.statusCode).toBe(200)
    expect(res.json().products.map((p: any) => p.name)).toEqual(['Satu', 'Dua'])
  })
})