import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { formatRupiah } from '../lib/format'
import { adminProductsQuery } from '../lib/queries'
import type { AdminCategory, AdminProduct } from '../lib/types'
import { Button } from './Button'
import { CameraIcon } from './icons'
import { Switch } from './Switch'

type ProductsData = { products: AdminProduct[] }

// Foto kecil, atau tanda kamera kalau belum ada atau gagal dimuat
function Thumb({ src }: { src: string | null }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (!src || failedSrc === src) return <CameraIcon />

  return (
    <img
      src={src}
      alt=""
      width={64}
      height={64}
      onError={() => setFailedSrc(src)}
      className="h-full w-full object-cover"
    />
  )
}

export function ProductRow({
  product,
  category,
  showCategory,
  onEdit,
  onPhoto,
}: {
  product: AdminProduct
  category: AdminCategory | undefined
  showCategory: boolean
  onEdit: () => void
  onPhoto: () => void
}) {
  const queryClient = useQueryClient()
  const groupNames = product.variantGroups.map((group) => group.name)

  // Saklar berubah seketika. Kalau server gagal menyimpan, dikembalikan dan diberi pesan.
  const toggle = useMutation({
    mutationFn: (isAvailable: boolean) =>
      api<{ product: AdminProduct }>(`/admin/products/${product.id}`, json('PATCH', { isAvailable })),
    onMutate: async (isAvailable) => {
      await queryClient.cancelQueries({ queryKey: adminProductsQuery.queryKey })
      const previous = queryClient.getQueryData<ProductsData>(adminProductsQuery.queryKey)
      queryClient.setQueryData<ProductsData>(adminProductsQuery.queryKey, (old) =>
        old
          ? {
              products: old.products.map((item) =>
                item.id === product.id ? { ...item, isAvailable } : item,
              ),
            }
          : old,
      )
      return { previous }
    },
    onError: (_error, _isAvailable, context) => {
      if (context?.previous) {
        queryClient.setQueryData(adminProductsQuery.queryKey, context.previous)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminProductsQuery.queryKey }),
  })

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-4">
          <button
            type="button"
            onClick={onPhoto}
            aria-label={product.thumb ? `Ubah foto ${product.name}` : `Tambah foto ${product.name}`}
            className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-garis bg-susu text-debu"
          >
            <Thumb src={product.thumb} />
          </button>

          <div className="min-w-0">
            <p className={`text-lg font-semibold ${product.isAvailable ? '' : 'text-debu'}`}>
              {product.name}
            </p>
            {product.description && (
              <p className="line-clamp-2 text-debu">{product.description}</p>
            )}
            <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-debu">
              {showCategory && category && <span>{category.name}</span>}
              {groupNames.length > 0 && <span>Pilihan: {groupNames.join(', ')}</span>}
              {category && !category.isActive && (
                <span className="font-semibold text-bahaya">
                  Kategori nonaktif, tidak tampil ke customer
                </span>
              )}
            </p>
          </div>
        </div>

        <p className="font-semibold tabular-nums">{formatRupiah(product.price)}</p>

        <div className="flex items-center gap-2">
          <Switch
            checked={product.isAvailable}
            onChange={(next) => toggle.mutate(next)}
            label={`${product.name} tersedia`}
          />
          <span className="w-16 text-sm font-semibold">
            {product.isAvailable ? 'Tersedia' : 'Habis'}
          </span>
          <Button variant="quiet" onClick={onEdit}>
            Ubah
          </Button>
        </div>
      </div>

      {toggle.isError && (
        <p role="alert" className="mt-2 text-sm text-bahaya">
          Belum tersimpan, ketersediaan dikembalikan. {errorText(toggle.error, 'Coba lagi.')}
        </p>
      )}
    </li>
  )
}