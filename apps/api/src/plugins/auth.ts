import type { FastifyRequest } from 'fastify'
import { env } from '../config.js'
import { AppError } from '../errors.js'
import { findSessionUser, type AuthUser } from '../services/auth.service.js'

declare module 'fastify' {
  interface FastifyRequest {
    authUser: AuthUser | null
  }
}

export const SESSION_COOKIE = 'session'

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: env.SESSION_TTL_HOURS * 3600,
  }
}

// Dipakai sebagai hook "onRequest": menolak request sebelum menyentuh logika lain
export function requireRole(...roles: AuthUser['role'][]) {
  return async (request: FastifyRequest) => {
    const user = await findSessionUser(request.cookies[SESSION_COOKIE])
    if (!user) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Silakan login terlebih dahulu')
    }
    if (!roles.includes(user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak punya akses ke fitur ini')
    }
    request.authUser = user
  }
}