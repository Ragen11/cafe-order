import { useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { ChevronLeftIcon } from '../components/icons'
import { QuantityStepper } from '../components/QuantityStepper'
import { useCartSummary } from '../hooks/useCartSummary'
import { ApiError } from '../lib/api'
import { checkoutErrorMessage, isSafePaymentUrl, submitOrder } from '../lib/checkout'
import { formatRupiah } from '../lib/format'
import { loadLastOrder, saveLastOrder } from '../lib/last-order'
import { menuQuery } from '../lib/queries'
import { clearTableSession, loadTableSession } from '../lib/table-session'
import { useCart } from '../stores/cart'

export default function Cart() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [session] = useState(loadTableSession)
  const [lastOrder] = useState(loadLastOrder)
  const [notes, setNotes] = useState('')
  const inFlight = useRef(false)

  const lines = useCart((state) => state.lines)
  const setQuantity = useCart((state) => state.setQuantity)
  const remove = useCart((state) => state.remove)
  const clear = useCart((state) => state.clear)
  const { resolved, missing, itemCount, total, isPending, isError, error, refetch } =
    useCartSummary()

  const checkout = useMutation({
    mutationFn: () =>
      submitOrder({
        queryClient,
        tableToken: session?.token ?? '',
        lines,
        expectedTotal: total,
        notes,
      }),
    onSuccess: (order) => {
      // Order sudah tersimpan di server, jadi keranjang boleh dikosongkan
      clear()
      saveLastOrder(order.publicToken)

      if (isSafePaymentUrl(order.payment.redirectUrl)) {
        window.location.assign(order.payment.redirectUrl)
      } else {
        navigate(`/order/${order.publicToken}`, { replace: true })
      }
    },
    onError: (err) => {
      if (!(err instanceof ApiError)) return
      if (err.code === 'TABLE_NOT_FOUND') clearTableSession()
      if (err.code === 'PRODUCT_UNAVAILABLE' || err.code === 'INVALID_VARIANT') {
        void queryClient.invalidateQueries({ queryKey: menuQuery.queryKey })
      }
    },
    onSettled: () => {
      inFlight.current = false
    },
  })

  function handleCheckout() {
    // Penjaga tambahan kalau tombol diketuk dua kali dengan sangat cepat
    if (inFlight.current || checkout.isSuccess) return
    inFlight.current = true
    checkout.mutate()
  }

  if (!session) return <Navigate to="/" replace />

  let body: ReactNode
  let bar: ReactNode = null

  if (checkout.isSuccess) {
    const { payment, publicToken } = checkout.data
    body = (
      <div className="px-5 pt-6" role="status">
        <p className="text-lg font-semibold">Mengalihkan ke halaman pembayaran...</p>
        <p className="mt-2 text-debu">Kalau halaman tidak berpindah sendiri:</p>
        <div className="mt-3 flex flex-col items-start">
          {isSafePaymentUrl(payment.redirectUrl) && (
            <a
              href={payment.redirectUrl}
              className="inline-flex min-h-11 items-center font-semibold text-kopi underline"
            >
              Buka halaman pembayaran
            </a>
          )}
          <Link
            to={`/order/${publicToken}`}
            className="inline-flex min-h-11 items-center font-semibold text-kopi underline"
          >
            Lihat status pesanan
          </Link>
        </div>
      </div>
    )
  } else if (lines.length === 0) {
    body = (
      <div className="px-5 pt-6">
        <p className="text-lg font-semibold">Keranjangmu masih kosong</p>
        <p className="mt-1 text-debu">Pilih menu dulu, nanti muncul di sini.</p>
        <div className="mt-5 flex flex-col items-start gap-1">
          <Link
            to="/menu"
            className="inline-flex min-h-11 items-center rounded-full bg-kopi px-6 font-semibold text-kertas"
          >
            Lihat menu
          </Link>
          {lastOrder && (
            <Link
              to={`/order/${lastOrder}`}
              className="inline-flex min-h-11 items-center font-semibold text-kopi underline"
            >
              Lihat pesanan terakhir
            </Link>
          )}
        </div>
      </div>
    )
  } else if (isPending) {
    body = (
      <div className="px-5 pt-4" aria-busy="true" aria-label="Memuat keranjang">
        {[0, 1].map((i) => (
          <div key={i} className="py-4">
            <div className="h-4 w-1/2 rounded bg-susu motion-safe:animate-pulse" />
            <div className="mt-2 h-3 w-1/3 rounded bg-susu motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    )
  } else if (isError) {
    body = (
      <div className="px-5 pt-6">
        <p className="text-lg font-semibold">Keranjang belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-5" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else {
    const canOrder = resolved.length > 0 && missing.length === 0

    body = (
      <>
        <ul className="divide-y divide-garis px-5">
          {resolved.map(({ line, product, variants, unitPrice, total: lineTotal }) => (
            <li key={line.key} className="py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold">{product.name}</p>
                  {variants.length > 0 && (
                    <p className="mt-0.5 text-sm text-debu">
                      {variants.map((v) => `${v.groupName} ${v.variant.name}`).join(', ')}
                    </p>
                  )}
                  <p className="mt-0.5 text-sm text-debu">{formatRupiah(unitPrice)} per item</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{formatRupiah(lineTotal)}</p>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => remove(line.key)}
                  className="min-h-11 text-sm font-semibold text-debu underline"
                >
                  Hapus
                </button>
                <QuantityStepper
                  value={line.quantity}
                  onChange={(quantity) => setQuantity(line.key, quantity)}
                />
              </div>
            </li>
          ))}

          {missing.map((line) => (
            <li key={line.key} className="py-4">
              <p className="font-semibold">{line.name}</p>
              <p className="mt-0.5 text-sm text-bahaya">Tidak tersedia lagi</p>
              <button
                type="button"
                onClick={() => remove(line.key)}
                className="min-h-11 text-sm font-semibold text-debu underline"
              >
                Hapus
              </button>
            </li>
          ))}
        </ul>

        <div className="px-5">
          <Link
            to="/menu"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-kopi underline"
          >
            Tambah menu lain
          </Link>
        </div>

        <div className="mx-5 mt-4 flex items-baseline justify-between border-t border-garis pt-4">
          <span className="text-debu">Total ({itemCount} item)</span>
          <span className="text-2xl font-bold tabular-nums">{formatRupiah(total)}</span>
        </div>

        <div className="mx-5 mt-6">
          <label htmlFor="catatan" className="font-semibold">
            Catatan <span className="font-normal text-debu">(opsional)</span>
          </label>
          <textarea
            id="catatan"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={200}
            rows={2}
            placeholder="Misalnya: gula sedikit"
            className="mt-2 w-full resize-none rounded-xl border border-garis bg-kertas p-3 text-base placeholder:text-debu"
          />
          <p className="mt-1 text-right text-sm text-debu tabular-nums">{notes.length}/200</p>
        </div>

        {missing.length > 0 && (
          <p className="mx-5 mt-3 text-sm text-bahaya">
            Ada item yang tidak tersedia lagi. Hapus dulu sebelum memesan.
          </p>
        )}
        {checkout.isError && (
          <p role="alert" className="mx-5 mt-3 text-bahaya">
            {checkoutErrorMessage(checkout.error)}
          </p>
        )}
        <p className="mx-5 mt-3 text-sm text-debu">
          Setelah menekan tombol, kamu akan diarahkan ke halaman pembayaran.
        </p>
      </>
    )

    bar = (
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[30rem] border-t border-garis bg-kertas px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button
          size="lg"
          className="flex w-full items-center justify-between"
          disabled={!canOrder || checkout.isPending}
          onClick={handleCheckout}
        >
          <span>{checkout.isPending ? 'Menyiapkan pembayaran...' : 'Pesan & bayar'}</span>
          <span className="tabular-nums">{formatRupiah(total)}</span>
        </Button>
      </div>
    )
  }

  return (
    <>
      <header className="flex items-center gap-1 px-3 pb-2 pt-4">
        <Link
          to="/menu"
          aria-label="Kembali ke menu"
          className="grid h-11 w-11 place-items-center rounded-full text-kopi"
        >
          <ChevronLeftIcon />
        </Link>
        <h1 className="text-xl font-bold">Keranjang</h1>
      </header>
      <main className={bar ? 'pb-36' : 'pb-10'}>{body}</main>
      {bar}
    </>
  )
}