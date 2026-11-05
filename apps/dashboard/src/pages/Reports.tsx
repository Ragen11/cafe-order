import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { DailyChart } from '../components/DailyChart'
import { DateRangeFilter } from '../components/DateRangeFilter'
import { TransactionItem } from '../components/TransactionItem'
import { downloadFile } from '../lib/download'
import { errorText } from '../lib/errors'
import { formatRupiah, jakartaDate, paymentMethodLabel } from '../lib/format'
import {
  reportSummaryQuery,
  reportTransactionsQuery,
  type TransactionFilters,
} from '../lib/queries'
import type { PaymentStatus } from '../lib/types'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const STATUS_OPTIONS: { value: PaymentStatus | undefined; label: string }[] = [
  { value: undefined, label: 'Semua' },
  { value: 'paid', label: 'Dibayar' },
  { value: 'unpaid', label: 'Belum dibayar' },
  { value: 'failed', label: 'Gagal' },
  { value: 'expired', label: 'Kedaluwarsa' },
  { value: 'refunded', label: 'Dikembalikan' },
]

function readFilters(params: URLSearchParams, today: string): TransactionFilters {
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const status = params.get('status')
  const page = Number(params.get('page'))

  return {
    // Awal bulan ini sampai hari ini
    from: DATE_PATTERN.test(from) ? from : `${today.slice(0, 8)}01`,
    to: DATE_PATTERN.test(to) ? to : today,
    status: STATUS_OPTIONS.find((option) => option.value === status)?.value,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

function Stat({
  label,
  value,
  primary = false,
}: {
  label: string
  value: string
  primary?: boolean
}) {
  return (
    <div className={`rounded-2xl p-5 ${primary ? 'bg-kopi text-kertas' : 'bg-susu'}`}>
      <dt className={primary ? '' : 'text-debu'}>{label}</dt>
      <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
    </div>
  )
}

function Skeleton({ rows, label }: { rows: number; label: string }) {
  return (
    <div className="mt-6 space-y-3" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 rounded-xl bg-susu motion-safe:animate-pulse" />
      ))}
    </div>
  )
}

