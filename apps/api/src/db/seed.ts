import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { db, pool } from './client.js'
import {
  users,
  cafeTables,
  categories,
  products,
  productVariantGroups,
  productVariants,
  orders,
  orderItems,
  payments,
} from './schema.js'

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed menghapus semua data. Tidak boleh dijalankan di production.')
  }

  // 1. Bersihkan data lama: tabel "anak" dulu, baru tabel "induk"
  await db.delete(payments)
  await db.delete(orderItems)
  await db.delete(orders)
  await db.delete(productVariants)
  await db.delete(productVariantGroups)
  await db.delete(products)
  await db.delete(categories)
  await db.delete(cafeTables)
  await db.delete(users)

  // 2. Akun admin dan kasir (hanya untuk development)
  await db.insert(users).values([
    {
      name: 'Admin Cafe',
      email: 'admin@cafe.test',
      password: await bcrypt.hash('admin12345', 10),
      role: 'admin',
    },
    {
      name: 'Kasir 1',
      email: 'kasir@cafe.test',
      password: await bcrypt.hash('kasir12345', 10),
      role: 'cashier',
    },
  ])

  // 3. Kategori
  const [kopi, nonKopi, makanan] = await db
    .insert(categories)
    .values([
      { name: 'Kopi', sortOrder: 1 },
      { name: 'Non-Kopi', sortOrder: 2 },
      { name: 'Makanan', sortOrder: 3 },
    ])
    .returning()

  // 4. Produk (harga dalam rupiah utuh)
  const [kopiSusu, americano] = await db
    .insert(products)
    .values([
      { categoryId: kopi.id, name: 'Kopi Susu', description: 'Espresso, susu, dan gula aren', price: 22000, sortOrder: 1 },
      { categoryId: kopi.id, name: 'Americano', description: 'Espresso dengan air', price: 18000, sortOrder: 2 },
      { categoryId: nonKopi.id, name: 'Matcha Latte', description: 'Matcha dengan susu', price: 25000, sortOrder: 1 },
      { categoryId: makanan.id, name: 'Kentang Goreng', description: 'Porsi sedang', price: 20000, sortOrder: 1 },
    ])
    .returning()

  // 5. Grup varian dan varian
  const [ukuranKopiSusu, suhuKopiSusu, suhuAmericano] = await db
    .insert(productVariantGroups)
    .values([
      { productId: kopiSusu.id, name: 'Ukuran', sortOrder: 1 },
      { productId: kopiSusu.id, name: 'Suhu', sortOrder: 2 },
      { productId: americano.id, name: 'Suhu', sortOrder: 1 },
    ])
    .returning()

  await db.insert(productVariants).values([
    { variantGroupId: ukuranKopiSusu.id, name: 'S', priceAdjustment: 0, sortOrder: 1 },
    { variantGroupId: ukuranKopiSusu.id, name: 'L', priceAdjustment: 5000, sortOrder: 2 },
    { variantGroupId: suhuKopiSusu.id, name: 'Hot', sortOrder: 1 },
    { variantGroupId: suhuKopiSusu.id, name: 'Ice', sortOrder: 2 },
    { variantGroupId: suhuAmericano.id, name: 'Hot', sortOrder: 1 },
    { variantGroupId: suhuAmericano.id, name: 'Ice', sortOrder: 2 },
  ])

  // 6. Meja dengan token acak 64 karakter
  const tableRows = await db
    .insert(cafeTables)
    .values(
      ['01', '02', '03', '04', '05'].map((n) => ({
        tableNumber: n,
        token: randomBytes(32).toString('hex'),
      })),
    )
    .returning()

  console.log('Seed selesai. Token meja (dipakai untuk uji endpoint di Tahap 2):')
  console.table(tableRows.map((t) => ({ meja: t.tableNumber, token: t.token })))
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => pool.end())