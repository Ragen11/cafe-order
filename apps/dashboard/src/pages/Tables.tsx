import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AddTablesModal } from '../components/AddTablesModal'
import { Button, buttonStyle } from '../components/Button'
import { Switch } from '../components/Switch'
import { TableManageModal } from '../components/TableManageModal'
import { TableQr } from '../components/TableQr'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { adminTablesQuery } from '../lib/queries'
import { devHostOf } from '../lib/tables'
import type { AdminTable } from '../lib/types'

function TableCard({ table, onManage }: { table: AdminTable; onManage: () => void }) {
  const queryClient = useQueryClient()
  const toggle = useMutation({
    mutationFn: (isActive: boolean) =>
      api(`/admin/tables/${table.id}`, json('PATCH', { isActive })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  return (
    <li className="rounded-2xl border border-garis p-4">
      <div className="flex items-start gap-4">
        <TableQr
          table={table}
          className={`h-24 w-24 shrink-0 rounded-lg border border-garis bg-white p-1 ${
            table.isActive ? '' : 'opacity-40'
          }`}
        />
        <div className="min-w-0 flex-1">
          <p className={`text-2xl font-bold ${table.isActive ? 'text-kopi' : 'text-debu'}`}>
            Meja {table.tableNumber}
          </p>
          <p className="text-sm text-debu">
            {table.isActive ? 'Aktif' : 'Nonaktif, tidak bisa dipakai memesan'}
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center">
          <Switch
            checked={table.isActive}
            onChange={(next) => toggle.mutate(next)}
            label={`Meja ${table.tableNumber} aktif`}
            disabled={toggle.isPending}
          />
          <span className="text-sm font-semibold">Aktif</span>
        </div>
        <Button variant="quiet" onClick={onManage}>
          Kelola
        </Button>
      </div>

      {toggle.isError && (
        <p role="alert" className="mt-2 text-sm text-bahaya">
          {errorText(toggle.error)}
        </p>
      )}
    </li>
  )
}

export default function Tables() {
  const { data, error, isPending, isError, refetch } = useQuery(adminTablesQuery)
  const [adding, setAdding] = useState(false)
  const [managingId, setManagingId] = useState<number | null>(null)

  const tables = data?.tables
  const devHost = tables?.map((table) => devHostOf(table.orderUrl)).find(Boolean)

  let content: ReactNode
  if (isPending) {
    content = (
      <div
        className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        aria-busy="true"
        aria-label="Memuat meja"
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-40 rounded-2xl bg-susu motion-safe:animate-pulse" />
        ))}
      </div>
    )
  } else if (isError || !tables) {
    content = (
      <div className="mt-6">
        <p className="font-semibold">Daftar meja belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-4" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (tables.length === 0) {
    content = (
      <div className="mt-6 rounded-3xl bg-susu p-10 text-center">
        <p className="text-xl font-semibold">Belum ada meja</p>
        <p className="mt-1 text-debu">Tambahkan meja, lalu cetak QR-nya.</p>
        <Button className="mt-5" onClick={() => setAdding(true)}>
          Tambah meja
        </Button>
      </div>
    )
  } else {
    content = (
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {tables.map((table) => (
          <TableCard key={table.id} table={table} onManage={() => setManagingId(table.id)} />
        ))}
      </ul>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Meja</h1>
          {tables && (
            <p className="text-debu">
              {tables.length} meja, {tables.filter((table) => table.isActive).length} aktif
            </p>
          )}
        </div>
        <div className="flex gap-3">
          <Link to="/meja/cetak" className={buttonStyle('quiet')}>
            Cetak QR
          </Link>
          <Button onClick={() => setAdding(true)}>Meja baru</Button>
        </div>
      </div>

      {devHost && (
        <p role="alert" className="mt-5 rounded-xl border border-bahaya p-4 text-bahaya">
          QR di bawah ini masih mengarah ke <strong>{devHost}</strong>, alamat untuk percobaan.
          Jangan dicetak dulu. Ganti <code>FRONTEND_URL</code> di server dengan alamat resmi cafe,
          lalu muat ulang halaman ini.
        </p>
      )}

      {content}

      {adding && <AddTablesModal onClose={() => setAdding(false)} />}
      {managingId !== null && (
        <TableManageModal tableId={managingId} onClose={() => setManagingId(null)} />
      )}
    </>
  )
}