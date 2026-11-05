import 'dotenv/config'
import { z } from 'zod'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(3000),
    DATABASE_URL: z.string().min(1),
    CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:5174'),
    FRONTEND_URL: z.url().default('http://localhost:5173'),
    ORDER_RATE_LIMIT_MAX: z.coerce.number().default(10),
    MIDTRANS_SERVER_KEY: z.string().min(1),
    MIDTRANS_IS_PRODUCTION: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    PAYMENT_EXPIRY_MINUTES: z.coerce.number().int().positive().default(30),
    RATE_LIMIT_MAX: z.coerce.number().default(60),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().default(10),
    SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(10),
    UPLOAD_DIR: z.string().min(1).default('./uploads'),
  })
  .refine((e) => e.MIDTRANS_IS_PRODUCTION === !e.MIDTRANS_SERVER_KEY.startsWith('SB-'), {
    message:
      'MIDTRANS_IS_PRODUCTION tidak cocok dengan jenis Server Key (key Sandbox berawalan SB-)',
  })

export const env = envSchema.parse(process.env)