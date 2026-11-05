import { useEffect, useRef, useState } from 'react'
import { formatRupiah } from '../lib/format'
import type { Product } from '../lib/types'
import { useCart } from '../stores/cart'
import { Button } from './Button'
import { CloseIcon } from './icons'
import { QuantityStepper } from './QuantityStepper'

const listFormat = new Intl.ListFormat('id-ID', { style: 'long', type: 'conjunction' })

export function ProductSheet({ product, onClose }: { product: Product; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const add = useCart((state) => state.add)

  // id grup -> id varian yang dipilih (null = tanpa pilihan, hanya untuk grup tidak wajib)
  const [choices, setChoices] = useState<Record<number, number | null>>({})
  const [quantity, setQuantity] = useState(1)
  const [cartFull, setCartFull] = useState(false)

  useEffect(() => {
    dialogRef.current?.showModal()
    document.body.style.overflow = 'hidden' // halaman di belakang tidak ikut tergulir
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const chosenId = (groupId: number) => choices[groupId] ?? null

  const selectedVariants = product.variantGroups.flatMap((group) => {
    const variant = group.variants.find((v) => v.id === chosenId(group.id))
    return variant ? [variant] : []
  })
  const missingGroups = product.variantGroups.filter(
    (group) => group.isRequired && chosenId(group.id) === null,
  )
  const unitPrice =
    product.price + selectedVariants.reduce((sum, v) => sum + v.priceAdjustment, 0)

  function choose(groupId: number, variantId: number | null) {
    setChoices((current) => ({ ...current, [groupId]: variantId }))
  }

  function handleAdd() {
    const added = add({
      productId: product.id,
      name: product.name,
      variantIds: selectedVariants.map((v) => v.id),
      quantity,
    })
    if (added) dialogRef.current?.close()
    else setCartFull(true)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sheet-title"
      onClose={onClose}
      onClick={(event) => {
        // Ketukan di area gelap (di luar isi lembar) menutup lembar
        if (event.target === event.currentTarget) dialogRef.current?.close()
      }}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 mx-auto h-auto max-h-[90dvh] w-full max-w-[30rem] overflow-hidden rounded-t-3xl bg-kertas p-0 text-tinta backdrop:bg-tinta/50"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="overflow-y-auto px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id="sheet-title" className="text-xl font-bold">
                {product.name}
              </h2>
              {product.description && <p className="mt-1 text-debu">{product.description}</p>}
              <p className="mt-2 font-semibold tabular-nums">{formatRupiah(product.price)}</p>
            </div>
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => dialogRef.current?.close()}
              className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-debu"
            >
              <CloseIcon />
            </button>
          </div>
          {product.image && (
            <img
              src={product.image}
              alt=""
              width={800}
              height={800}
              decoding="async"
              className="mt-4 h-44 w-full rounded-2xl bg-susu object-cover"
            />
          )}
          {product.variantGroups.map((group) => (
            <div key={group.id} className="mt-6">
              <div className="flex items-baseline justify-between">
                <p id={`group-${group.id}`} className="font-semibold">
                  {group.name}
                </p>
                <p className="text-sm text-debu">
                  {group.isRequired ? 'Wajib dipilih' : 'Boleh dilewati'}
                </p>
              </div>

              <div
                role="radiogroup"
                aria-labelledby={`group-${group.id}`}
                className="mt-1 divide-y divide-garis"
              >
                {!group.isRequired && (
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                    <input
                      type="radio"
                      name={`group-${group.id}`}
                      checked={chosenId(group.id) === null}
                      onChange={() => choose(group.id, null)}
                      className="h-5 w-5 accent-kopi"
                    />
                    <span>Tanpa {group.name.toLowerCase()}</span>
                  </label>
                )}

                {group.variants.map((variant) => (
                  <label
                    key={variant.id}
                    className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2"
                  >
                    <span className="flex items-center gap-3">
                      <input
                        type="radio"
                        name={`group-${group.id}`}
                        checked={chosenId(group.id) === variant.id}
                        onChange={() => choose(group.id, variant.id)}
                        className="h-5 w-5 accent-kopi"
                      />
                      {variant.name}
                    </span>
                    {variant.priceAdjustment > 0 && (
                      <span className="text-sm text-debu tabular-nums">
                        +{formatRupiah(variant.priceAdjustment)}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-garis px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Jumlah</p>
            <QuantityStepper value={quantity} onChange={setQuantity} />
          </div>

          {missingGroups.length > 0 && (
            <p className="mt-3 text-sm text-debu">
              Pilih {listFormat.format(missingGroups.map((g) => g.name))} dulu
            </p>
          )}
          {cartFull && (
            <p className="mt-3 text-sm text-bahaya">
              Keranjang sudah penuh (maksimal 30 pilihan berbeda). Hapus beberapa dulu.
            </p>
          )}

          <Button
            className="mt-3 flex w-full items-center justify-between"
            disabled={missingGroups.length > 0}
            onClick={handleAdd}
          >
            <span>Tambah ke keranjang</span>
            <span className="tabular-nums">{formatRupiah(unitPrice * quantity)}</span>
          </Button>
        </div>
      </div>
    </dialog>
  )
}