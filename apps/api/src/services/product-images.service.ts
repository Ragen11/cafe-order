import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { db } from '../db/client.js'
import { products } from '../db/schema.js'
import { env } from '../config.js'
import { AppError } from '../errors.js'

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

const MIN_SIDE = 300
const FULL_SIDE = 800
const THUMB_SIDE = 320
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp'])
const ID_PATTERN = /^[a-f0-9]{32}$/

export const uploadRoot = () => path.resolve(env.UPLOAD_DIR)
const productsDir = () => path.join(uploadRoot(), 'products')
const fileOf = (id: string, thumb = false) =>
  path.join(productsDir(), `${id}${thumb ? '-sm' : ''}.webp`)

// Dipanggil saat server menyala, supaya foldernya pasti ada
export function ensureUploadDirs() {
  mkdirSync(productsDir(), { recursive: true })
}

// Kode foto di database menjadi alamat yang bisa dibuka. Kode yang bentuknya tidak wajar diabaikan.
export function imageUrls(id: string | null): { image: string | null; thumb: string | null } {
  if (!id || !ID_PATTERN.test(id)) return { image: null, thumb: null }
  return {
    image: `/api/uploads/products/${id}.webp`,
    thumb: `/api/uploads/products/${id}-sm.webp`,
  }
}

async function processImage(input: Buffer) {
  const invalid = () =>
    new AppError(
      422,
      'INVALID_IMAGE',
      'File ini bukan foto yang bisa dipakai. Gunakan JPG, PNG, atau WebP.',
    )

  try {
    const source = sharp(input, { limitInputPixels: 50_000_000, failOn: 'warning' })
    const meta = await source.metadata()

    // Jenis file dilihat dari isinya, bukan dari nama atau tipe yang dikirim pengguna
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format) || !meta.width || !meta.height) {
      throw invalid()
    }

    const shortest = Math.min(meta.width, meta.height)
    if (shortest < MIN_SIDE) {
      throw new AppError(
        422,
        'IMAGE_TOO_SMALL',
        `Foto terlalu kecil. Sisi terpendeknya minimal ${MIN_SIDE} piksel.`,
      )
    }

    // Tidak pernah diperbesar: foto 500 px tetap 500 px
    const fullSide = Math.min(FULL_SIDE, shortest)
    const thumbSide = Math.min(THUMB_SIDE, shortest)

    // rotate() memutar sesuai arah ponsel. Data EXIF, termasuk lokasi, tidak ikut tersimpan.
    const upright = source.rotate()
    const [full, thumb] = await Promise.all([
      upright.clone().resize(fullSide, fullSide, { fit: 'cover' }).webp({ quality: 78 }).toBuffer(),
      upright.clone().resize(thumbSide, thumbSide, { fit: 'cover' }).webp({ quality: 72 }).toBuffer(),
    ])
    return { full, thumb }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw invalid()
  }
}

export async function removeImageFiles(id: string | null) {
  if (!id || !ID_PATTERN.test(id)) return
  // File yang gagal dihapus hanya jadi sampah di disk, bukan alasan membatalkan permintaan
  await Promise.allSettled([rm(fileOf(id), { force: true }), rm(fileOf(id, true), { force: true })])
}

// Mengganti kode foto dan mengembalikan yang lama, dalam satu transaksi supaya dua unggahan
// bersamaan tidak saling menimpa tanpa jejak
async function swapImageId(productId: number, next: string | null) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ image: products.image })
      .from(products)
      .where(eq(products.id, productId))
      .for('update')
    if (!row) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan')

    await tx.update(products).set({ image: next }).where(eq(products.id, productId))
    return row.image
  })
}

export async function saveProductImage(productId: number, input: Buffer) {
  // Cek dulu supaya tidak memproses foto untuk produk yang tidak ada
  const [exists] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1)
  if (!exists) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan')

  const { full, thumb } = await processImage(input)
  const id = randomBytes(16).toString('hex')

  // Flag 'wx': gagal kalau file dengan nama itu sudah ada, bukan menimpanya
  await Promise.all([
    writeFile(fileOf(id), full, { flag: 'wx' }),
    writeFile(fileOf(id, true), thumb, { flag: 'wx' }),
  ])

  let previous: string | null
  try {
    previous = await swapImageId(productId, id)
  } catch (error) {
    await removeImageFiles(id) // jangan tinggalkan file yatim
    throw error
  }

  await removeImageFiles(previous)
}

export async function removeProductImage(productId: number) {
  const previous = await swapImageId(productId, null)
  await removeImageFiles(previous)
}