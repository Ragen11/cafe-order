import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { StatusBadge } from '../components/StatusBadge'
import { formatDayTime, formatRupiah, itemSummary, jakartaDate, shiftDate } from '../lib/format'
import { historyQuery, type HistoryFilters } from '../lib/queries'
import { Chip } from '../components/Chip'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const STATUS_OPTIONS: { value: HistoryFilters['status']; label: string }[] = [
  { value: undefined, label: 'Semua' },
  { value: 'confirmed', label: 'Disiapkan' },
  { value: 'completed', label: 'Selesai' },
  { value: 'cancelled', label: 'Dibatalkan' },
]

function readFilters(params: URLSearchParams, today: string): HistoryFilters {
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const status = params.get('status')
  const page = Number(params.get('page'))

  return {
    from: DATE_PATTERN.test(from) ? from : today,
    to: DATE_PATTERN.test(to) ? to : today,
    status:
      status === 'confirmed' || status === 'completed' || status === 'cancelled'
        ? status
        : undefined,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

const dateInputClass = 'mt-1 h-12 rounded-xl border border-garis bg-kertas px-3 text-base'

export default function History() {
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => jakartaDate(new Date()))
  const filters = readFilters(params, today)

  const { data, error, isPending, isError, isPlaceholderData, refetch } = useQuery(
    historyQuery(filters),
  )

  function update(next: Partial<HistoryFilters>) {
    const merged: HistoryFilters = { ...filters, page: 1, ...next }
    const search = new URLSearchParams({
      from: merged.from,
      to: merged.to,
      page: String(merged.page),
    })
    if (merged.status) search.set('status', merged.status)
    setParams(search, { replace: true })
  }

  const presets = [
    { label: 'Hari ini', from: today, to: today },
    { label: 'Kemarin', from: shiftDate(today, -1), to: shiftDate(today, -1) },
    { label: '7 hari terakhir', from: shiftDate(today, -6), to: today },
  ]

  let list: ReactNode
  if (isPending) {
    list = (
      <div className="mt-6 space-y-3" aria-busy="true" aria-label="Memuat riwayat">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded-xl bg-susu motion-safe:animate-pulse" />
        ))}
      </div>
    )
  } else if (isError || !data) {
    list = (
      <div className="mt-6">
        <p className="font-semibold">Riwayat belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-4" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (data.orders.length === 0) {
    list = <p className="mt-6 text-debu">Tidak ada pesanan pada rentang dan filter ini.</p>
  } else {
    const pages = Math.max(1, Math.ceil(data.total / data.limit))
    const first = (data.page - 1) * data.limit + 1
    const last = first + data.orders.length - 1

    list = (
      <>
        <ul
          className={`mt-6 divide-y divide-garis ${isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={isPlaceholderData}
        >
          {data.orders.map((order) => (
            <li
              key={order.id}
              className="grid gap-x-4 gap-y-1 py-4 md:grid-cols-[7rem_8rem_1fr_7rem_8rem] md:items-start"
            >
              <p className="text-debu tabular-nums">
                {formatDayTime(order.paidAt ?? order.createdAt)}
              </p>
              <p>
                <span className="block font-semibold">Meja {order.tableNumber}</span>
                <span className="block text-sm text-debu">{order.orderNumber}</span>
              </p>
              <p>{itemSummary(order.items)}</p>
              <p className="font-semibold tabular-nums md:text-right">
                {formatRupiah(order.total)}
              </p>
              <p className="md:text-right">
                <StatusBadge order={order} />
              </p>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-garis pt-4">
          <p className="text-debu">
            Menampilkan {first} sampai {last} dari {data.total} pesanan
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Riwayat</h1>
        <Button variant="quiet" onClick={() => refetch()}>
          Muat ulang
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Chip
            key={preset.label}
            active={filters.from === preset.from && filters.to === preset.to}
            onClick={() => update({ from: preset.from, to: preset.to })}
          >
            {preset.label}
          </Chip>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="font-semibold">Dari</span>
          <input
            type="date"
            className={`block ${dateInputClass}`}
            value={filters.from}
            max={today}
            onChange={(event) => {
              const from = event.target.value
              if (from) update({ from, to: filters.to < from ? from : filters.to })
            }}
          />
        </label>
        <label className="block">
          <span className="font-semibold">Sampai</span>
          <input
            type="date"
            className={`block ${dateInputClass}`}
            value={filters.to}
            max={today}
            onChange={(event) => {
              const to = event.target.value
              if (to) update({ to, from: filters.from > to ? to : filters.from })
            }}
          />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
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

      {list}
    </>
  )
}