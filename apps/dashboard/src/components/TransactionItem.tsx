import { useId, useState, type ReactNode } from 'react'
import {
  formatDayTime,
  formatRupiah,
  itemSummary,
  paymentMethodLabel,
  statusLabel,
} from '../lib/format'
import type { ReportTransaction } from '../lib/types'
import { Button } from './Button'
import { PaymentBadge } from './PaymentBadge'

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-debu">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

export function TransactionItem({ order }: { order: ReportTransaction }) {
  const [open, setOpen] = useState(false)
  const detailId = useId()
  const method = paymentMethodLabel(order.paymentMethod)

  return (
    <li className="py-4">
      <div className="grid gap-x-4 gap-y-1 md:grid-cols-[7rem_8rem_1fr_7rem_8rem_7rem] md:items-start">
        <p className="text-debu tabular-nums">{formatDayTime(order.paidAt ?? order.createdAt)}</p>
        <p>
          <span className="block font-semibold">Meja {order.tableNumber}</span>
          <span className="block text-sm text-debu">{order.orderNumber}</span>
        </p>
        <p>{itemSummary(order.items)}</p>
        <p className="font-semibold tabular-nums md:text-right">{formatRupiah(order.total)}</p>
        <p className="md:text-right">
          <PaymentBadge status={order.paymentStatus} />
        </p>
        <p className="md:text-right">
          <Button
            variant="quiet"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? 'Tutup' : 'Rincian'}
          </Button>
        </p>
      </div>

      <div id={detailId} hidden={!open} className="mt-3 rounded-2xl bg-susu p-4">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-debu">
              <th className="py-1 font-semibold">Item</th>
              <th className="py-1 text-right font-semibold">Jumlah</th>
              <th className="py-1 text-right font-semibold">Harga satuan</th>
              <th className="py-1 text-right font-semibold">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={index} className="align-top">
                <td className="py-1.5">
                  <span className="block font-semibold">{item.name}</span>
                  {item.variants && (
                    <span className="block text-debu">
                      {Object.entries(item.variants)
                        .map(([group, value]) => `${group} ${value}`)
                        .join(', ')}
                    </span>
                  )}
                </td>
                <td className="py-1.5 text-right tabular-nums">{item.quantity}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatRupiah(item.unitPrice)}
                  {item.adjustment > 0 && (
                    <span className="block text-debu">
                      dasar {formatRupiah(item.basePrice)} + varian {formatRupiah(item.adjustment)}
                    </span>
                  )}
                </td>
                <td className="py-1.5 text-right tabular-nums">{formatRupiah(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Meta label="Status pesanan">{statusLabel(order)}</Meta>
          <Meta label="Metode bayar">{method ?? 'Belum ada'}</Meta>
          <Meta label="Dibuat">{formatDayTime(order.createdAt)}</Meta>
          <Meta label="Dibayar">{order.paidAt ? formatDayTime(order.paidAt) : 'Belum dibayar'}</Meta>
          <Meta label="Referensi pembayaran">
            <span className="select-all break-all font-mono text-sm">
              {order.paymentReference ?? 'Belum ada'}
            </span>
          </Meta>
          {order.notes && <Meta label="Catatan pelanggan">{order.notes}</Meta>}
        </dl>

        <p className="mt-4 text-sm text-debu">
          Harga di atas adalah harga saat pesanan dibuat. Mengubah harga menu tidak mengubahnya.
        </p>
      </div>
    </li>
  )
}