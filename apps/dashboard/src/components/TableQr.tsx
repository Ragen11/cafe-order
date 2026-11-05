import { useState } from 'react'
import { qrSrc } from '../lib/tables'
import type { AdminTable } from '../lib/types'

export function TableQr({ table, className = '' }: { table: AdminTable; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const src = qrSrc(table)

  // Gagal dimuat untuk alamat yang ini saja. Setelah QR dibuat ulang, alamatnya berganti dan dicoba lagi.
  if (failedSrc === src) {
    return (
      <div className={`grid place-items-center bg-susu p-2 text-center text-sm text-debu ${className}`}>
        QR belum bisa dimuat
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={`QR Meja ${table.tableNumber}`}
      onError={() => setFailedSrc(src)}
      className={className}
    />
  )
}