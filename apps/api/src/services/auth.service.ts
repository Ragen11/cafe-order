import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, lt, ne } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { db } from '../db/client.js'
import { sessions, users } from '../db/schema.js'
import { env } from '../config.js'
import { AppError } from '../errors.js'

export type AuthUser = Pick<typeof users.$inferSelect, 'id' | 'name' | 'email' | 'role'>

// Hash palsu untuk disamakan waktunya ketika email tidak ditemukan
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', env.BCRYPT_ROUNDS)

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export async function login(email: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)

  // bcrypt selalu dijalankan, walau email tidak ada, supaya waktu respons
  // tidak membocorkan email mana yang terdaftar
  const passwordOk = await bcrypt.compare(password, user?.password ?? DUMMY_HASH)
  if (!user || !user.isActive || !passwordOk) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah')
  }

  // Sekalian membersihkan sesi yang sudah kedaluwarsa
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))

  const token = randomBytes(32).toString('hex')
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + env.SESSION_TTL_HOURS * 3_600_000),
  })

  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }
}

export async function logout(token: string | undefined) {
  if (!token) return
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)))
}

export async function findSessionUser(token: string | undefined): Promise<AuthUser | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null

  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1)

  if (!row || !row.isActive) return null
  return { id: row.id, name: row.name, email: row.email, role: row.role }
}

export const hashPassword = (password: string) => bcrypt.hash(password, env.BCRYPT_ROUNDS)

export async function changePassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
  currentToken: string | undefined,
) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const matches = user ? await bcrypt.compare(currentPassword, user.password) : false
  if (!user || !matches) {
    throw new AppError(400, 'WRONG_PASSWORD', 'Password saat ini salah')
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'SAME_PASSWORD', 'Password baru harus berbeda dari password saat ini')
  }

  await db
    .update(users)
    .set({ password: await hashPassword(newPassword) })
    .where(eq(users.id, userId))

  // Semua sesi lain dicabut. Sesi yang sedang dipakai tetap hidup.
  const keep = currentToken ? hashToken(currentToken) : null
  await db
    .delete(sessions)
    .where(
      keep
        ? and(eq(sessions.userId, userId), ne(sessions.tokenHash, keep))
        : eq(sessions.userId, userId),
    )
}