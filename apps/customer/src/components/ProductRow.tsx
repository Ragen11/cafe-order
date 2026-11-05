import { useState } from 'react'
import { formatRupiah } from '../lib/format'
import type { Product } from '../lib/types'
import { PlusIcon } from './icons'

export function ProductRow({
  product,
  onSelect,
}: {
  product: Product
  onSelect: (product: Product) => void
}) {
  const [failedThumb, setFailedThumb] = useState<string | null>(null)
  const available = product.isAvailable
  const groupNames = product.variantGroups.map((group) => group.name)
  // Foto yang gagal dimuat diperlakukan seperti produk tanpa foto
  const thumb = product.thumb && failedThumb !== product.thumb ? product.thumb : null

  return (
    <li>
      <button
        type="button"
        disabled={!available}
        onClick={() => onSelect(product)}
        aria-haspopup="dialog"
        className="flex w-full items-start justify-between gap-4 py-4 text-left enabled:active:opacity-70"
      >
        <span className="block min-w-0 flex-1">
          <span className={`block font-semibold ${available ? '' : 'text-debu'}`}>
            {product.name}
          </span>
          {product.description && (
            <span className="mt-0.5 block text-sm text-debu">{product.description}</span>
          )}
          {available && groupNames.length > 0 && (
            <span className="mt-1 block text-sm text-kopi">Pilihan: {groupNames.join(', ')}</span>
          )}
          <span className={`mt-2 block font-semibold tabular-nums ${available ? '' : 'text-debu'}`}>
            {formatRupiah(product.price)}
          </span>
        </span>

        <span className="relative shrink-0">
          {thumb && (
            <img
              src={thumb}
              alt=""
              width={88}
              height={88}
              loading="lazy"
              decoding="async"
              onError={() => setFailedThumb(thumb)}
              className={`h-22 w-22 rounded-2xl bg-susu object-cover ${
                available ? '' : 'opacity-50 grayscale'
              }`}
            />
          )}

          {available ? (
            <span
              aria-hidden="true"
              className={`grid h-9 w-9 place-items-center rounded-full border border-kopi text-kopi ${
                thumb ? 'absolute -bottom-2 -right-2 bg-kertas' : ''
              }`}
            >
              <PlusIcon />
            </span>
          ) : (
            <span
              className={`rounded-full border border-garis bg-kertas px-3 py-1 text-sm font-semibold text-debu ${
                thumb ? 'absolute -bottom-2 -right-2' : 'inline-block'
              }`}
            >
              Habis
            </span>
          )}
        </span>
      </button>
    </li>
  )
}