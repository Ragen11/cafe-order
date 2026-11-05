import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { TextField } from '../components/TextField'
import { useUser } from '../hooks/useUser'
import { api, ApiError } from '../lib/api'

const encoder = new TextEncoder()

function passwordErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'WRONG_PASSWORD') return 'Password saat ini salah.'
    if (error.code === 'SAME_PASSWORD') return 'Password baru harus berbeda dari yang sekarang.'
    if (error.code === 'VALIDATION_ERROR') {
      return 'Password baru minimal 8 karakter dan maksimal 72 byte.'
    }
    if (error.status === 429) {
      return 'Terlalu banyak percobaan. Tunggu sekitar 15 menit, lalu coba lagi.'
    }
    if (error.code === 'NETWORK_ERROR') return error.message
  }
  return 'Password belum bisa diganti. Coba lagi sebentar lagi.'
}

export default function Account() {
  const user = useUser()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [done, setDone] = useState(false)

  const tooShort = next.length > 0 && next.length < 8
  const tooLong = encoder.encode(next).length > 72
  const mismatch = confirm.length > 0 && next !== confirm
  const ready = current.length > 0 && next.length >= 8 && !tooLong && next === confirm

  const change = useMutation({
    mutationFn: () =>
      api<void>('/auth/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      }),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      setDone(true)
    },
  })

  const onChange =
    (setter: (value: string) => void) => (event: ChangeEvent<HTMLInputElement>) => {
      setter(event.target.value)
      setDone(false)
    }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!ready || change.isPending) return
    change.mutate()
  }

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-bold">Akun saya</h1>

      <dl className="mt-4 space-y-2">
        <div>
          <dt className="text-sm text-debu">Nama</dt>
          <dd className="font-semibold">{user.name}</dd>
        </div>
        <div>
          <dt className="text-sm text-debu">Email</dt>
          <dd className="font-semibold">{user.email}</dd>
        </div>
        <div>
          <dt className="text-sm text-debu">Peran</dt>
          <dd className="font-semibold">{user.role === 'admin' ? 'Admin' : 'Kasir'}</dd>
        </div>
      </dl>

      <h2 className="mt-10 text-xl font-bold">Ganti password</h2>
      <p className="mt-1 text-debu">
        Setelah diganti, perangkat lain yang masuk dengan akun ini akan keluar sendiri.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        <TextField
          label="Password saat ini"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={onChange(setCurrent)}
        />
        <TextField
          label="Password baru"
          type="password"
          autoComplete="new-password"
          hint="Minimal 8 karakter"
          error={
            tooLong
              ? 'Password terlalu panjang (maksimal 72 byte)'
              : tooShort
                ? 'Minimal 8 karakter'
                : undefined
          }
          value={next}
          onChange={onChange(setNext)}
        />
        <TextField
          label="Ulangi password baru"
          type="password"
          autoComplete="new-password"
          error={mismatch ? 'Password baru tidak sama' : undefined}
          value={confirm}
          onChange={onChange(setConfirm)}
        />

        {change.isError && (
          <p role="alert" className="text-bahaya">
            {passwordErrorMessage(change.error)}
          </p>
        )}
        {done && (
          <p role="status" className="font-semibold text-kopi">
            Password sudah diganti.
          </p>
        )}

        <Button type="submit" size="lg" disabled={!ready || change.isPending}>
          {change.isPending ? 'Menyimpan...' : 'Simpan password'}
        </Button>
      </form>
    </div>
  )
}