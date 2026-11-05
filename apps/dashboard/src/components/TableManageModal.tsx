import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useConfirmTap } from '../hooks/useConfirmTap'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { adminTablesQuery } from '../lib/queries'
import { normalizeTableNumber, qrSrc, tableNumberError } from '../lib/tables'
import { Button, buttonStyle } from './Button'
import { Modal } from './Modal'
import { Switch } from './Switch'
import { TableQr } from './TableQr'
import { TextField } from './TextField'

export function TableManageModal({ tableId, onClose }: { tableId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data } = useQuery(adminTablesQuery)
  const table = data?.tables.find((item) => item.id === tableId)

  const [name, setName] = useState(() => table?.tableNumber ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const shared = {
    onMutate: () => {
      setMessage(null)
      setNotice(null)
    },
    onError: (error: unknown) => setMessage(errorText(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  }

  const rename = useMutation({
    mutationFn: (tableNumber: string) =>
      api(`/admin/tables/${tableId}`, json('PATCH', { tableNumber })),
    ...shared,
    onSuccess: (_result, tableNumber) => {
      setName(tableNumber)
      setNotice('Nomor meja diperbarui.')
    },
  })

  const toggle = useMutation({
    mutationFn: (isActive: boolean) => api(`/admin/tables/${tableId}`, json('PATCH', { isActive })),
    ...shared,
  })

  const regenerate = useMutation({
    mutationFn: () => api(`/admin/tables/${tableId}/regenerate-token`, { method: 'POST' }),
    ...shared,
    onSuccess: () =>
      setNotice(
        'QR baru sudah dibuat. QR yang lama langsung tidak berlaku, jadi stiker di meja ini perlu diganti.',
      ),
  })

  const remove = useMutation({
    mutationFn: () => api<void>(`/admin/tables/${tableId}`, { method: 'DELETE' }),
    ...shared,
    onSuccess: onClose,
  })

  const regen = useConfirmTap(() => regenerate.mutate())
  const del = useConfirmTap(() => remove.mutate())

  if (!table) return null

  const busy = rename.isPending || toggle.isPending || regenerate.isPending || remove.isPending
  const normalized = normalizeTableNumber(name)
  const nameError = name.length > 0 ? tableNumberError(name) : undefined
  const canRename = !nameError && normalized.length > 0 && normalized !== table.tableNumber

  function handleRename(event: FormEvent) {
    event.preventDefault()
    if (canRename && !busy) rename.mutate(normalized)
  }

  return (
    <Modal
      title={`Meja ${table.tableNumber}`}
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button onClick={onClose}>Tutup</Button>
        </div>
      }
    >
      {message && (
        <p role="alert" className="mb-4 rounded-xl border border-bahaya p-3 text-bahaya">
          {message}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 rounded-xl bg-susu p-3 font-semibold text-kopi">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-6">
        <div className="shrink-0">
          <TableQr
            table={table}
            className={`h-64 w-64 rounded-xl border border-garis bg-white p-2 ${
              table.isActive ? '' : 'opacity-40'
            }`}
          />
          <a href={qrSrc(table, true)} download className={buttonStyle('quiet', 'md', 'mt-3 w-full')}>
            Unduh PNG
          </a>
        </div>

        <div className="min-w-0 flex-1 basis-64 space-y-6">
          <form onSubmit={handleRename} noValidate className="flex items-start gap-3">
            <TextField
              label="Nomor meja"
              className="min-w-0 flex-1"
              value={name}
              maxLength={10}
              error={nameError}
              autoCapitalize="characters"
              onChange={(event) => setName(event.target.value.toUpperCase())}
            />
            <Button type="submit" className="mt-8" disabled={!canRename || busy}>
              Simpan
            </Button>
          </form>

          <div className="flex items-center justify-between gap-4 rounded-2xl bg-susu px-4 py-2">
            <div>
              <p className="font-semibold">Meja aktif</p>
              <p className="text-sm text-debu">
                Meja yang nonaktif tidak bisa dipakai memesan. QR-nya menampilkan "QR ini tidak
                berlaku".
              </p>
            </div>
            <Switch
              checked={table.isActive}
              onChange={(next) => toggle.mutate(next)}
              label={`Meja ${table.tableNumber} aktif`}
              disabled={busy}
            />
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-6 border-t border-garis pt-6">
        <div>
          <h3 className="font-bold">Buat ulang QR</h3>
          <p className="mt-1 text-debu">
            Pakai kalau stiker hilang atau QR-nya sampai ke orang yang tidak seharusnya. QR yang lama
            langsung tidak bisa dipakai memesan, dan stiker di meja ini harus dicetak ulang.
          </p>
          <Button
            variant={regen.armed ? 'strong' : 'quiet'}
            className="mt-3"
            disabled={busy}
            onClick={regen.onClick}
          >
            {regen.armed ? 'Ketuk lagi untuk membuat ulang' : 'Buat ulang QR'}
          </Button>
        </div>

        <div>
          <h3 className="font-bold">Hapus meja</h3>
          <p className="mt-1 text-debu">
            Hanya bisa kalau meja belum pernah dipakai memesan. Kalau sudah pernah, nonaktifkan saja.
          </p>
          <Button
            variant={del.armed ? 'strong' : 'quiet'}
            className="mt-3"
            disabled={busy}
            onClick={del.onClick}
          >
            {del.armed ? 'Ketuk lagi untuk menghapus' : 'Hapus meja'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}