import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { and, eq } from 'drizzle-orm'
import { db } from '../db/client.js'
import { cafeTables } from '../db/schema.js'

const paramsSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
})

export const tableRoutes: FastifyPluginAsync = async (app) => {
  app.get('/tables/:token', async (request, reply) => {
    const notFound = () =>
      reply.status(404).send({
        error: { code: 'TABLE_NOT_FOUND', message: 'Meja tidak ditemukan' },
      })

    const parsed = paramsSchema.safeParse(request.params)
    if (!parsed.success) return notFound()

    const [table] = await db
      .select({ tableNumber: cafeTables.tableNumber })
      .from(cafeTables)
      .where(
        and(
          eq(cafeTables.token, parsed.data.token),
          eq(cafeTables.isActive, true),
        ),
      )
      .limit(1)

    if (!table) return notFound()
    return { tableNumber: table.tableNumber }
  })
}