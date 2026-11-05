import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { atLeastOneField, idParamsSchema } from '../schemas.js'
import {
  createTable,
  deleteTable,
  getTableQr,
  listTables,
  regenerateTableToken,
  updateTable,
} from '../services/tables.service.js'

const tableNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9 _-]{0,9}$/,
    'Nomor meja maksimal 10 karakter: huruf, angka, spasi, strip, atau garis bawah',
  )

const tableCreateSchema = z.object({ tableNumber: tableNumberSchema })

const tablePatchSchema = z
  .object({
    tableNumber: tableNumberSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(atLeastOneField, { message: 'Minimal satu field harus diisi' })

const qrQuerySchema = z.object({ download: z.enum(['0', '1']).optional() })

export const adminTableRoutes: FastifyPluginAsync = async (app) => {
  app.get('/tables', async () => listTables())

  app.post('/tables', async (request, reply) => {
    const { tableNumber } = tableCreateSchema.parse(request.body)
    return reply.status(201).send(await createTable(tableNumber))
  })

  app.patch('/tables/:id', async (request) => {
    const { id } = idParamsSchema.parse(request.params)
    const patch = tablePatchSchema.parse(request.body)
    return updateTable(id, patch)
  })

  app.post('/tables/:id/regenerate-token', async (request) => {
    const { id } = idParamsSchema.parse(request.params)
    return regenerateTableToken(id)
  })

  app.get('/tables/:id/qr', async (request, reply) => {
    const { id } = idParamsSchema.parse(request.params)
    const { download } = qrQuerySchema.parse(request.query)
    const { png, tableNumber } = await getTableQr(id)

    reply.header('Content-Type', 'image/png')
    if (download === '1') {
      const safeName = tableNumber.replace(/[^A-Z0-9_-]/g, '-')
      reply.header('Content-Disposition', `attachment; filename="meja-${safeName}.png"`)
    }
    return reply.send(png)
  })

  app.delete('/tables/:id', async (request, reply) => {
    const { id } = idParamsSchema.parse(request.params)
    await deleteTable(id)
    return reply.status(204).send()
  })
}