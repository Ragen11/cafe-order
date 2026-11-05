import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { db, pool } from '../db/client.js'

export default async function setup() {
  if (!process.env.DATABASE_URL?.includes('_test')) {
    throw new Error('DATABASE_URL bukan database test. Test dihentikan.')
  }
  await migrate(db, { migrationsFolder: './drizzle' })
  await pool.end()
}