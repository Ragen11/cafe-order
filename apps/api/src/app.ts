import { adminRoutes } from './routes/admin.js'
import Fastify, { type FastifyError } from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'
import { ZodError } from 'zod'
import { env } from './config.js'
import { AppError } from './errors.js'
import { tableRoutes } from './routes/tables.js'
import { menuRoutes } from './routes/menu.js'
import { orderRoutes } from './routes/orders.js'
import { webhookRoutes } from './routes/webhooks.js'
import { authRoutes } from './routes/auth.js'
import { cashierRoutes } from './routes/cashier.js'
import { createMidtransGateway, type PaymentGateway } from './services/payment-gateway.js'
import fastifyStatic from '@fastify/static'
import { ensureUploadDirs, uploadRoot } from './services/product-images.service.js'

const allowedOrigins = env.CORS_ORIGINS.split(',').map((s) => s.trim())
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export async function buildApp(options: { gateway?: PaymentGateway } = {}) {
  const gateway =
    options.gateway ??
    createMidtransGateway({
      serverKey: env.MIDTRANS_SERVER_KEY,
      isProduction: env.MIDTRANS_IS_PRODUCTION,
    })

  const app = Fastify({ logger: env.NODE_ENV !== 'test' })

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE'],
  })
  await app.register(cookie)
  await app.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: '1 minute',
    // Foto tidak dibatasi: satu halaman menu memuat puluhan gambar sekaligus,
    // dan banyak customer berbagi satu IP (Wi-Fi cafe)
    allowList: (request) => request.url.startsWith('/api/uploads/'),
  })

  app.decorateRequest('authUser', null)

  // Perlindungan CSRF tambahan: request yang mengubah data dari origin asing ditolak.
  // Webhook Midtrans dikecualikan karena datang dari server, bukan dari browser.
  app.addHook('onRequest', async (request) => {
    if (SAFE_METHODS.has(request.method)) return
    if (request.url.startsWith('/api/webhooks/')) return

    const origin = request.headers.origin
    if (origin && !allowedOrigins.includes(origin)) {
      throw new AppError(403, 'ORIGIN_NOT_ALLOWED', 'Origin tidak diizinkan')
    }
  })

  // Browser tidak boleh menebak jenis file sendiri. Berlaku untuk semua jawaban, termasuk foto.
  app.addHook('onSend', async (_request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff')
  })

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: { code: error.code, message: error.message },
      })
    }
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Input tidak valid',
          details: error.issues,
        },
      })
    }

    const statusCode = error.statusCode ?? 500
    if (statusCode >= 500) {
      request.log.error(error)
      return reply.status(500).send({
        error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server' },
      })
    }
    return reply.status(statusCode).send({
      error: { code: 'REQUEST_ERROR', message: error.message },
    })
  })

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({
      error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan' },
    }),
  )

  ensureUploadDirs()
  await app.register(fastifyStatic, {
    root: uploadRoot(),
    prefix: '/api/uploads/',
    index: false,
    list: false,
    dotfiles: 'deny',
    maxAge: '1y',
    immutable: true,
  })

  app.get('/health', async () => ({ ok: true }))
  await app.register(tableRoutes, { prefix: '/api' })
  await app.register(menuRoutes, { prefix: '/api' })
  await app.register(orderRoutes, { prefix: '/api', gateway })
  await app.register(webhookRoutes, { prefix: '/api' })
  await app.register(authRoutes, { prefix: '/api' })
  await app.register(cashierRoutes, { prefix: '/api' })
  await app.register(adminRoutes, { prefix: '/api/admin' })

  return app
}