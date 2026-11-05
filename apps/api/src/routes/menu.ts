import type { FastifyPluginAsync } from 'fastify'
import { getMenu } from '../services/menu.service.js'

export const menuRoutes: FastifyPluginAsync = async (app) => {
  app.get('/menu', async () => getMenu())
}