export default function Reports() {
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => jakartaDate(new Date()))
  const filters = readFilters(params, today)
  const range = { from: filters.from, to: filters.to }

  const summary = useQuery(reportSummaryQuery(range))
  const transactions = useQuery(reportTransactionsQuery(filters))
  const exportFile = useMutation({ mutationFn: (url: string) => downloadFile(url) })

  function update(next: Partial<TransactionFilters>) {
    const merged: TransactionFilters = { ...filters, page: 1, ...next }
    const search = new URLSearchParams({
      from: merged.from,
      to: merged.to,
      page: String(merged.page),
    })
    if (merged.status) search.set('status', merged.status)
    setParams(search, { replace: true })
  }

  const query = new URLSearchParams(range).toString()
  const xlsxUrl = `/api/admin/reports/export.xlsx?${query}`
  const csvUrl = (type: 'transactions' | 'items' | 'products') =>
    `/api/admin/reports/export.csv?${query}&type=${type}`

  // ----- Ringkasan -----
  let summaryBlock: ReactNode
  if (summary.isPending) {
    summaryBlock = <Skeleton rows={3} label="Memuat ringkasan" />
  } else if (summary.isError || !summary.data) {
    summaryBlock = (
      <div className="mt-6">
        <p className="font-semibold">Ringkasan belum bisa dibuka</p>
        <p className="mt-1 text-debu">{summary.error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-4" onClick={() => summary.refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else {
    const data = summary.data
    const { totals, refunds } = data
    const maxQuantity = data.topProducts[0]?.quantity ?? 1

    summaryBlock = (
      <div
        className={`mt-6 ${summary.isPlaceholderData ? 'opacity-60' : ''}`}
        aria-busy={summary.isPlaceholderData}
      >
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat primary label="Pendapatan" value={formatRupiah(totals.revenue)} />
          <Stat label="Pesanan dibayar" value={String(totals.orders)} />
          <Stat label="Produk terjual" value={String(totals.itemsSold)} />
          <Stat label="Rata-rata per pesanan" value={formatRupiah(totals.averageOrder)} />
        </dl>

        {refunds.orders > 0 && (
          <p className="mt-3 text-sm text-debu">
            Pengembalian dana: {refunds.orders} pesanan senilai {formatRupiah(refunds.amount)}. Tidak
            dihitung sebagai pendapatan.
          </p>
        )}

        {totals.orders === 0 ? (
          <p className="mt-8 text-debu">Belum ada penjualan pada rentang ini.</p>
        ) : (
          <>
            <section className="mt-8">
              <h2 className="text-xl font-bold">Penjualan harian</h2>
              <div className="mt-3">
                <DailyChart daily={data.daily} />
              </div>
            </section>

            <div className="mt-8 grid gap-8 lg:grid-cols-2">
              <section>
                <h2 className="text-xl font-bold">Metode bayar</h2>
                <ul className="mt-3 space-y-4">
                  {data.byPaymentMethod.map((method) => {
                    const share = totals.revenue > 0 ? (method.revenue / totals.revenue) * 100 : 0
                    return (
                      <li key={method.method ?? 'unknown'}>
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="font-semibold">
                            {paymentMethodLabel(method.method) ?? 'Tidak diketahui'}
                          </p>
                          <p className="tabular-nums">{formatRupiah(method.revenue)}</p>
                        </div>
                        <p className="text-sm text-debu">
                          {method.orders} pesanan, {Math.round(share)}% dari pendapatan
                        </p>
                        <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-susu">
                          <div
                            className="h-2 rounded-full bg-kopi"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section>
                <h2 className="text-xl font-bold">Produk terlaris</h2>
                <ol className="mt-3 space-y-4">
                  {data.topProducts.map((product, index) => (
                    <li key={product.name} className="flex gap-3">
                      <span className="w-6 shrink-0 text-debu tabular-nums">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate font-semibold">{product.name}</p>
                          <p className="shrink-0 tabular-nums">{product.quantity} terjual</p>
                        </div>
                        <p className="text-sm text-debu">{formatRupiah(product.revenue)}</p>
                        <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-susu">
                          <div
                            className="h-2 rounded-full bg-kopi"
                            style={{ width: `${(product.quantity / maxQuantity) * 100}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-sm text-debu">
                  10 teratas menurut jumlah terjual. File ekspor memuat semua produk.
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    )
  }

  // ----- Transaksi -----
  let transactionBlock: ReactNode
  if (transactions.isPending) {
    transactionBlock = <Skeleton rows={4} label="Memuat transaksi" />
  } else if (transactions.isError || !transactions.data) {
    transactionBlock = (
      <div className="mt-6">
        <p className="font-semibold">Transaksi belum bisa dibuka</p>
        <p className="mt-1 text-debu">
          {transactions.error?.message ?? 'Terjadi kesalahan, coba lagi.'}
        </p>
        <Button className="mt-4" onClick={() => transactions.refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (transactions.data.orders.length === 0) {
    transactionBlock = (
      <p className="mt-6 text-debu">Tidak ada transaksi pada rentang dan filter ini.</p>
    )
  } else {
    const data = transactions.data
    const pages = Math.max(1, Math.ceil(data.total / data.limit))
    const first = (data.page - 1) * data.limit + 1
    const last = first + data.orders.length - 1

    transactionBlock = (
      <>
        <ul
          className={`mt-4 divide-y divide-garis ${transactions.isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={transactions.isPlaceholderData}
        >
          {data.orders.map((order) => (
            <TransactionItem key={order.id} order={order} />
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-garis pt-4">
          <p className="text-debu">
            Menampilkan {first} sampai {last} dari {data.total} transaksi
          </p>
          <div className="flex items-center gap-3">
            <Button
              variant="quiet"
              disabled={data.page <= 1}
              onClick={() => update({ page: data.page - 1 })}
            >
              Sebelumnya
            </Button>
            <span className="text-debu tabular-nums">
              {data.page} / {pages}
            </span>
            <Button
              variant="quiet"
              disabled={data.page >= pages}
              onClick={() => update({ page: data.page + 1 })}
            >
              Berikutnya
            </Button>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Laporan</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="quiet"
            onClick={() => {
              void summary.refetch()
              void transactions.refetch()
            }}
          >
            Muat ulang
          </Button>
          <Button disabled={exportFile.isPending} onClick={() => exportFile.mutate(xlsxUrl)}>
            {exportFile.isPending ? 'Menyiapkan file...' : 'Unduh Excel'}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-debu">CSV:</span>
        <Button
          variant="quiet"
          disabled={exportFile.isPending}
          onClick={() => exportFile.mutate(csvUrl('transactions'))}
        >
          Transaksi
        </Button>
        <Button
          variant="quiet"
          disabled={exportFile.isPending}
          onClick={() => exportFile.mutate(csvUrl('items'))}
        >
          Item
        </Button>
        <Button
          variant="quiet"
          disabled={exportFile.isPending}
          onClick={() => exportFile.mutate(csvUrl('products'))}
        >
          Produk
        </Button>
      </div>

      {exportFile.isError && (
        <p role="alert" className="mt-3 text-bahaya">
          {errorText(exportFile.error, 'File belum bisa dibuat. Coba lagi.')}
        </p>
      )}

      <div className="mt-6">
        <DateRangeFilter
          from={filters.from}
          to={filters.to}
          today={today}
          onChange={(from, to) => update({ from, to })}
        />
      </div>

      {summaryBlock}

      <section className="mt-10 border-t border-garis pt-6">
        <h2 className="text-xl font-bold">Transaksi</h2>
        <div role="group" aria-label="Filter status pembayaran" className="mt-3 flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((option) => (
            <Chip
              key={option.label}
              active={filters.status === option.value}
              onClick={() => update({ status: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </div>
        {transactionBlock}
      </section>
    </>
  )
}