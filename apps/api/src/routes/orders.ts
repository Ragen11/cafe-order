import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { env } from '../config.js'
import { AppError } from '../errors.js'
import { createOrder } from '../services/orders.service.js'
import { getOrderStatus } from '../services/order-status.service.js'
import { startPayment } from '../services/payments.service.js'
import type { PaymentGateway } from '../services/payment-gateway.js'

const createOrderSchema = z.object({
  tableToken: z.string().regex(/^[a-f0-9]{64}$/),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantIds: z.array(z.number().int().positive()).max(10).default([]),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(30),
  notes: z.string().trim().max(200).optional(),
})

const publicTokenSchema = z.string().regex(/^[a-f0-9]{64}$/)

export const orderRoutes: FastifyPluginAsync<{ gateway: PaymentGateway }> = async (app, opts) => {
  app.post(
    '/orders',
    {
      config: {
        rateLimit: { max: env.ORDER_RATE_LIMIT_MAX, timeWindow: '1 hour' },
      },
    },
    async (request, reply) => {
      const input = createOrderSchema.parse(request.body)

      // `id` adalah kunci internal database, tidak boleh dikirim ke customer
      const { id, ...order } = await createOrder(input)
      const payment = await startPayment(opts.gateway, request.log, { orderId: id, ...order })

      return reply.status(201).send({ ...order, payment })
    },
  )

  app.get(
    '/orders/:publicToken',
    { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const { publicToken } = request.params as { publicToken: string }

      // Format salah dijawab sama dengan "tidak ada", supaya tidak memberi petunjuk
      const parsed = publicTokenSchema.safeParse(publicToken)
      if (!parsed.success) {
        throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan')
      }

      reply.header('Cache-Control', 'no-store') // status ini berubah, jangan di-cache
      return getOrderStatus(parsed.data)
    },
  )
}