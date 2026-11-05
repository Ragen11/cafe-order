import { paymentStatusLabel } from '../lib/format'
import type { PaymentStatus } from '../lib/types'

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  const style =
    status === 'paid'
      ? 'bg-kopi text-kertas'
      : status === 'refunded'
        ? 'bg-susu text-kopi'
        : 'border border-garis text-debu'

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${style}`}>
      {paymentStatusLabel(status)}
    </span>
  )
}