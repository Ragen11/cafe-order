import { z } from 'zod'

export const idParamsSchema = z.object({ id: z.coerce.number().int().positive() })

export const atLeastOneField = (obj: object) => Object.keys(obj).length > 0

export const emailSchema = z.string().trim().toLowerCase().min(3).max(150).pipe(z.email())

// bcrypt hanya membaca 72 byte pertama, jadi password yang lebih panjang ditolak
export const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, { message: 'Password maksimal 72 byte' })