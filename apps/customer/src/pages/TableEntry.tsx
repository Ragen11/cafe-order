import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { Header } from '../components/Header'
import { api, ApiError } from '../lib/api'
import { saveTableSession } from '../lib/table-session'
import type { TableResponse } from '../lib/types'

export default function TableEntry() {
  const { token = '' } = useParams()
  const navigate = useNavigate()

  const { data, error, isError, refetch } = useQuery({
    queryKey: ['table', token],
    queryFn: () => api<TableResponse>(`/tables/${token}`),
    // QR yang tidak berlaku (404) tidak perlu dicoba ulang, kegagalan lain dicoba dua kali
    retry: (failureCount, err) =>
      !(err instanceof ApiError && err.status === 404) && failureCount < 2,
  })

  useEffect(() => {
    if (data) {
      saveTableSession({ token, tableNumber: data.tableNumber })
      navigate('/menu', { replace: true })
    }
  }, [data, token, navigate])

  const notFound = error instanceof ApiError && error.status === 404

  return (
    <>
      <Header />
      <main className="px-5 pt-10">
        {isError ? (
          <>
            <h1 className="text-2xl font-bold text-kopi">
              {notFound ? 'QR ini tidak berlaku' : 'Meja belum bisa dibuka'}
            </h1>
            <p className="mt-3 text-debu">
              {notFound
                ? 'Pindai ulang QR di mejamu. Kalau masih gagal, minta bantuan staf.'
                : (error?.message ?? 'Coba lagi sebentar lagi.')}
            </p>
            {!notFound && (
              <Button className="mt-6" onClick={() => refetch()}>
                Coba lagi
              </Button>
            )}
          </>
        ) : (
          <p className="text-debu">Membuka mejamu...</p>
        )}
      </main>
    </>
  )
}