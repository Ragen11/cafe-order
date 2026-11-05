import { randomBytes } from 'node:crypto'
import { asc, eq } from 'drizzle-orm'
import QRCode from 'qrcode'
import { db } from '../db/client.js'
import { cafeTables } from '../db/schema.js'
import { env } from '../config.js'
import { AppError, pgErrorCode } from '../errors.js'

const UNIQUE_VIOLATION = '23505'
const FK_VIOLATION = '23503'

const tableNotFound = () => new AppError(404, 'TABLE_NOT_FOUND', 'Meja tidak ditemukan')
const numberTaken = () => new AppError(409, 'TABLE_NUMBER_TAKEN', 'Nomor meja sudah dipakai')

const newToken = () => randomBytes(32).toString('hex')

// Alamat yang dibuka customer saat memindai QR. Pola /t/:token disepakati dengan frontend customer.
export const tableOrderUrl = (token: string) =>
  `${env.FRONTEND_URL.replace(/\/+$/, '')}/t/${token}`

const tableColumns = {
  id: cafeTables.id,
  tableNumber: cafeTables.tableNumber,
  token: cafeTables.token,
  isActive: cafeTables.isActive,
  createdAt: cafeTables.createdAt,
}

function present(row: {
  id: number
  tableNumber: string
  token: string
  isActive: boolean
  createdAt: Date
}) {
  return {
    id: row.id,
    tableNumber: row.tableNumber,
    isActive: row.isActive,
    orderUrl: tableOrderUrl(row.token),
    createdAt: row.createdAt,
  }
}

export async function listTables() {
  const rows = await db
    .select(tableColumns)
    .from(cafeTables)
    .orderBy(asc(cafeTables.tableNumber), asc(cafeTables.id))
  return { tables: rows.map(present) }
}

export async function createTable(tableNumber: string) {
  try {
    const [row] = await db
      .insert(cafeTables)
      .values({ tableNumber, token: newToken() })
      .returning(tableColumns)
    return { table: present(row) }
  } catch (err) {
    if (pgErrorCode(err) === UNIQUE_VIOLATION) throw numberTaken()
    throw err
  }
}

export async function updateTable(
  id: number,
  patch: { tableNumber?: string; isActive?: boolean },
) {
  try {
    const [row] = await db
      .update(cafeTables)
      .set(patch)
      .where(eq(cafeTables.id, id))
      .returning(tableColumns)
    if (!row) throw tableNotFound()
    return { table: present(row) }
  } catch (err) {
    if (err instanceof AppError) throw err
    if (pgErrorCode(err) === UNIQUE_VIOLATION) throw numberTaken()
    throw err
  }
}

// Token lama langsung tidak berlaku: pencarian meja selalu memakai token yang tersimpan sekarang
export async function regenerateTableToken(id: number) {
  const [row] = await db
    .update(cafeTables)
    .set({ token: newToken() })
    .where(eq(cafeTables.id, id))
    .returning(tableColumns)
  if (!row) throw tableNotFound()
  return { table: present(row) }
}

export async function deleteTable(id: number) {
  try {
    const [deleted] = await db
      .delete(cafeTables)
      .where(eq(cafeTables.id, id))
      .returning({ id: cafeTables.id })
    if (!deleted) throw tableNotFound()
  } catch (err) {
    if (err instanceof AppError) throw err
    if (pgErrorCode(err) === FK_VIOLATION) {
      throw new AppError(
        409,
        'TABLE_HAS_ORDERS',
        'Meja ini punya riwayat order dan tidak bisa dihapus. Nonaktifkan saja',
      )
    }
    throw err
  }
}

export async function getTableQr(id: number) {
  const [row] = await db
    .select({ tableNumber: cafeTables.tableNumber, token: cafeTables.token })
    .from(cafeTables)
    .where(eq(cafeTables.id, id))
    .limit(1)
  if (!row) throw tableNotFound()

  const png = await QRCode.toBuffer(tableOrderUrl(row.token), {
    type: 'png',
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'M',
  })
  return { png, tableNumber: row.tableNumber }
}