import { statusLabel } from '../lib/format'
import type { CashierOrder } from '../lib/types'

export function StatusBadge({ order }: { order: CashierOrder }) {
  const style =
    order.status === 'confirmed'
      ? 'bg-kopi text-kertas'
      : order.status === 'completed'
        ? 'bg-susu text-kopi'
        : 'border border-garis text-debu'

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${style}`}>
      {statusLabel(order)}
    </span>
  )
}