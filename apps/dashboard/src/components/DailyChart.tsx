import { useState } from 'react'
import { formatDayMonth, formatRupiah } from '../lib/format'

type Day = { date: string; orders: number; revenue: number }

export function DailyChart({ daily }: { daily: Day[] }) {
  const [selected, setSelected] = useState<string | null>(null)

  if (daily.length === 0) return null

  const max = Math.max(...daily.map((day) => day.revenue))
  const best = daily.reduce((top, day) => (day.revenue > top.revenue ? day : top), daily[0])
  // Hari yang dipilih bisa hilang kalau rentang diganti. Kalau begitu kembali ke hari tertinggi.
  const picked = daily.find((day) => day.date === selected) ?? null
  const shown = picked ?? best

  return (
    <div>
      <p className="text-debu" aria-live="polite">
        {picked ? `${formatDayMonth(shown.date)}: ` : `Tertinggi, ${formatDayMonth(shown.date)}: `}
        <span className="font-semibold text-tinta">{formatRupiah(shown.revenue)}</span> dari{' '}
        {shown.orders} pesanan
      </p>

      <ul className="mt-3 flex h-40 items-end gap-0.5" aria-label="Pendapatan per hari">
        {daily.map((day) => {
          const isPicked = picked?.date === day.date
          const height = max > 0 && day.revenue > 0 ? Math.max((day.revenue / max) * 100, 3) : 0

          return (
            <li key={day.date} className="h-full min-w-0 flex-1">
              <button
                type="button"
                aria-label={`${formatDayMonth(day.date)}, ${formatRupiah(day.revenue)}, ${day.orders} pesanan`}
                aria-pressed={isPicked}
                onClick={() => setSelected(day.date)}
                className="flex h-full w-full items-end"
              >
                <span
                  className={`block w-full rounded-t ${
                    day.revenue === 0 ? 'bg-garis' : isPicked ? 'bg-tinta' : 'bg-kopi'
                  }`}
                  style={{ height: height > 0 ? `${height}%` : '2px' }}
                />
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-1 flex justify-between text-sm text-debu">
        <span>{formatDayMonth(daily[0].date)}</span>
        <span>{formatDayMonth(daily[daily.length - 1].date)}</span>
      </div>

      <details className="mt-3">
        <summary className="min-h-12 cursor-pointer py-3 font-semibold text-kopi">
          Lihat angka per hari
        </summary>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-debu">
              <th className="py-2 font-semibold">Tanggal</th>
              <th className="py-2 text-right font-semibold">Pesanan</th>
              <th className="py-2 text-right font-semibold">Pendapatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-garis">
            {daily.map((day) => (
              <tr key={day.date}>
                <td className="py-2">{formatDayMonth(day.date)}</td>
                <td className="py-2 text-right tabular-nums">{day.orders}</td>
                <td className="py-2 text-right tabular-nums">{formatRupiah(day.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}