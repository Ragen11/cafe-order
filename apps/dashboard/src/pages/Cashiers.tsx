import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { CashierModal } from '../components/CashierModal'
import { ResetPasswordModal } from '../components/ResetPasswordModal'
import { Switch } from '../components/Switch'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { formatDate } from '../lib/format'
import { adminCashiersQuery } from '../lib/queries'
import type { AdminCashier } from '../lib/types'

function CashierRow({
  cashier,
  onEdit,
  onReset,
}: {
  cashier: AdminCashier
  onEdit: () => void
  onReset: () => void
}) {
  const queryClient = useQueryClient()
  const [confirmingOff, setConfirmingOff] = useState(false)

  const toggle = useMutation({
    mutationFn: (isActive: boolean) =>
      api(`/admin/cashiers/${cashier.id}`, json('PATCH', { isActive })),
    onSuccess: () => setConfirmingOff(false),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className={`text-lg font-semibold ${cashier.isActive ? '' : 'text-debu'}`}>
            {cashier.name}
          </p>
          <p className="text-debu">{cashier.email}</p>
          <p className="text-sm text-debu">
            Dibuat {formatDate(cashier.createdAt)}
            {!cashier.isActive && ', tidak bisa masuk'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Switch
            checked={cashier.isActive}
            onChange={(next) => (next ? toggle.mutate(true) : setConfirmingOff(true))}
            label={`${cashier.name} aktif`}
            disabled={toggle.isPending}
          />
          <span className="w-12 text-sm font-semibold">{cashier.isActive ? 'Aktif' : 'Mati'}</span>
          <Button variant="quiet" onClick={onEdit}>
            Ubah
          </Button>
          <Button variant="quiet" onClick={onReset}>
            Reset password
          </Button>
        </div>
      </div>

      {confirmingOff && (
        <div role="alert" className="mt-3 rounded-xl border border-bahaya p-4">
          <p className="font-semibold">Nonaktifkan {cashier.name}?</p>
          <p className="mt-1 text-debu">
            Kalau sedang masuk di perangkat mana pun, kasir ini langsung keluar dan tidak bisa masuk
            lagi sampai diaktifkan kembali.
          </p>
          <div className="mt-3 flex gap-3">
            <Button variant="strong" disabled={toggle.isPending} onClick={() => toggle.mutate(false)}>
              {toggle.isPending ? 'Menyimpan...' : 'Ya, nonaktifkan'}
            </Button>
            <Button variant="quiet" disabled={toggle.isPending} onClick={() => setConfirmingOff(false)}>
              Batal
            </Button>
          </div>
        </div>
      )}

      {toggle.isError && (
        <p role="alert" className="mt-2 text-sm text-bahaya">
          {errorText(toggle.error)}
        </p>
      )}
    </li>
  )
}

export default function Cashiers() {
  const { data, error, isPending, isError, refetch } = useQuery(adminCashiersQuery)
  const [editing, setEditing] = useState<AdminCashier | 'new' | null>(null)
  const [resetting, setResetting] = useState<AdminCashier | null>(null)

  const cashiers = data?.cashiers

  let content: ReactNode
  if (isPending) {
    content = (
      <div className="mt-6 space-y-3" aria-busy="true" aria-label="Memuat akun kasir">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-susu motion-safe:animate-pulse" />
        ))}
      </div>
    )
  } else if (isError || !cashiers) {
    content = (
      <div className="mt-6">
        <p className="font-semibold">Akun kasir belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-4" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (cashiers.length === 0) {
    content = (
      <div className="mt-6 rounded-3xl bg-susu p-10 text-center">
        <p className="text-xl font-semibold">Belum ada akun kasir</p>
        <p className="mt-1 text-debu">Buat akun supaya kasir bisa masuk ke dashboard.</p>
        <Button className="mt-5" onClick={() => setEditing('new')}>
          Kasir baru
        </Button>
      </div>
    )
  } else {
    content = (
      <ul className="mt-4 divide-y divide-garis">
        {cashiers.map((cashier) => (
          <CashierRow
            key={cashier.id}
            cashier={cashier}
            onEdit={() => setEditing(cashier)}
            onReset={() => setResetting(cashier)}
          />
        ))}
      </ul>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Akun kasir</h1>
          {cashiers && (
            <p className="text-debu">
              {cashiers.length} akun, {cashiers.filter((cashier) => cashier.isActive).length} aktif
            </p>
          )}
        </div>
        <Button onClick={() => setEditing('new')}>Kasir baru</Button>
      </div>

      {content}

      {editing && (
        <CashierModal
          key={editing === 'new' ? 'new' : editing.id}
          cashier={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {resetting && <ResetPasswordModal cashier={resetting} onClose={() => setResetting(null)} />}
    </>
  )
}