import type { FastifyPluginAsync } from 'fastify'
import { requireRole } from '../plugins/auth.js'
import { adminCatalogRoutes } from './admin-catalog.js'
import { adminCashierRoutes } from './admin-cashiers.js'
import { adminTableRoutes } from './admin-tables.js'
import { adminReportRoutes } from './admin-reports.js'
import { adminProductImageRoutes } from './admin-product-images.js'

export const adminRoutes: FastifyPluginAsync = async (app) => {
  const guard = requireRole('admin')

  // Berlaku untuk semua route admin, termasuk yang ditambahkan nanti
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    await guard(request)
  })

  await app.register(adminCatalogRoutes)
  await app.register(adminTableRoutes)
  await app.register(adminCashierRoutes)
  await app.register(adminReportRoutes)
  await app.register(adminProductImageRoutes)
}