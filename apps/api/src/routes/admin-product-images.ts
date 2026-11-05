import multipart from '@fastify/multipart'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { AppError } from '../errors.js'
import { getProduct } from '../services/catalog.service.js'
import {
  MAX_UPLOAD_BYTES,
  removeProductImage,
  saveProductImage,
} from '../services/product-images.service.js'

const params = z.object({ id: z.coerce.number().int().positive() })

export const adminProductImageRoutes: FastifyPluginAsync = async (app) => {
  // Hanya berlaku untuk route di dalam plugin ini, endpoint lain tidak ikut menerima berkas
  await app.register(multipart, {
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
  })

  app.put('/products/:id/image', async (request) => {
    const { id } = params.parse(request.params)

    if (!request.isMultipart()) {
      throw new AppError(400, 'NOT_MULTIPART', 'Kirim foto sebagai berkas (multipart/form-data)')
    }

    const file = await request.file()
    if (!file) throw new AppError(400, 'NO_FILE', 'Pilih foto terlebih dahulu')

    let buffer: Buffer
    try {
      buffer = await file.toBuffer()
    } catch (error) {
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new AppError(413, 'FILE_TOO_LARGE', 'Foto terlalu besar. Maksimal 10 MB.')
      }
      throw error
    }

    await saveProductImage(id, buffer)
    return getProduct(id)
  })

  app.delete('/products/:id/image', async (request) => {
    const { id } = params.parse(request.params)
    await removeProductImage(id)
    return getProduct(id)
  })
}