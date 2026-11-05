import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { sessions, users } from '../db/schema.js'
import {
  createFakeGateway,
  loginAs,
  resetDb,
  seedUsers,
  TEST_PASSWORD,
} from '../test/helpers.js'

let app: FastifyInstance
let seeded: Awaited<ReturnType<typeof seedUsers>>
let adminCookie: string
let cashierCookie: string

const NEW_PASSWORD = 'password-baru-1'

beforeAll(async () => {
  await resetDb()
  seeded = await seedUsers()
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

const login = (email: string, password: string = TEST_PASSWORD) =>
  app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } })

const me = (cookie: string) =>
  app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } })

const cookieFrom = (res: { headers: Record<string, unknown> }) =>
  String(res.headers['set-cookie']).split(';')[0]

async function newCashier(email: string) {
  const res = await api('POST', '/cashiers', {
    name: 'Kasir Baru',
    email,
    password: NEW_PASSWORD,
  })
  expect(res.statusCode).toBe(201)
  return res.json().cashier
}

describe('akses', () => {
  it('401 tanpa login', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/admin/cashiers' })
    expect(res.statusCode).toBe(401)
  })

  it('403 untuk kasir', async () => {
    const list = await api('GET', '/cashiers', undefined, cashierCookie)
    expect(list.statusCode).toBe(403)

    const create = await api(
      'POST',
      '/cashiers',
      { name: 'X', email: 'x@test.local', password: NEW_PASSWORD },
      cashierCookie,
    )
    expect(create.statusCode).toBe(403)
  })
})

describe('daftar dan pembuatan', () => {
  it('daftar hanya memuat kasir, tanpa data password', async () => {
    const res = await api('GET', '/cashiers')
    expect(res.statusCode).toBe(200)

    const emails = res.json().cashiers.map((c: any) => c.email)
    expect(emails).toContain('kasir@test.local')
    expect(emails).toContain('nonaktif@test.local')
    expect(emails).not.toContain('admin@test.local')
    expect(res.body).not.toContain('password')
  })

  it('membuat kasir: email dirapikan, password disimpan sebagai hash, bisa langsung login', async () => {
    const cashier = await newCashier('  Baru1@Test.Local ')
    expect(cashier).toMatchObject({
      name: 'Kasir Baru',
      email: 'baru1@test.local',
      isActive: true,
    })
    expect(cashier.password).toBeUndefined()

    const [row] = await db.select().from(users).where(eq(users.id, cashier.id))
    expect(row.role).toBe('cashier')
    expect(row.password).toMatch(/^\$2[aby]\$/)

    expect((await login('baru1@test.local', NEW_PASSWORD)).statusCode).toBe(200)
  })

  it('409 untuk email yang sudah dipakai, termasuk email admin', async () => {
    await newCashier('dup@test.local')

    const sameCashier = await api('POST', '/cashiers', {
      name: 'X',
      email: 'DUP@test.local',
      password: NEW_PASSWORD,
    })
    expect(sameCashier.statusCode).toBe(409)
    expect(sameCashier.json().error.code).toBe('EMAIL_TAKEN')

    const sameAsAdmin = await api('POST', '/cashiers', {
      name: 'X',
      email: 'admin@test.local',
      password: NEW_PASSWORD,
    })
    expect(sameAsAdmin.statusCode).toBe(409)
  })

  it('400 untuk input yang tidak valid', async () => {
    const cases = [
      { name: 'X', email: 'bukan-email', password: NEW_PASSWORD },
      { name: 'X', email: 'a@test.local', password: 'pendek' },
      { name: 'X', email: 'a@test.local', password: 'a'.repeat(73) },
      { name: '', email: 'a@test.local', password: NEW_PASSWORD },
    ]

    for (const payload of cases) {
      const res = await api('POST', '/cashiers', payload)
      expect(res.statusCode).toBe(400)
    }
  })
})

