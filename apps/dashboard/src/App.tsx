import { Navigate, Route, Routes } from 'react-router'
import { RequireAdmin } from './components/RequireAdmin'
import { RequireAuth } from './components/RequireAuth'
import Account from './pages/Account'
import Cashiers from './pages/Cashiers'
import History from './pages/History'
import Login from './pages/Login'
import MenuAdmin from './pages/MenuAdmin'
import PrintQr from './pages/PrintQr'
import Queue from './pages/Queue'
import Tables from './pages/Tables'
import Reports from './pages/Reports'

export default function App() {
  return (
    <Routes>
      <Route path="/masuk" element={<Login />} />

      <Route element={<RequireAuth />}>
        <Route path="/antrean" element={<Queue />} />
        <Route path="/riwayat" element={<History />} />
        <Route path="/akun" element={<Account />} />

        <Route element={<RequireAdmin />}>
          <Route path="/laporan" element={<Reports />} />
          <Route path="/menu" element={<MenuAdmin />} />
          <Route path="/meja" element={<Tables />} />
          <Route path="/meja/cetak" element={<PrintQr />} />
          <Route path="/akun-kasir" element={<Cashiers />} />
        </Route>

        <Route path="*" element={<Navigate to="/antrean" replace />} />
      </Route>
    </Routes>
  )
}