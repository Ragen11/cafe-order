import { shiftDate } from '../lib/format'
import { Chip } from './Chip'

const inputClass = 'mt-1 block h-12 rounded-xl border border-garis bg-kertas px-3 text-base'

export function DateRangeFilter({
  from,
  to,
  today,
  onChange,
}: {
  from: string
  to: string
  today: string
  onChange: (from: string, to: string) => void
}) {
  // Bulan ini dan bulan lalu dihitung dari tanggal 1, dalam WIB
  const monthStart = `${today.slice(0, 8)}01`
  const lastMonthEnd = shiftDate(monthStart, -1)
  const lastMonthStart = `${lastMonthEnd.slice(0, 8)}01`

  const presets = [
    { label: 'Hari ini', from: today, to: today },
    { label: 'Kemarin', from: shiftDate(today, -1), to: shiftDate(today, -1) },
    { label: '7 hari terakhir', from: shiftDate(today, -6), to: today },
    { label: 'Bulan ini', from: monthStart, to: today },
    { label: 'Bulan lalu', from: lastMonthStart, to: lastMonthEnd },
  ]

  return (
    <div>
      <div role="group" aria-label="Rentang cepat" className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <Chip
            key={preset.label}
            active={from === preset.from && to === preset.to}
            onClick={() => onChange(preset.from, preset.to)}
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
            className={inputClass}
            value={from}
            max={today}
            onChange={(event) => {
              const next = event.target.value
              if (next) onChange(next, to < next ? next : to)
            }}
          />
        </label>
        <label className="block">
          <span className="font-semibold">Sampai</span>
          <input
            type="date"
            className={inputClass}
            value={to}
            max={today}
            onChange={(event) => {
              const next = event.target.value
              if (next) onChange(from > next ? next : from, next)
            }}
          />
        </label>
      </div>
    </div>
  )
}