import type { FastifyBaseLogger } from 'fastify'
import { expireStaleOrders } from '../services/order-expiry.service.js'

export function startExpireOrdersJob(log: FastifyBaseLogger, intervalMs = 60_000) {
  let running = false

  const timer = setInterval(async () => {
    if (running) return // jangan tumpang tindih kalau putaran sebelumnya belum selesai
    running = true
    try {
      const count = await expireStaleOrders()
      if (count > 0) log.info({ count }, 'Order yang tidak dibayar dibatalkan')
    } catch (err) {
      log.error({ err }, 'Job pembatalan order gagal')
    } finally {
      running = false
    }
  }, intervalMs)

  timer.unref() // timer ini tidak boleh menahan proses agar tetap hidup

  return () => clearInterval(timer)
}