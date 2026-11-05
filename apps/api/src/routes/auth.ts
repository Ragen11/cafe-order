import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { env } from '../config.js'
import { changePassword, login, logout } from '../services/auth.service.js'
import { SESSION_COOKIE, requireRole, sessionCookieOptions } from '../plugins/auth.js'
import { passwordSchema } from '../schemas.js'

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(150),
  password: z.string().min(1).max(200),
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: passwordSchema,
})

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/auth/login',
    { config: { rateLimit: { max: env.LOGIN_RATE_LIMIT_MAX, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const { email, password } = loginSchema.parse(request.body)
      const { token, user } = await login(email, password)

      reply.header('Cache-Control', 'no-store')
      reply.setCookie(SESSION_COOKIE, token, sessionCookieOptions())
      return { user }
    },
  )

  app.post('/auth/logout', async (request, reply) => {
    await logout(request.cookies[SESSION_COOKIE])
    reply.clearCookie(SESSION_COOKIE, { path: '/' })
    return reply.status(204).send()
  })

  app.get('/auth/me', { onRequest: requireRole('admin', 'cashier') }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return { user: request.authUser }
  })

  app.patch(
    '/auth/password',
    {
      onRequest: requireRole('admin', 'cashier'),
      // Pembatas yang sama dengan login: mencegah tebak-tebak password lama lewat sesi curian
      config: { rateLimit: { max: env.LOGIN_RATE_LIMIT_MAX, timeWindow: '15 minutes' } },
    },
    async (request, reply) => {
      const { currentPassword, newPassword } = changePasswordSchema.parse(request.body)
      await changePassword(
        request.authUser!.id,
        currentPassword,
        newPassword,
        request.cookies[SESSION_COOKIE],
      )
      return reply.status(204).send()
    },
  )
}