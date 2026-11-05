import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { requireRole } from '../plugins/auth.js'
import {
  completeOrder,
  listActiveOrders,
  listOrderHistory,
} from '../services/cashier.service.js'

const idParamsSchema = z.object({ id: z.coerce.number().int().positive() })

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const historyQuerySchema = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  status: z.enum(['confirmed', 'completed', 'cancelled']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export const cashierRoutes: FastifyPluginAsync = async (app) => {
  const guard = requireRole('cashier', 'admin')

  // Berlaku untuk semua route di dalam plugin ini
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store') // data ini berubah terus, jangan di-cache
    await guard(request)
  })

  // Dipanggil dashboard kasir tiap 5 detik, jadi batasnya dibuat lebih longgar
  app.get(
    '/cashier/orders/active',
    { config: { rateLimit: { max: 240, timeWindow: '1 minute' } } },
    async () => listActiveOrders(),
  )

  app.get('/cashier/orders/history', async (request) => {
    const query = historyQuerySchema.parse(request.query)
    return listOrderHistory(query)
  })

  app.patch('/cashier/orders/:id/complete', async (request) => {
    const { id } = idParamsSchema.parse(request.params)
    return completeOrder(id)
  })
}