import type { OrderStatus } from '../lib/types'

const STEPS = ['Bayar', 'Disiapkan', 'Selesai']
const POSITION: Record<OrderStatus, number> = {
  pending: 0,
  confirmed: 1,
  completed: 2,
  cancelled: -1,
}

export function OrderProgress({ status }: { status: OrderStatus }) {
  const current = POSITION[status]
  if (current < 0) return null // pesanan dibatalkan tidak punya tahap

  return (
    <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Tahap pesanan">
      {STEPS.map((label, index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined}>
          <span
            className={`block h-1.5 rounded-full ${index <= current ? 'bg-kopi' : 'bg-garis'}`}
          />
          <span
            className={`mt-2 block text-sm ${
              index === current ? 'font-semibold text-kopi' : 'text-debu'
            }`}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  )
}