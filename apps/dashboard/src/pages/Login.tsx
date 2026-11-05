import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import logo from '../assets/logo-4senz.png'
import { Button } from '../components/Button'
import { TextField } from '../components/TextField'
import { api, ApiError } from '../lib/api'
import { meQuery } from '../lib/queries'
import type { User } from '../lib/types'

function loginErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') return 'Email atau password salah.'
    if (error.status === 429) {
      return 'Terlalu banyak percobaan masuk. Tunggu sekitar 15 menit, lalu coba lagi.'
    }
    if (error.code === 'ORIGIN_NOT_ALLOWED') {
      return 'Alamat dashboard ini belum diizinkan server. Hubungi pengelola sistem.'
    }
    if (error.code === 'NETWORK_ERROR') return error.message
  }
  return 'Belum bisa masuk. Coba lagi sebentar lagi.'
}

export default function Login() {
  const location = useLocation()
  const queryClient = useQueryClient()
  const { data: user } = useQuery(meQuery)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Kembali ke halaman yang tadi dituju, tapi hanya alamat di dalam aplikasi ini
  const wanted: unknown = location.state?.from
  const from =
    typeof wanted === 'string' &&
    wanted.startsWith('/') &&
    !wanted.startsWith('//') &&
    wanted !== '/masuk'
      ? wanted
      : '/antrean'

  const login = useMutation({
    mutationFn: () =>
      api<{ user: User }>('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }),
    onSuccess: ({ user: loggedIn }) => {
      queryClient.setQueryData(meQuery.queryKey, loggedIn)
    },
  })

  // Sudah login (termasuk baru saja berhasil masuk): langsung ke tujuan
  if (user) return <Navigate to={from} replace />

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (login.isPending) return
    login.mutate()
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <img src={logo} alt="4Senz" className="h-20 w-auto self-start" />
      <h1 className="mt-8 text-2xl font-bold">Masuk ke dashboard</h1>
      <p className="mt-1 text-debu">Untuk kasir dan admin 4Senz.</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />

        {login.isError && (
          <p role="alert" className="text-bahaya">
            {loginErrorMessage(login.error)}
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={login.isPending || !email || !password}
        >
          {login.isPending ? 'Masuk...' : 'Masuk'}
        </Button>
      </form>
    </main>
  )
}