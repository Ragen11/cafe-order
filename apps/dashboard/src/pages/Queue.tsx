import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { OrderTicket } from '../components/OrderTicket'
import { SoundControl } from '../components/SoundControl'
import { useNow } from '../hooks/useNow'
import { useOrderSound } from '../hooks/useOrderSound'
import { useWakeLock } from '../hooks/useWakeLock'
import { formatClockSeconds } from '../lib/format'
import { activeOrdersQuery } from '../lib/queries'

export default function Queue() {
  const { data, error, isPending, isError, dataUpdatedAt, refetch } = useQuery(activeOrdersQuery)
  const sound = useOrderSound()
  const wakeLock = useWakeLock()
  const now = useNow()

  const orders = data?.orders
  const seen = useRef<Set<number> | null>(null)
  const { play } = sound

  // Bunyi kalau muncul pesanan yang belum pernah terlihat. Muatan pertama tidak berbunyi.
  useEffect(() => {
    if (!orders) return
    const previous = seen.current
    seen.current = new Set(orders.map((order) => order.id))
    if (previous === null) return
    if (orders.some((order) => !previous.has(order.id))) play()
  }, [orders, play])

  let board: React.ReactNode
  if (isPending) {
    board = (
      <div
        className="grid gap-4 rounded-3xl bg-susu p-4 md:grid-cols-2 xl:grid-cols-3"
        aria-busy="true"
        aria-label="Memuat antrean"
      >
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-64 rounded-2xl bg-kertas motion-safe:animate-pulse" />
        ))}
      </div>
    )
  } else if (!orders) {
    board = (
      <div className="rounded-2xl bg-susu p-8">
        <p className="text-xl font-semibold">Antrean belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-5" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (orders.length === 0) {
    board = (
      <div className="rounded-3xl bg-susu p-12 text-center">
        <p className="text-xl font-semibold">Belum ada pesanan</p>
        <p className="mt-1 text-debu">Pesanan yang sudah dibayar akan muncul di sini.</p>
      </div>
    )
  } else {
    board = (
      <ul className="grid gap-4 rounded-3xl bg-susu p-4 md:grid-cols-2 xl:grid-cols-3">
        {orders.map((order) => (
          <OrderTicket key={order.id} order={order} now={now} />
        ))}
      </ul>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-2xl font-bold">Antrean</h1>
          <p className="text-debu">
            {orders ? `${orders.length} pesanan menunggu` : 'Memuat...'}
            {dataUpdatedAt > 0 && (
              <span className="ml-4 text-sm">Diperbarui {formatClockSeconds(dataUpdatedAt)}</span>
            )}
          </p>
        </div>
        <SoundControl sound={sound} />
      </div>

      {isError && orders && (
        <p role="alert" className="mt-4 rounded-xl border border-bahaya p-3 text-bahaya">
          Koneksi terputus. Antrean mungkin tidak terbaru, sedang mencoba lagi.
        </p>
      )}

      {(wakeLock === 'off' || wakeLock === 'unsupported') && (
        <p className="mt-4 text-sm text-debu">
          Layar tablet bisa mati sendiri. Atur waktu layar di pengaturan tablet, atau buka
          dashboard lewat alamat HTTPS.
        </p>
      )}

      <div className="mt-6">{board}</div>
    </>
  )
}