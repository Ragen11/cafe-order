import { Navigate, Outlet, useLocation } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { meQuery } from '../lib/queries'
import { AppShell } from './AppShell'
import { Button } from './Button'

export function RequireAuth() {
  const location = useLocation()
  const { data: user, error, isPending, isError, refetch } = useQuery(meQuery)

  if (isPending) {
    return (
      <p className="p-8 text-debu" aria-busy="true">
        Memeriksa sesi...
      </p>
    )
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-md p-8">
        <h1 className="text-2xl font-bold">Dashboard belum bisa dibuka</h1>
        <p className="mt-2 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-5" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  }

  // Belum login: ke halaman masuk, dan ingat halaman yang tadi dituju
  if (!user) return <Navigate to="/masuk" replace state={{ from: location.pathname }} />

  return (
    <AppShell user={user}>
      <Outlet context={user} />
    </AppShell>
  )
}