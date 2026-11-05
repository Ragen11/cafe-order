import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { eq } from 'drizzle-orm'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { sessions, users } from '../db/schema.js'
import { hashToken } from '../services/auth.service.js'
import {
  createFakeGateway,
  loginAs,
  resetDb,
  seedUsers,
  TEST_PASSWORD,
} from '../test/helpers.js'

let app: FastifyInstance
let seeded: Awaited<ReturnType<typeof seedUsers>>

beforeAll(async () => {
  await resetDb()
  seeded = await seedUsers()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

const login = (
  email: string,
  password: string = TEST_PASSWORD,
  headers: Record<string, string> = {},
) =>
  app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
    headers,
  })

const me = (cookie?: string) =>
  app.inject({ method: 'GET', url: '/api/auth/me', headers: cookie ? { cookie } : {} })

describe('POST /api/auth/login', () => {
  it('berhasil: cookie HttpOnly dan data user tanpa password', async () => {
    const res = await login('kasir@test.local')
    expect(res.statusCode).toBe(200)

    const setCookie = String(res.headers['set-cookie'])
    expect(setCookie).toMatch(/^session=[a-f0-9]{64}/)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('SameSite=Lax')
    expect(setCookie).toContain('Path=/')

    const body = res.json()
    expect(body.user).toMatchObject({ email: 'kasir@test.local', role: 'cashier' })
    expect(JSON.stringify(body)).not.toContain('password')
  })

  it('email tidak peka huruf besar-kecil', async () => {
    const res = await login('KASIR@Test.Local')
    expect(res.statusCode).toBe(200)
  })

  it('token di database disimpan sebagai hash, bukan token aslinya', async () => {
    const { token } = await loginAs(app, 'kasir@test.local')
    const rows = await db.select().from(sessions)

    expect(rows.some((r) => r.tokenHash === token)).toBe(false)
    expect(rows.some((r) => r.tokenHash === hashToken(token))).toBe(true)
  })

  it('401 dengan pesan yang sama untuk password salah dan email tidak dikenal', async () => {
    const wrongPassword = await login('kasir@test.local', 'password-salah')
    const unknownEmail = await login('tidak-ada@test.local')

    expect(wrongPassword.statusCode).toBe(401)
    expect(unknownEmail.statusCode).toBe(401)
    expect(wrongPassword.json()).toEqual(unknownEmail.json())
    expect(wrongPassword.json().error.code).toBe('INVALID_CREDENTIALS')
  })

  it('401 untuk akun yang dinonaktifkan', async () => {
    const res = await login('nonaktif@test.local')
    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('INVALID_CREDENTIALS')
  })

  it('400 untuk body yang tidak lengkap', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/login', payload: {} })
    expect(res.statusCode).toBe(400)
  })

  it('403 untuk request dari origin yang tidak terdaftar', async () => {
    const res = await login('kasir@test.local', TEST_PASSWORD, {
      origin: 'https://evil.example',
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().error.code).toBe('ORIGIN_NOT_ALLOWED')
  })

  it('origin yang terdaftar diterima', async () => {
    const res = await login('kasir@test.local', TEST_PASSWORD, {
      origin: 'http://localhost:5173',
    })
    expect(res.statusCode).toBe(200)
  })
})

describe('GET /api/auth/me', () => {
  it('401 tanpa cookie', async () => {
    const res = await me()
    expect(res.statusCode).toBe(401)
    expect(res.json().error.code).toBe('UNAUTHENTICATED')
  })

  it('401 untuk cookie yang tidak dikenal atau berformat salah', async () => {
    expect((await me(`session=${'a'.repeat(64)}`)).statusCode).toBe(401)
    expect((await me(`session=${'z'.repeat(64)}`)).statusCode).toBe(401)
  })

  it('menampilkan user untuk sesi yang valid', async () => {
    const { cookie } = await loginAs(app, 'admin@test.local')
    const res = await me(cookie)

    expect(res.statusCode).toBe(200)
    expect(res.json().user).toMatchObject({ email: 'admin@test.local', role: 'admin' })
  })

  it('401 untuk sesi yang sudah kedaluwarsa', async () => {
    const { token, cookie } = await loginAs(app, 'kasir@test.local')
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, hashToken(token)))

    expect((await me(cookie)).statusCode).toBe(401)
  })

  it('akun yang dinonaktifkan langsung kehilangan akses', async () => {
    const { cookie } = await loginAs(app, 'kasir@test.local')
    expect((await me(cookie)).statusCode).toBe(200)

    await db.update(users).set({ isActive: false }).where(eq(users.id, seeded.cashier.id))
    try {
      expect((await me(cookie)).statusCode).toBe(401)
    } finally {
      await db.update(users).set({ isActive: true }).where(eq(users.id, seeded.cashier.id))
    }
  })
})

describe('POST /api/auth/logout', () => {
  it('menghapus sesi dan membersihkan cookie', async () => {
    const { token, cookie } = await loginAs(app, 'kasir@test.local')

    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie },
    })
    expect(res.statusCode).toBe(204)
    expect(String(res.headers['set-cookie'])).toContain('session=;')

    expect((await me(cookie)).statusCode).toBe(401)
    const rows = await db.select().from(sessions)
    expect(rows.some((r) => r.tokenHash === hashToken(token))).toBe(false)
  })

  it('tetap 204 walau tidak ada cookie', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout' })
    expect(res.statusCode).toBe(204)
  })
})