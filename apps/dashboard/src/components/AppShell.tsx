import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import logo from '../assets/logo-4senz.png'
import { api } from '../lib/api'
import { meQuery } from '../lib/queries'
import type { User } from '../lib/types'
import { Button } from './Button'

const cashierNav = [
  { to: '/antrean', label: 'Antrean' },
  { to: '/riwayat', label: 'Riwayat' },
]

const adminNav = [
  { to: '/laporan', label: 'Laporan' },
  { to: '/menu', label: 'Menu' },
  { to: '/meja', label: 'Meja' },
  { to: '/akun-kasir', label: 'Kasir' },
]

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-12 shrink-0 items-center border-b-2 px-4 font-semibold ${
    isActive ? 'border-kopi text-kopi' : 'border-transparent text-debu'
  }`

export function AppShell({ user, children }: { user: User; children: ReactNode }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const logout = useMutation({
    mutationFn: () => api<void>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      // Hapus semua data pengguna ini dari memori sebelum pindah ke halaman masuk
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'me' })
      queryClient.setQueryData(meQuery.queryKey, null)
      navigate('/masuk', { replace: true })
    },
  })

  const items = user.role === 'admin' ? [...cashierNav, ...adminNav] : cashierNav

  return (
    <div className="min-h-dvh">
      <header className="border-b border-garis print:hidden">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-6 gap-y-1 px-6 pt-3">
          <img src={logo} alt="4Senz" className="h-10 w-auto" />

          <nav
            aria-label="Menu utama"
            className="order-last -mx-2 flex w-full gap-1 overflow-x-auto lg:order-none lg:mx-0 lg:w-auto"
          >
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} className={tabClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3 pb-2">
            <NavLink
              to="/akun"
              aria-label="Akun saya"
              className="min-h-12 rounded-xl px-2 py-1 text-right leading-tight"
            >
              <span className="block font-semibold">{user.name}</span>
              <span className="block text-sm text-debu">
                {user.role === 'admin' ? 'Admin' : 'Kasir'}
              </span>
            </NavLink>
            <Button variant="quiet" onClick={() => logout.mutate()} disabled={logout.isPending}>
              Keluar
            </Button>
          </div>
        </div>
      </header>

      {logout.isError && (
        <p role="alert" className="mx-auto max-w-[90rem] px-6 pt-4 text-bahaya print:hidden">
          Belum bisa keluar. Periksa koneksi lalu coba lagi.
        </p>
      )}

      <main className="mx-auto max-w-[90rem] px-6 py-6 print:max-w-none print:p-0">{children}</main>
    </div>
  )
}