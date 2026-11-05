import { useId, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useConfirmTap } from '../hooks/useConfirmTap'
import {
  basicsPatch,
  draftFromProduct,
  emptyDraft,
  emptyErrors,
  emptyGroup,
  emptyVariant,
  groupsChanged,
  groupsPayload,
  hasErrors,
  isDirty,
  toInt,
  validate,
  type GroupDraft,
  type ProductDraft,
  type VariantDraft,
} from '../lib/admin-menu'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { formatRupiah } from '../lib/format'
import { adminCategoriesQuery } from '../lib/queries'
import type { AdminProduct } from '../lib/types'
import { Button } from './Button'
import { CloseIcon } from './icons'
import { Modal } from './Modal'
import { SelectField } from './SelectField'
import { Switch } from './Switch'
import { TextField } from './TextField'

export function ProductEditor({
  product,
  defaultCategoryId,
  onClose,
}: {
  product: AdminProduct | null // null = produk baru
  defaultCategoryId: number | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const formId = useId()
  const descriptionId = useId()
  const categories = useQuery(adminCategoriesQuery).data?.categories ?? []

  // baseline = keadaan yang sudah tersimpan di server, draft = yang sedang diketik
  const [baseline, setBaseline] = useState<ProductDraft>(() =>
    product ? draftFromProduct(product) : emptyDraft(defaultCategoryId),
  )
  const [draft, setDraft] = useState<ProductDraft>(baseline)
  const [submitted, setSubmitted] = useState(false)

  const errors = useMemo(() => validate(draft), [draft])
  const shown = submitted ? errors : emptyErrors
  const dirty = isDirty(draft, baseline)
  const productId = product?.id

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const save = useMutation({
    mutationFn: async () => {
      if (!product) {
        return api('/admin/products', json('POST', {
          categoryId: Number(draft.categoryId),
          name: draft.name.trim(),
          description: draft.description.trim(),
          price: toInt(draft.price),
          isAvailable: draft.isAvailable,
          variantGroups: groupsPayload(draft.groups),
        }))
      }

      const patch = basicsPatch(draft, baseline)
      if (Object.keys(patch).length > 0) {
        await api(`/admin/products/${product.id}`, json('PATCH', patch))
        // Bagian ini sudah tersimpan. Kalau langkah varian di bawah gagal, mencoba lagi
        // hanya mengirim varian, bukan menyimpan ulang yang sudah tersimpan.
        setBaseline((current) => ({
          ...current,
          name: draft.name,
          description: draft.description,
          price: draft.price,
          categoryId: draft.categoryId,
          isAvailable: draft.isAvailable,
        }))
      }

      // Varian hanya dikirim kalau memang berubah, karena menyimpannya mengganti id varian
      if (groupsChanged(draft, baseline)) {
        await api(
          `/admin/products/${product.id}/variant-groups`,
          json('PUT', { groups: groupsPayload(draft.groups) }),
        )
      }
      return null
    },
    onSuccess: onClose,
    onSettled: refresh,
  })

  const remove = useMutation({
    mutationFn: () => api<void>(`/admin/products/${productId}`, { method: 'DELETE' }),
    onSuccess: onClose,
    onSettled: refresh,
  })

  const discard = useConfirmTap(onClose)
  const del = useConfirmTap(() => remove.mutate())
  const busy = save.isPending || remove.isPending

  function handleSave(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setSubmitted(true)
    if (hasErrors(validate(draft))) return
    save.mutate()
  }

  function setField<K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function updateGroup(key: string, change: (group: GroupDraft) => GroupDraft) {
    setDraft((current) => ({
      ...current,
      groups: current.groups.map((group) => (group.key === key ? change(group) : group)),
    }))
  }

  function updateVariant(groupKey: string, variantKey: string, patch: Partial<VariantDraft>) {
    updateGroup(groupKey, (group) => ({
      ...group,
      variants: group.variants.map((variant) =>
        variant.key === variantKey ? { ...variant, ...patch } : variant,
      ),
    }))
  }

  const price = toInt(draft.price)
  const priceHint =
    Number.isFinite(price) && price >= 1 ? formatRupiah(price) : 'Isi dengan angka, tanpa titik'

  const footer = (
    <div>
      {(save.isError || remove.isError) && (
        <p role="alert" className="mb-3 text-bahaya">
          {errorText(save.isError ? save.error : remove.error)}
        </p>
      )}
      {submitted && hasErrors(errors) && (
        <p role="alert" className="mb-3 text-bahaya">
          Periksa isian yang bertanda merah.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {product && (
          <Button
            variant={del.armed ? 'strong' : 'quiet'}
            className="mr-auto"
            disabled={busy}
            onClick={del.onClick}
          >
            {del.armed ? 'Ketuk lagi untuk menghapus' : 'Hapus produk'}
          </Button>
        )}
        <div className="ml-auto flex flex-wrap gap-3">
          <Button variant="quiet" disabled={busy} onClick={dirty ? discard.onClick : onClose}>
            {dirty ? (discard.armed ? 'Ketuk lagi untuk membuang' : 'Batal') : 'Tutup'}
          </Button>
          <Button type="submit" form={formId} disabled={busy || !dirty}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </div>
    </div>
  )

  return (
    <Modal
      title={product ? 'Ubah produk' : 'Produk baru'}
      size="lg"
      onClose={onClose}
      dismissable={!dirty && !busy}
      footer={footer}
    >
      <form id={formId} onSubmit={handleSave} noValidate className="space-y-5">
        <TextField
          label="Nama produk"
          value={draft.name}
          maxLength={150}
          error={shown.name}
          onChange={(event) => setField('name', event.target.value)}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            label="Kategori"
            value={draft.categoryId}
            error={shown.categoryId}
            onChange={(event) => setField('categoryId', event.target.value)}
          >
            <option value="">Pilih kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
                {category.isActive ? '' : ' (nonaktif)'}
              </option>
            ))}
          </SelectField>

          <TextField
            label="Harga (Rp)"
            inputMode="numeric"
            placeholder="22000"
            value={draft.price}
            hint={priceHint}
            error={shown.price}
            onChange={(event) => setField('price', event.target.value.replace(/\D/g, ''))}
          />
        </div>

        <div>
          <label htmlFor={descriptionId} className="block font-semibold">
            Deskripsi <span className="font-normal text-debu">(opsional)</span>
          </label>
          <textarea
            id={descriptionId}
            rows={3}
            maxLength={500}
            value={draft.description}
            onChange={(event) => setField('description', event.target.value)}
            className="mt-2 w-full resize-none rounded-xl border border-garis bg-kertas p-3 text-base"
          />
          <p className="mt-1 text-right text-sm text-debu tabular-nums">
            {draft.description.length}/500
          </p>
          {shown.description && (
            <p role="alert" className="text-sm text-bahaya">
              {shown.description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-2xl bg-susu px-4 py-2">
          <div>
            <p className="font-semibold">Tersedia di menu</p>
            <p className="text-sm text-debu">Matikan kalau sedang habis. Produk tidak tampil ke customer.</p>
          </div>
          <Switch
            checked={draft.isAvailable}
            onChange={(next) => setField('isAvailable', next)}
            label="Tersedia di menu"
          />
        </div>

        <section>
          <h3 className="text-lg font-bold">Pilihan varian</h3>
          <p className="mt-1 text-debu">
            Misalnya grup Ukuran dengan pilihan S dan L. Customer memilih satu pilihan per grup.
          </p>
          {shown.general && (
            <p role="alert" className="mt-2 text-sm text-bahaya">
              {shown.general}
            </p>
          )}

          <div className="mt-4 space-y-4">
            {draft.groups.map((group, groupIndex) => (
              <div key={group.key} className="rounded-2xl border border-garis p-4">
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <TextField
                    label={`Nama grup ${groupIndex + 1}`}
                    className="min-w-0 flex-1 basis-48"
                    placeholder="Misalnya: Ukuran"
                    value={group.name}
                    maxLength={100}
                    onChange={(event) =>
                      updateGroup(group.key, (current) => ({ ...current, name: event.target.value }))
                    }
                  />
                  <div className="flex h-14 items-center gap-1">
                    <span className="font-semibold">Wajib dipilih</span>
                    <Switch
                      checked={group.isRequired}
                      onChange={(next) =>
                        updateGroup(group.key, (current) => ({ ...current, isRequired: next }))
                      }
                      label={`Grup ${group.name || groupIndex + 1} wajib dipilih`}
                    />
                  </div>
                </div>

                {shown.groups[group.key] && (
                  <p role="alert" className="mt-2 text-sm text-bahaya">
                    {shown.groups[group.key]}
                  </p>
                )}

                <div className="mt-4">
                  <div className="grid grid-cols-[1fr_9rem_4rem_3rem] gap-3 px-1 text-sm font-semibold text-debu">
                    <span>Nama pilihan</span>
                    <span>Tambahan harga</span>
                    <span className="text-center">Tersedia</span>
                    <span />
                  </div>

                  <ul className="mt-1 space-y-2">
                    {group.variants.map((variant) => (
                      <li key={variant.key}>
                        <div className="grid grid-cols-[1fr_9rem_4rem_3rem] items-center gap-3">
                          <TextField
                            hideLabel
                            label="Nama pilihan"
                            placeholder="Misalnya: L"
                            value={variant.name}
                            maxLength={100}
                            onChange={(event) =>
                              updateVariant(group.key, variant.key, { name: event.target.value })
                            }
                          />
                          <TextField
                            hideLabel
                            label="Tambahan harga"
                            inputMode="numeric"
                            placeholder="0"
                            value={variant.priceAdjustment}
                            onChange={(event) =>
                              updateVariant(group.key, variant.key, {
                                priceAdjustment: event.target.value.replace(/\D/g, ''),
                              })
                            }
                          />
                          <Switch
                            checked={variant.isAvailable}
                            onChange={(next) =>
                              updateVariant(group.key, variant.key, { isAvailable: next })
                            }
                            label={`${variant.name || 'Pilihan'} tersedia`}
                          />
                          <button
                            type="button"
                            aria-label={`Hapus pilihan ${variant.name || ''}`.trim()}
                            onClick={() =>
                              updateGroup(group.key, (current) => ({
                                ...current,
                                variants: current.variants.filter((v) => v.key !== variant.key),
                              }))
                            }
                            className="grid h-12 w-12 place-items-center rounded-full text-debu"
                          >
                            <CloseIcon />
                          </button>
                        </div>
                        {shown.variants[variant.key] && (
                          <p role="alert" className="mt-1 text-sm text-bahaya">
                            {shown.variants[variant.key]}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3 flex flex-wrap gap-3">
                  <Button
                    variant="quiet"
                    disabled={group.variants.length >= 10}
                    onClick={() =>
                      updateGroup(group.key, (current) => ({
                        ...current,
                        variants: [...current.variants, emptyVariant()],
                      }))
                    }
                  >
                    Tambah pilihan
                  </Button>
                  <Button
                    variant="quiet"
                    className="ml-auto"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        groups: current.groups.filter((g) => g.key !== group.key),
                      }))
                    }
                  >
                    Hapus grup
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Button
            variant="quiet"
            className="mt-4"
            disabled={draft.groups.length >= 5}
            onClick={() =>
              setDraft((current) => ({ ...current, groups: [...current.groups, emptyGroup()] }))
            }
          >
            Tambah grup pilihan
          </Button>
        </section>

        {product && (
          <p className="text-sm text-debu">
            Menghapus produk tidak mengubah riwayat pesanan. Kalau hanya sedang habis, cukup matikan
            saklar Tersedia.
          </p>
        )}
      </form>
    </Modal>
  )
}