import { Link } from 'react-router'
import { formatRupiah } from '../lib/format'
import { ChevronRightIcon } from './icons'

export function CartBar({ itemCount, total }: { itemCount: number; total: number }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[30rem] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <Link
        to="/cart"
        aria-label={`Lihat keranjang, ${itemCount} item, ${formatRupiah(total)}`}
        className="pointer-events-auto flex min-h-14 items-center justify-between rounded-full bg-kopi px-6 font-semibold text-kertas shadow-lg active:opacity-90"
      >
        <span>{itemCount} item</span>
        <span className="flex items-center gap-1 tabular-nums">
          {formatRupiah(total)}
          <ChevronRightIcon />
        </span>
      </Link>
    </div>
  )
}