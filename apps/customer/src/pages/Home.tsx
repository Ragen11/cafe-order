import { Navigate } from 'react-router'
import { Header } from '../components/Header'
import { loadTableSession } from '../lib/table-session'

export default function Home() {
  // Yang sudah punya meja langsung dilanjutkan ke menu
  if (loadTableSession()) return <Navigate to="/menu" replace />

  return (
    <>
      <Header />
      <main className="px-5 pt-10">
        <h1 className="text-2xl font-bold text-kopi">Pesan dari mejamu</h1>
        <p className="mt-3 text-debu">
          Pindai kode QR yang ada di meja, lalu pilih menu dan bayar langsung dari HP.
        </p>
      </main>
    </>
  )
}