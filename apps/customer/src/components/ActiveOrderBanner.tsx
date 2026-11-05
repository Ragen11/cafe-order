import { Link } from 'react-router'
import { useActiveOrder } from '../hooks/useActiveOrder'
import { ChevronRightIcon } from './icons'

export function ActiveOrderBanner() {
  const order = useActiveOrder()
  if (!order) return null

  const waiting = order.status === 'pending'

  return (
    <Link
      to={`/order/${order.publicToken}`}
      className="mx-5 mb-2 mt-1 flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-susu px-4 py-2 text-kopi active:opacity-80"
    >
      <span className="min-w-0">
        <span className="block font-semibold">
          {waiting ? 'Menunggu pembayaran' : 'Pesananmu sedang disiapkan'}
        </span>
        <span className="block text-sm text-debu">Pesanan {order.orderNumber}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
        {waiting ? 'Lanjutkan' : 'Lihat'}
        <ChevronRightIcon />
      </span>
    </Link>
  )
}