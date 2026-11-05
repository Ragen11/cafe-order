import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { cafeTables } from '../db/schema.js'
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

async function tokenOf(id: number) {
  const [row] = await db
    .select({ token: cafeTables.token })
    .from(cafeTables)
    .where(eq(cafeTables.id, id))
  return row.token
}

// Pencarian meja versi customer: dipakai untuk membuktikan token berlaku atau tidak
const publicLookup = (token: string) =>
  app.inject({ method: 'GET', url: `/api/tables/${token}` })

async function newTable(tableNumber: string) {
  const res = await api('POST', '/tables', { tableNumber })
  expect(res.statusCode).toBe(201)
  return res.json().table
}

describe('akses', () => {
  it('401 tanpa login', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/tables' })
    expect(res.statusCode).toBe(401)
  })

  it('403 untuk kasir', async () => {
    const list = await api('GET', '/tables', undefined, cashierCookie)
    expect(list.statusCode).toBe(403)

    const create = await api('POST', '/tables', { tableNumber: 'X1' }, cashierCookie)
    expect(create.statusCode).toBe(403)
  })
})

describe('daftar dan pembuatan meja', () => {
  it('daftar memuat meja aktif dan nonaktif beserta alamat QR-nya', async () => {
    const res = await api('GET', '/tables')
    expect(res.statusCode).toBe(200)

    const tables = res.json().tables
    expect(tables.map((t: any) => t.tableNumber)).toEqual(expect.arrayContaining(['01', '02']))
    expect(tables.find((t: any) => t.tableNumber === '02').isActive).toBe(false)
    expect(tables[0].orderUrl).toMatch(/\/t\/[a-f0-9]{64}$/)
  })

  it('membuat meja: nomor dirapikan jadi huruf besar, token acak dibuat otomatis', async () => {
    const res = await api('POST', '/tables', { tableNumber: '  a1 ' })
    expect(res.statusCode).toBe(201)

    const table = res.json().table
    expect(table).toMatchObject({ tableNumber: 'A1', isActive: true })

    const token = await tokenOf(table.id)
    expect(token).toMatch(/^[a-f0-9]{64}$/)
    expect(table.orderUrl.endsWith(`/t/${token}`)).toBe(true)
    expect((await publicLookup(token)).statusCode).toBe(200)
  })

  it('409 untuk nomor meja yang kembar, tanpa peduli huruf besar-kecil', async () => {
    await newTable('DUP1')
    const res = await api('POST', '/tables', { tableNumber: 'dup1' })

    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe('TABLE_NUMBER_TAKEN')
  })

  it.each(['', '   ', '!!', 'MEJA-SEPULUH-X'])('400 untuk nomor meja %j', async (tableNumber) => {
    const res = await api('POST', '/tables', { tableNumber })
    expect(res.statusCode).toBe(400)
  })
})

describe('mengubah meja', () => {
  it('mengubah nomor dan menonaktifkan; meja nonaktif tidak bisa dipakai customer', async () => {
    const table = await newTable('PATCH1')
    const token = await tokenOf(table.id)

    const res = await api('PATCH', `/tables/${table.id}`, { tableNumber: 'patch2', isActive: false })
    expect(res.statusCode).toBe(200)
    expect(res.json().table).toMatchObject({ tableNumber: 'PATCH2', isActive: false })
    expect((await publicLookup(token)).statusCode).toBe(404)

    await api('PATCH', `/tables/${table.id}`, { isActive: true })
    expect((await publicLookup(token)).statusCode).toBe(200)
  })

  it('409 saat mengubah ke nomor yang sudah dipakai', async () => {
    await newTable('TAKEN1')
    const other = await newTable('TAKEN2')

    const res = await api('PATCH', `/tables/${other.id}`, { tableNumber: 'taken1' })
    expect(res.statusCode).toBe(409)
  })

  it('400 untuk perubahan kosong, 404 untuk id yang tidak ada', async () => {
    const table = await newTable('PATCH3')
    expect((await api('PATCH', `/tables/${table.id}`, {})).statusCode).toBe(400)
    expect((await api('PATCH', '/tables/999999', { isActive: false })).statusCode).toBe(404)
  })
})

describe('regenerate token dan QR', () => {
  it('regenerate: QR lama tidak berlaku, QR baru berlaku', async () => {
    const table = await newTable('REGEN')
    const oldToken = await tokenOf(table.id)
    const oldQr = (await api('GET', `/tables/${table.id}/qr`)).rawPayload

    const res = await api('POST', `/tables/${table.id}/regenerate-token`)
    expect(res.statusCode).toBe(200)

    const newToken = await tokenOf(table.id)
    expect(newToken).not.toBe(oldToken)
    expect(newToken).toMatch(/^[a-f0-9]{64}$/)
    expect(res.json().table.orderUrl.endsWith(`/t/${newToken}`)).toBe(true)

    expect((await publicLookup(oldToken)).statusCode).toBe(404)
    expect((await publicLookup(newToken)).statusCode).toBe(200)

    const newQr = (await api('GET', `/tables/${table.id}/qr`)).rawPayload
    expect(newQr.equals(oldQr)).toBe(false)
  })

  it('404 regenerate untuk meja yang tidak ada', async () => {
    const res = await api('POST', '/tables/999999/regenerate-token')
    expect(res.statusCode).toBe(404)
  })

  it('QR berupa gambar PNG yang valid', async () => {
    const table = await newTable('QR1')
    const res = await api('GET', `/tables/${table.id}/qr`)

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('image/png')
    expect(res.rawPayload.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true)
    expect(res.headers['content-disposition']).toBeUndefined()
  })

  it('?download=1 menambahkan nama file', async () => {
    const table = await newTable('QR2')
    const res = await api('GET', `/tables/${table.id}/qr?download=1`)

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-disposition']).toBe('attachment; filename="meja-QR2.png"')
  })

  it('404 QR untuk meja yang tidak ada', async () => {
    const res = await api('GET', '/tables/999999/qr')
    expect(res.statusCode).toBe(404)
  })
})

describe('menghapus meja', () => {
  it('menghapus meja yang belum punya order', async () => {
    const table = await newTable('HAPUS1')
    const token = await tokenOf(table.id)

    expect((await api('DELETE', `/tables/${table.id}`)).statusCode).toBe(204)
    expect((await publicLookup(token)).statusCode).toBe(404)
  })

  it('409 menghapus meja yang punya riwayat order', async () => {
    await createTestOrder(app, fx) // memakai meja 01 dari fixture

    const res = await api('DELETE', `/tables/${fx.table.id}`)
    expect(res.statusCode).toBe(409)
    expect(res.json().error.code).toBe('TABLE_HAS_ORDERS')
    expect((await publicLookup(fx.table.token)).statusCode).toBe(200)
  })

  it('404 menghapus meja yang tidak ada', async () => {
    expect((await api('DELETE', '/tables/999999')).statusCode).toBe(404)
  })
})