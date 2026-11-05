import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../app.js'
import { db, pool } from '../db/client.js'
import { users } from '../db/schema.js'
import { hashPassword } from '../services/auth.service.js'
import { createFakeGateway, resetDb, TEST_PASSWORD } from '../test/helpers.js'

let app: FastifyInstance

beforeAll(async () => {
  await resetDb()
  app = await buildApp({ gateway: createFakeGateway() })
  await app.ready()
})

afterAll(async () => {
  await app.close()
  await pool.end()
})

async function freshUser(email: string) {
  const [user] = await db
    .insert(users)
    .values({
      name: 'Uji Password',
      email,
      password: await hashPassword(TEST_PASSWORD),
      role: 'cashier',
    })
    .returning()
  return user
}

const login = (email: string, password: string = TEST_PASSWORD) =>
  app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } })

const cookieFrom = (res: { headers: Record<string, unknown> }) =>
  String(res.headers['set-cookie']).split(';')[0]

const me = (cookie: string) =>
  app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } })

const changePassword = (cookie: string | undefined, payload: object) =>
  app.inject({
    method: 'PATCH',
    url: '/api/auth/password',
    headers: cookie ? { cookie } : {},
    payload,
  })

describe('PATCH /api/auth/password', () => {
  it('401 tanpa login', async () => {
    const res = await changePassword(undefined, {
      currentPassword: TEST_PASSWORD,
      newPassword: 'password-baru-1',
    })
    expect(res.statusCode).toBe(401)
  })

  it('berhasil: password lama gagal, yang baru berhasil, sesi ini hidup, sesi lain mati', async () => {
    await freshUser('ganti1@test.local')
    const current = cookieFrom(await login('ganti1@test.local'))
    const other = cookieFrom(await login('ganti1@test.local'))

    const res = await changePassword(current, {
      currentPassword: TEST_PASSWORD,
      newPassword: 'password-baru-1',
    })
    expect(res.statusCode).toBe(204)

    expect((await login('ganti1@test.local', TEST_PASSWORD)).statusCode).toBe(401)
    expect((await login('ganti1@test.local', 'password-baru-1')).statusCode).toBe(200)
    expect((await me(current)).statusCode).toBe(200)
    expect((await me(other)).statusCode).toBe(401)
  })

  it('400 untuk password saat ini yang salah', async () => {
    await freshUser('ganti2@test.local')
    const cookie = cookieFrom(await login('ganti2@test.local'))

    const res = await changePassword(cookie, {
      currentPassword: 'bukan-password-saya',
      newPassword: 'password-baru-1',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('WRONG_PASSWORD')
    expect((await login('ganti2@test.local', TEST_PASSWORD)).statusCode).toBe(200)
  })

  it('400 untuk password baru yang terlalu pendek', async () => {
    await freshUser('ganti3@test.local')
    const cookie = cookieFrom(await login('ganti3@test.local'))

    const res = await changePassword(cookie, {
      currentPassword: TEST_PASSWORD,
      newPassword: 'pendek',
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('VALIDATION_ERROR')
  })

  it('400 kalau password baru sama dengan yang lama', async () => {
    await freshUser('ganti4@test.local')
    const cookie = cookieFrom(await login('ganti4@test.local'))

    const res = await changePassword(cookie, {
      currentPassword: TEST_PASSWORD,
      newPassword: TEST_PASSWORD,
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().error.code).toBe('SAME_PASSWORD')
  })
})