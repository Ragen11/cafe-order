import { and, asc, eq } from 'drizzle-orm'
import { db } from '../db/client.js'
import { sessions, users } from '../db/schema.js'
import { AppError, pgErrorCode } from '../errors.js'
import { hashPassword } from './auth.service.js'

const UNIQUE_VIOLATION = '23505'

const cashierColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  isActive: users.isActive,
  createdAt: users.createdAt,
}

// Semua perubahan dibatasi pada akun berperan kasir, jadi akun admin tidak bisa tersentuh
const isCashier = (id: number) => and(eq(users.id, id), eq(users.role, 'cashier'))

const notFound = () => new AppError(404, 'CASHIER_NOT_FOUND', 'Akun kasir tidak ditemukan')
const emailTaken = () => new AppError(409, 'EMAIL_TAKEN', 'Email sudah dipakai akun lain')

export async function listCashiers() {
  const rows = await db
    .select(cashierColumns)
    .from(users)
    .where(eq(users.role, 'cashier'))
    .orderBy(asc(users.id))
  return { cashiers: rows }
}

export async function createCashier(input: { name: string; email: string; password: string }) {
  try {
    const [cashier] = await db
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        password: await hashPassword(input.password),
        role: 'cashier',
      })
      .returning(cashierColumns)
    return { cashier }
  } catch (err) {
    if (pgErrorCode(err) === UNIQUE_VIOLATION) throw emailTaken()
    throw err
  }
}

export async function updateCashier(
  id: number,
  patch: { name?: string; email?: string; isActive?: boolean },
) {
  try {
    const [cashier] = await db
      .update(users)
      .set(patch)
      .where(isCashier(id))
      .returning(cashierColumns)
    if (!cashier) throw notFound()

    // Dinonaktifkan: kasir yang sedang login langsung keluar
    if (patch.isActive === false) {
      await db.delete(sessions).where(eq(sessions.userId, id))
    }
    return { cashier }
  } catch (err) {
    if (err instanceof AppError) throw err
    if (pgErrorCode(err) === UNIQUE_VIOLATION) throw emailTaken()
    throw err
  }
}

export async function resetCashierPassword(id: number, password: string) {
  const hash = await hashPassword(password)
  const [updated] = await db
    .update(users)
    .set({ password: hash })
    .where(isCashier(id))
    .returning({ id: users.id })
  if (!updated) throw notFound()

  await db.delete(sessions).where(eq(sessions.userId, id))
}