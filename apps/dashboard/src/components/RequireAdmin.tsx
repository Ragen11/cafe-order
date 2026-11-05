import { Outlet } from 'react-router'
import { useUser } from '../hooks/useUser'

export function RequireAdmin() {
  const user = useUser()

  if (user.role !== 'admin') {
    return (
      <>
        <h1 className="text-2xl font-bold">Tidak ada akses</h1>
        <p className="mt-2 text-debu">Halaman ini hanya untuk admin.</p>
      </>
    )
  }

  return <Outlet context={user} />
}