import { Link } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import logo from '../assets/logo-4senz.png'
import { Button } from '../components/Button'
import { TableQr } from '../components/TableQr'
import { adminTablesQuery } from '../lib/queries'
import { devHostOf } from '../lib/tables'

export default function PrintQr() {
  const { data, error, isPending, isError, refetch } = useQuery(adminTablesQuery)

  if (isPending) {
    return (
      <p className="text-debu" aria-busy="true">
        Memuat meja...
      </p>
    )
  }

  if (isError || !data) {
    return (
      <div>
        <p className="font-semibold">Daftar meja belum bisa dibuka</p>
        <p className="mt-1 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-4" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  }

  const tables = data.tables.filter((table) => table.isActive)
  const devHost = tables.map((table) => devHostOf(table.orderUrl)).find(Boolean)

  return (
    <>
      <div className="print:hidden">
        <Link to="/meja" className="inline-flex min-h-12 items-center font-semibold text-kopi underline">
          Kembali ke daftar meja
        </Link>
        <h1 className="text-2xl font-bold">Cetak QR meja</h1>
        <p className="mt-1 text-debu">
          {tables.length} meja aktif. Gunakan kertas A4 dengan skala 100%, lebih awet kalau di kertas
          stiker atau dilaminasi. Meja yang nonaktif tidak ikut dicetak.
        </p>

        {devHost && (
          <p role="alert" className="mt-4 rounded-xl border border-bahaya p-4 text-bahaya">
            QR masih mengarah ke <strong>{devHost}</strong>, alamat untuk percobaan. Jangan dicetak
            sebelum <code>FRONTEND_URL</code> di server diganti dengan alamat resmi cafe.
          </p>
        )}

        <Button className="mt-5" disabled={tables.length === 0} onClick={() => window.print()}>
          Cetak
        </Button>
      </div>

      {tables.length === 0 ? (
        <p className="mt-6 text-debu print:hidden">Belum ada meja aktif.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-5 print:mt-0 print:gap-3">
          {tables.map((table) => (
            <li
              key={table.id}
              className="break-inside-avoid border border-dashed border-debu p-4 text-center"
            >
              <img src={logo} alt="" className="mx-auto h-7 w-auto" />
              <TableQr table={table} className="mx-auto mt-2 h-[48mm] w-[48mm]" />
              <p className="mt-1 text-3xl font-bold text-kopi">Meja {table.tableNumber}</p>
              <p className="text-sm">Pindai untuk memesan, pilih menu, bayar dari HP</p>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}