describe('mengubah kasir', () => {
  it('mengubah nama dan email', async () => {
    const cashier = await newCashier('ubah@test.local')
    const res = await api('PATCH', `/cashiers/${cashier.id}`, {
      name: 'Nama Baru',
      email: 'ubah2@test.local',
    })

    expect(res.statusCode).toBe(200)
    expect(res.json().cashier).toMatchObject({ name: 'Nama Baru', email: 'ubah2@test.local' })
    expect((await login('ubah2@test.local', NEW_PASSWORD)).statusCode).toBe(200)
    expect((await login('ubah@test.local', NEW_PASSWORD)).statusCode).toBe(401)
  })

  it('409 saat mengganti email ke yang sudah dipakai', async () => {
    const cashier = await newCashier('ganti@test.local')
    const res = await api('PATCH', `/cashiers/${cashier.id}`, { email: 'admin@test.local' })
    expect(res.statusCode).toBe(409)
  })

  it('menonaktifkan: sesi aktif langsung mati dan tidak bisa login, bisa diaktifkan lagi', async () => {
    const cashier = await newCashier('nonaktifkan@test.local')
    const cookie = cookieFrom(await login(cashier.email, NEW_PASSWORD))
    expect((await me(cookie)).statusCode).toBe(200)

    const res = await api('PATCH', `/cashiers/${cashier.id}`, { isActive: false })
    expect(res.statusCode).toBe(200)

    expect((await me(cookie)).statusCode).toBe(401)
    expect((await login(cashier.email, NEW_PASSWORD)).statusCode).toBe(401)
    const remaining = await db.select().from(sessions).where(eq(sessions.userId, cashier.id))
    expect(remaining).toHaveLength(0)

    await api('PATCH', `/cashiers/${cashier.id}`, { isActive: true })
    expect((await login(cashier.email, NEW_PASSWORD)).statusCode).toBe(200)
  })

  it('akun admin tidak bisa disentuh lewat endpoint kasir', async () => {
    const patch = await api('PATCH', `/cashiers/${seeded.admin.id}`, { name: 'Diubah' })
    expect(patch.statusCode).toBe(404)

    const reset = await api('POST', `/cashiers/${seeded.admin.id}/reset-password`, {
      password: NEW_PASSWORD,
    })
    expect(reset.statusCode).toBe(404)

    expect((await login('admin@test.local')).statusCode).toBe(200)
  })

  it('400 untuk perubahan kosong, 404 untuk id yang tidak ada', async () => {
    const cashier = await newCashier('kosong@test.local')
    expect((await api('PATCH', `/cashiers/${cashier.id}`, {})).statusCode).toBe(400)
    expect((await api('PATCH', '/cashiers/999999', { name: 'X' })).statusCode).toBe(404)
  })
})

describe('reset password', () => {
  it('password lama tidak berlaku, yang baru berlaku, dan sesi lama dicabut', async () => {
    const cashier = await newCashier('reset@test.local')
    const cookie = cookieFrom(await login(cashier.email, NEW_PASSWORD))

    const res = await api('POST', `/cashiers/${cashier.id}/reset-password`, {
      password: 'password-reset-2',
    })
    expect(res.statusCode).toBe(204)

    expect((await me(cookie)).statusCode).toBe(401)
    expect((await login(cashier.email, NEW_PASSWORD)).statusCode).toBe(401)
    expect((await login(cashier.email, 'password-reset-2')).statusCode).toBe(200)
  })

  it('400 untuk password yang lemah, 404 untuk id yang tidak ada', async () => {
    const cashier = await newCashier('lemah@test.local')
    const weak = await api('POST', `/cashiers/${cashier.id}/reset-password`, { password: 'pendek' })
    expect(weak.statusCode).toBe(400)

    const unknown = await api('POST', '/cashiers/999999/reset-password', { password: NEW_PASSWORD })
    expect(unknown.statusCode).toBe(404)
  })
})