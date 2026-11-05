import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../lib/api'
import {
  formatClock,
  formatElapsed,
  formatRupiah,
  paymentMethodLabel,
} from '../lib/format'
import { activeOrdersQuery } from '../lib/queries'
import type { ActiveOrdersResponse, CashierOrder, CompleteOrderResponse } from '../lib/types'
import { Button } from './Button'

// Setelah selama ini menunggu, tiket ditandai "Lama". Angkanya perlu disepakati dengan client.
const LATE_AFTER_MINUTES = 10

function completeErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'Pesanan ini belum bisa diselesaikan. Antrean sudah diperbarui.'
    if (error.status === 404) return 'Pesanan tidak ditemukan. Antrean sudah diperbarui.'
    if (error.code === 'NETWORK_ERROR') return 'Belum tersimpan. Periksa koneksi lalu coba lagi.'
  }
  return 'Belum bisa diselesaikan. Coba lagi.'
}

export function OrderTicket({ order, now }: { order: CashierOrder; now: number }) {
  const queryClient = useQueryClient()
  const [armed, setArmed] = useState(false)

  const complete = useMutation({
    mutationFn: () =>
      api<CompleteOrderResponse>(`/cashier/orders/${order.id}/complete`, { method: 'PATCH' }),
    onSuccess: async () => {
      // Batalkan pemeriksaan yang sedang berjalan, supaya jawaban lamanya tidak memunculkan tiket ini lagi
      await queryClient.cancelQueries({ queryKey: activeOrdersQuery.queryKey })
      queryClient.setQueryData<ActiveOrdersResponse>(activeOrdersQuery.queryKey, (old) =>
        old ? { orders: old.orders.filter((item) => item.id !== order.id) } : old,
      )
      void queryClient.invalidateQueries({ queryKey: ['cashier', 'history'] })
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        void queryClient.invalidateQueries({ queryKey: activeOrdersQuery.queryKey })
      }
    },
  })

  // Ketukan pertama hanya "mengunci": kembali ke semula kalau tidak diketuk lagi dalam 4 detik
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4_000)
    return () => clearTimeout(timer)
  }, [armed])

  function handleComplete() {
    if (complete.isPending) return
    if (!armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    complete.mutate()
  }

  const paidAt = new Date(order.paidAt ?? order.createdAt).getTime()
  const minutes = Math.max(0, Math.floor((now - paidAt) / 60_000))
  const isNew = now - paidAt < 60_000
  const isLate = minutes >= LATE_AFTER_MINUTES
  const method = paymentMethodLabel(order.paymentMethod)

  return (
    <li className="flex flex-col rounded-2xl border border-garis bg-kertas p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-3xl font-bold text-kopi">Meja {order.tableNumber}</h2>
        {isNew && (
          <span className="rounded-full bg-kopi px-3 py-1 text-sm font-semibold text-kertas">
            Baru
          </span>
        )}
      </div>

      <p className="mt-1 flex gap-4 text-sm text-debu">
        <span>{order.orderNumber}</span>
        <span>Dibayar {formatClock(order.paidAt ?? order.createdAt)}</span>
      </p>

      <p className={`mt-2 ${isLate ? 'font-bold text-bahaya' : 'text-debu'}`}>
        {minutes === 0 ? 'Baru masuk' : `Menunggu ${formatElapsed(minutes)}`}
        {isLate && (
          <span className="ml-2 rounded bg-bahaya px-2 py-0.5 text-sm font-semibold text-kertas">
            Lama
          </span>
        )}
      </p>

      <ul className="mt-4 space-y-3 border-t border-dashed border-garis pt-4">
        {order.items.map((item, index) => (
          <li key={index} className="flex gap-3">
            <span className="w-10 shrink-0 text-xl font-bold tabular-nums">{item.quantity}×</span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold">{item.name}</span>
              {item.variants && (
                <span className="block text-debu">
                  {Object.entries(item.variants)
                    .map(([group, value]) => `${group} ${value}`)
                    .join(', ')}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>

      {order.notes && (
        <div className="mt-4 rounded-xl bg-susu p-3">
          <p className="text-sm font-semibold text-kopi">Catatan</p>
          <p>{order.notes}</p>
        </div>
      )}

      <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-garis pt-4 text-sm">
        <span className="text-debu">{method ?? 'Sudah dibayar'}</span>
        <span className="font-semibold tabular-nums">{formatRupiah(order.total)}</span>
      </div>

      {complete.isError && (
        <p role="alert" className="mt-3 text-bahaya">
          {completeErrorMessage(complete.error)}
        </p>
      )}

      <Button
        size="lg"
        variant={armed ? 'strong' : 'primary'}
        className="mt-4 w-full"
        disabled={complete.isPending}
        onClick={handleComplete}
      >
        {complete.isPending ? 'Menyimpan...' : armed ? 'Ketuk lagi untuk selesai' : 'Selesai'}
      </Button>
    </li>
  )
}