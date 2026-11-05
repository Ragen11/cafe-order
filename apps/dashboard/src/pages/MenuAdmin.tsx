import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { CategoryManager } from '../components/CategoryManager'
import { Chip } from '../components/Chip'
import { ProductEditor } from '../components/ProductEditor'
import { ProductRow } from '../components/ProductRow'
import { adminCategoriesQuery, adminProductsQuery } from '../lib/queries'
import type { AdminProduct } from '../lib/types'
import { ProductPhotoModal } from '../components/ProductPhotoModal'

export default function MenuAdmin() {
  const categoriesQuery = useQuery(adminCategoriesQuery)
  const productsQuery = useQuery(adminProductsQuery)
  const [selected, setSelected] = useState<number | null>(null) // null = semua kategori
  const [editing, setEditing] = useState<AdminProduct | 'new' | null>(null)
  const [managing, setManaging] = useState(false)
  const [photoFor, setPhotoFor] = useState<number | null>(null)

  const categories = categoriesQuery.data?.categories
  const products = productsQuery.data?.products
  // Kategori yang dipilih bisa saja sudah dihapus: kalau begitu kembali ke "Semua"
  const filter = categories?.find((category) => category.id === selected) ?? null

  let content: ReactNode
  if (categoriesQuery.isPending || productsQuery.isPending) {
    content = (
      <div className="mt-6 space-y-3" aria-busy="true" aria-label="Memuat menu">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-susu motion-safe:animate-pulse" />
        ))}
      </div>
    )
  } else if (!categories || !products) {
    content = (
      <div className="mt-6">
        <p className="font-semibold">Menu belum bisa dibuka</p>
        <p className="mt-1 text-debu">
          {(categoriesQuery.error ?? productsQuery.error)?.message ?? 'Terjadi kesalahan, coba lagi.'}
        </p>
        <Button
          className="mt-4"
          onClick={() => {
            void categoriesQuery.refetch()
            void productsQuery.refetch()
          }}
        >
          Coba lagi
        </Button>
      </div>
    )
  } else if (categories.length === 0) {
    content = (
      <div className="mt-6 rounded-3xl bg-susu p-10 text-center">
        <p className="text-xl font-semibold">Belum ada kategori</p>
        <p className="mt-1 text-debu">Buat kategori dulu, lalu tambahkan produknya.</p>
        <Button className="mt-5" onClick={() => setManaging(true)}>
          Kelola kategori
        </Button>
      </div>
    )
  } else {
    const byId = new Map(categories.map((category) => [category.id, category]))
    const visible = filter ? products.filter((p) => p.categoryId === filter.id) : products

    content = (
      <>
        <div role="group" aria-label="Filter kategori" className="mt-5 flex flex-wrap gap-2">
          <Chip active={filter === null} onClick={() => setSelected(null)}>
            Semua <span className="tabular-nums">{products.length}</span>
          </Chip>
          {categories.map((category) => (
            <Chip
              key={category.id}
              active={filter?.id === category.id}
              onClick={() => setSelected(category.id)}
            >
              {category.name} <span className="tabular-nums">{category.productCount}</span>
            </Chip>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="mt-8 text-debu">Belum ada produk di sini. Tambahkan lewat Produk baru.</p>
        ) : (
          <ul className="mt-4 divide-y divide-garis">
            {visible.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                category={byId.get(product.categoryId)}
                showCategory={filter === null}
                onEdit={() => setEditing(product)}
                onPhoto={() => setPhotoFor(product.id)}
              />
            ))}
          </ul>
        )}
      </>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Menu</h1>
        <div className="flex gap-3">
          <Button variant="quiet" onClick={() => setManaging(true)}>
            Kelola kategori
          </Button>
          <Button
            disabled={!categories || categories.length === 0}
            onClick={() => setEditing('new')}
          >
            Produk baru
          </Button>
        </div>
      </div>

      {content}

      {editing && (
        <ProductEditor
          key={editing === 'new' ? 'new' : editing.id}
          product={editing === 'new' ? null : editing}
          defaultCategoryId={filter?.id ?? categories?.[0]?.id ?? null}
          onClose={() => setEditing(null)}
        />
      )}
      {managing && <CategoryManager onClose={() => setManaging(false)} />}
      {photoFor !== null && (
        <ProductPhotoModal productId={photoFor} onClose={() => setPhotoFor(null)} />
      )}
    </>
  )
}