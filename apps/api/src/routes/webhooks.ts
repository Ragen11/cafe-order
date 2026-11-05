import type { FastifyPluginAsync } from 'fastify'
import { env } from '../config.js'
import { AppError } from '../errors.js'
import {
  isValidSignature,
  notificationSchema,
  processNotification,
} from '../services/payment-notifications.service.js'

export const webhookRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/webhooks/midtrans',
    { config: { rateLimit: false } },
    async (request) => {
      const parsed = notificationSchema.safeParse(request.body)
      if (!parsed.success) {
        throw new AppError(400, 'INVALID_NOTIFICATION', 'Payload notifikasi tidak valid')
      }
      const notification = parsed.data

      if (!isValidSignature(notification, env.MIDTRANS_SERVER_KEY)) {
        request.log.warn({ orderId: notification.order_id }, 'Webhook Midtrans: signature tidak valid')
        throw new AppError(403, 'INVALID_SIGNATURE', 'Signature tidak valid')
      }

      try {
        const outcome = await processNotification(notification, request.body)
        if (outcome === 'unknown_order') {
          request.log.warn({ orderId: notification.order_id }, 'Webhook Midtrans: order tidak dikenal')
        }
      } catch (err) {
        if (err instanceof AppError) {
          request.log.error(
            { orderId: notification.order_id, code: err.code },
            'Webhook Midtrans ditolak',
          )
        }
        throw err
      }

      return { ok: true }
    },
  )
}