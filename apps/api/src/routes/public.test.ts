import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app.js'
import { pool } from '../db/client.js'
import { resetDb, seedFixtures, type Fixtures } from '../test/helpers.js'

let app: FastifyInstance
let fx: Fixtures

beforeAll(async () => {
  await resetDb()
  fx = await seedFixtures()
  app = await buildApp()
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

describe('GET /api/tables/:token', () => {
  it('mengembalikan nomor meja untuk token yang valid', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tables/${fx.table.token}` })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ tableNumber: '01' })
  })

  it('404 untuk meja yang nonaktif', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tables/${fx.inactiveTable.token}` })
    expect(res.statusCode).toBe(404)
  })

  it('404 untuk token 64 karakter yang tidak ada', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tables/${'a'.repeat(64)}` })
    expect(res.statusCode).toBe(404)
  })

  it('404 untuk token dengan format salah', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tables/abc' })
    expect(res.statusCode).toBe(404)
  })
})

describe('GET /api/menu', () => {
  it('mengembalikan produk tersedia lengkap dengan varian', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/menu' })
    expect(res.statusCode).toBe(200)

    const body = res.json()
    const allProducts = body.categories.flatMap((c: any) => c.products)
    const names = allProducts.map((p: any) => p.name)

    expect(names).toContain('Kopi Susu')
    expect(names).toContain('Americano')
    expect(names).not.toContain('Habis')

    const kopiSusu = allProducts.find((p: any) => p.name === 'Kopi Susu')
    expect(kopiSusu.variantGroups).toHaveLength(2)
  })
})