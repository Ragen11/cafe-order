import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { atLeastOneField, emailSchema, idParamsSchema, passwordSchema } from '../schemas.js'
import {
  createCashier,
  listCashiers,
  resetCashierPassword,
  updateCashier,
} from '../services/cashiers.service.js'

const nameSchema = z.string().trim().min(1).max(100)

const cashierCreateSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
})

const cashierPatchSchema = z
  .object({
    name: nameSchema.optional(),
    email: emailSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(atLeastOneField, { message: 'Minimal satu field harus diisi' })

const resetPasswordSchema = z.object({ password: passwordSchema })

export const adminCashierRoutes: FastifyPluginAsync = async (app) => {
  app.get('/cashiers', async () => listCashiers())

  app.post('/cashiers', async (request, reply) => {
    const input = cashierCreateSchema.parse(request.body)
    return reply.status(201).send(await createCashier(input))
  })

  app.patch('/cashiers/:id', async (request) => {
    const { id } = idParamsSchema.parse(request.params)
    const patch = cashierPatchSchema.parse(request.body)
    return updateCashier(id, patch)
  })

  app.post('/cashiers/:id/reset-password', async (request, reply) => {
    const { id } = idParamsSchema.parse(request.params)
    const { password } = resetPasswordSchema.parse(request.body)
    await resetCashierPassword(id, password)
    return reply.status(204).send()
  })
}