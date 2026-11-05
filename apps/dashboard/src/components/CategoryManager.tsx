import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { adminCategoriesQuery } from '../lib/queries'
import type { AdminCategory } from '../lib/types'
import { useConfirmTap } from '../hooks/useConfirmTap'
import { Button } from './Button'
import { ArrowDownIcon, ArrowUpIcon } from './icons'
import { Modal } from './Modal'
import { Switch } from './Switch'
import { TextField } from './TextField'

function CategoryRow({
  category,
  isFirst,
  isLast,
  busy,
  onRename,
  onToggle,
  onMove,
  onDelete,
}: {
  category: AdminCategory
  isFirst: boolean
  isLast: boolean
  busy: boolean
  onRename: (name: string, done: () => void) => void
  onToggle: (isActive: boolean) => void
  onMove: (delta: -1 | 1) => void
  onDelete: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(category.name)
  const del = useConfirmTap(onDelete)

  const trimmed = name.trim()
  const canSave = trimmed.length > 0 && trimmed.length <= 100 && trimmed !== category.name

  function save(event: FormEvent) {
    event.preventDefault()
    if (canSave && !busy) onRename(trimmed, () => setEditing(false))
  }

  const arrowClass =
    'grid h-12 w-12 place-items-center rounded-full border border-garis text-kopi disabled:opacity-40'

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div className="flex gap-1">
        <button
          type="button"
          aria-label={`Naikkan ${category.name}`}
          className={arrowClass}
          disabled={busy || isFirst}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon />
        </button>
        <button
          type="button"
          aria-label={`Turunkan ${category.name}`}
          className={arrowClass}
          disabled={busy || isLast}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon />
        </button>
      </div>

      {editing ? (
        <form onSubmit={save} className="flex min-w-0 flex-1 basis-56 items-center gap-2">
          <TextField
            hideLabel
            label={`Nama kategori ${category.name}`}
            className="min-w-0 flex-1"
            value={name}
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" disabled={!canSave || busy}>
            Simpan
          </Button>
          <Button
            variant="quiet"
            disabled={busy}
            onClick={() => {
              setName(category.name)
              setEditing(false)
            }}
          >
            Batal
          </Button>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1 basis-40">
            <p className={`text-lg font-semibold ${category.isActive ? '' : 'text-debu'}`}>
              {category.name}
            </p>
            <p className="text-sm text-debu">
              {category.productCount === 0 ? 'Belum ada produk' : `${category.productCount} produk`}
              {!category.isActive && ', disembunyikan dari customer'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              checked={category.isActive}
              onChange={onToggle}
              label={`${category.name} aktif`}
              disabled={busy}
            />
            <span className="w-12 text-sm font-semibold">
              {category.isActive ? 'Aktif' : 'Mati'}
            </span>
            <Button variant="quiet" disabled={busy} onClick={() => setEditing(true)}>
              Ubah
            </Button>
            <Button
              variant={del.armed ? 'strong' : 'quiet'}
              disabled={busy || category.productCount > 0}
              onClick={del.onClick}
            >
              {del.armed ? 'Ketuk lagi' : 'Hapus'}
            </Button>
          </div>
        </>
      )}
    </li>
  )
}

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data, error, isPending, isError, refetch } = useQuery(adminCategoriesQuery)
  const [message, setMessage] = useState<string | null>(null)
  const [newName, setNewName] = useState('')

  // Pesan kesalahan dan penyegaran data dipakai bersama oleh semua aksi
  const shared = {
    onMutate: () => setMessage(null),
    onError: (err: unknown) => setMessage(errorText(err)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  }

  const add = useMutation({
    mutationFn: (name: string) => api('/admin/categories', json('POST', { name })),
    ...shared,
    onSuccess: () => setNewName(''),
  })

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: { name?: string; isActive?: boolean } }) =>
      api(`/admin/categories/${id}`, json('PATCH', patch)),
    ...shared,
  })

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api('/admin/categories/order', json('PUT', { ids })),
    ...shared,
  })

  const remove = useMutation({
    mutationFn: (id: number) => api<void>(`/admin/categories/${id}`, { method: 'DELETE' }),
    ...shared,
  })

  const busy = add.isPending || update.isPending || reorder.isPending || remove.isPending
  const categories = data?.categories

  function move(index: number, delta: -1 | 1) {
    if (!categories) return
    const target = index + delta
    if (target < 0 || target >= categories.length) return

    const ids = categories.map((category) => category.id)
    const swapped = [...ids]
    swapped[index] = ids[target]
    swapped[target] = ids[index]
    reorder.mutate(swapped)
  }

  function handleAdd(event: FormEvent) {
    event.preventDefault()
    const name = newName.trim()
    if (!name || busy) return
    add.mutate(name)
  }

  let list
  if (isPending) {
    list = (
      <p className="mt-4 text-debu" aria-busy="true">
        Memuat kategori...
      </p>
    )
  } else if (isError || !categories) {
    list = (
      <div className="mt-4">
        <p className="text-bahaya">{error?.message ?? 'Kategori belum bisa dimuat.'}</p>
        <Button className="mt-3" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (categories.length === 0) {
    list = <p className="mt-4 text-debu">Belum ada kategori. Tambahkan yang pertama di bawah.</p>
  } else {
    list = (
      <ul className="mt-2 divide-y divide-garis">
        {categories.map((category, index) => (
          <CategoryRow
            key={category.id}
            category={category}
            isFirst={index === 0}
            isLast={index === categories.length - 1}
            busy={busy}
            onRename={(name, done) =>
              update.mutate({ id: category.id, patch: { name } }, { onSuccess: done })
            }
            onToggle={(isActive) => update.mutate({ id: category.id, patch: { isActive } })}
            onMove={(delta) => move(index, delta)}
            onDelete={() => remove.mutate(category.id)}
          />
        ))}
      </ul>
    )
  }

  return (
    <Modal
      title="Kelola kategori"
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button onClick={onClose}>Selesai</Button>
        </div>
      }
    >
      <p className="text-debu">
        Urutan di sini adalah urutan tab di menu customer. Kategori yang tidak aktif disembunyikan
        dari customer. Kategori hanya bisa dihapus kalau tidak punya produk.
      </p>

      {message && (
        <p role="alert" className="mt-4 rounded-xl border border-bahaya p-3 text-bahaya">
          {message}
        </p>
      )}

      {list}

      <form onSubmit={handleAdd} className="mt-6 flex items-end gap-3 border-t border-garis pt-5">
        <TextField
          label="Kategori baru"
          className="min-w-0 flex-1"
          placeholder="Misalnya: Minuman dingin"
          value={newName}
          maxLength={100}
          onChange={(event) => setNewName(event.target.value)}
        />
        <Button type="submit" disabled={busy || newName.trim().length === 0}>
          Tambah
        </Button>
      </form>
    </Modal>
  )
}