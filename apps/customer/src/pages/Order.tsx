import { Link, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import { OrderProgress } from '../components/OrderProgress'
import { Steam } from '../components/Steam'
import { ApiError } from '../lib/api'
import { isSafePaymentUrl } from '../lib/checkout'
import { formatRupiah } from '../lib/format'
import { describeOrder, paymentMethodLabel } from '../lib/order-status'
import { orderQuery } from '../lib/queries'

const timeFormat = new Intl.DateTimeFormat('id-ID', {
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
})

export default function Order() {
  const { publicToken = '' } = useParams()
  const { data, error, isPending, isError, refetch } = useQuery(orderQuery(publicToken))

  const notFound = error instanceof ApiError && error.status === 404

  if (isPending) {
    return (
      <>
        <Header />
        <p className="px-5 pt-8 text-debu" aria-busy="true">
          Memuat pesanan...
        </p>
      </>
    )
  }

  if (isError || !data) {
    return (
      <>
        <Header />
        <main className="px-5 pt-8">
          <h1 className="text-2xl font-bold text-kopi">
            {notFound ? 'Pesanan tidak ditemukan' : 'Pesanan belum bisa dibuka'}
          </h1>
          <p className="mt-3 text-debu">
            {notFound
              ? 'Periksa kembali alamat halaman ini, atau kembali ke menu.'
              : (error?.message ?? 'Terjadi kesalahan, coba lagi.')}
          </p>
          {!notFound && (
            <Button className="mt-6" onClick={() => refetch()}>
              Coba lagi
            </Button>
          )}
        </main>
      </>
    )
  }

  const info = describeOrder(data.status, data.paymentStatus)
  const method = paymentMethodLabel(data.payment.method)
  const awaitingPayment = data.status === 'pending' && data.paymentStatus === 'unpaid'
  const resumeUrl =
    awaitingPayment && data.payment.redirectUrl && isSafePaymentUrl(data.payment.redirectUrl)
      ? data.payment.redirectUrl
      : null
  const deadline =
    awaitingPayment && data.expiresAt ? timeFormat.format(new Date(data.expiresAt)) : null

  return (
    <>
      <Header tableNumber={data.tableNumber} />
      <main className="px-5 pb-12 pt-6">
        <p className="text-sm text-debu">Pesanan {data.orderNumber}</p>

        <div aria-live="polite">
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold text-kopi">{info.title}</h1>
            {data.status === 'confirmed' && <Steam className="shrink-0 text-kopi" />}
          </div>
          <p className="mt-2 text-debu">{info.detail}</p>
        </div>

        <OrderProgress status={data.status} />

        {awaitingPayment && (
          <div className="mt-6">
            {resumeUrl && (
              <a
                href={resumeUrl}
                className="inline-flex min-h-14 w-full items-center justify-center rounded-full bg-kopi px-6 font-semibold text-kertas active:opacity-90"
              >
                Lanjutkan pembayaran
              </a>
            )}
            {deadline && (
              <p className="mt-2 text-sm text-debu">
                Bayar sebelum pukul {deadline} WIB. Lewat dari itu, pesanan dibatalkan otomatis.
              </p>
            )}
          </div>
        )}

        <ul className="mt-6 divide-y divide-garis">
          {data.items.map((item, index) => (
            <li key={index} className="flex items-start justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {item.quantity} {item.name}
                </p>
                {item.variants && (
                  <p className="text-sm text-debu">{Object.values(item.variants).join(', ')}</p>
                )}
              </div>
              <p className="shrink-0 tabular-nums">{formatRupiah(item.subtotal)}</p>
            </li>
          ))}
        </ul>

        <div className="mt-2 flex items-baseline justify-between border-t border-garis pt-4">
          <span className="text-debu">Total</span>
          <span className="text-2xl font-bold tabular-nums">{formatRupiah(data.total)}</span>
        </div>
        {data.payment.paidAt && method && (
          <p className="mt-1 text-sm text-debu">Dibayar lewat {method}</p>
        )}

        <Link
          to="/menu"
          className="mt-8 inline-flex min-h-11 items-center rounded-full border border-kopi px-6 font-semibold text-kopi"
        >
          Pesan lagi
        </Link>
      </main>
    </>
  )
}