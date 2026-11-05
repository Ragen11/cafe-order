import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { generatePassword, passwordProblem } from '../lib/password'
import type { AdminCashier } from '../lib/types'
import { Button } from './Button'
import { Modal } from './Modal'
import { TextField } from './TextField'

export function ResetPasswordModal({
  cashier,
  onClose,
}: {
  cashier: AdminCashier
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const formId = useId()
  const [password, setPassword] = useState('')
  const [generated, setGenerated] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const problem = passwordProblem(password)

  const reset = useMutation({
    mutationFn: () =>
      api<void>(`/admin/cashiers/${cashier.id}/reset-password`, json('POST', { password })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (reset.isPending) return
    setSubmitted(true)
    if (problem) return
    reset.mutate()
  }

  function handleGenerate() {
    const value = generatePassword()
    setPassword(value)
    setGenerated(value)
  }

  const showGenerated = password !== '' && password === generated

  return (
    <Modal
      title={`Reset password ${cashier.name}`}
      onClose={onClose}
      dismissable={!reset.isPending}
      footer={
        <div className="flex justify-end gap-3">
          {reset.isSuccess ? (
            <Button onClick={onClose}>Selesai</Button>
          ) : (
            <>
              <Button variant="quiet" disabled={reset.isPending} onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" form={formId} disabled={reset.isPending}>
                {reset.isPending ? 'Menyimpan...' : 'Ganti password'}
              </Button>
            </>
          )}
        </div>
      }
    >
      {reset.isSuccess ? (
        <p role="status" className="font-semibold text-kopi">
          Password sudah diganti. {cashier.name} yang sedang masuk di perangkat mana pun langsung
          keluar, dan harus masuk lagi dengan password baru.
        </p>
      ) : (
        <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-5">
          <p className="text-debu">
            Pakai kalau kasir lupa password. Sesi yang sedang berjalan ikut diakhiri.
          </p>
          <div>
            <TextField
              label="Password baru"
              type="password"
              autoComplete="new-password"
              hint="Minimal 8 karakter"
              value={password}
              error={submitted ? problem : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Button variant="quiet" className="mt-3" onClick={handleGenerate}>
              Buat password acak
            </Button>
            {showGenerated && (
              <div role="status" className="mt-3 rounded-xl bg-susu p-3">
                <p className="text-sm text-debu">
                  Catat password ini dan berikan ke kasir. Setelah disimpan, tidak bisa dilihat lagi.
                </p>
                <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider">
                  {generated}
                </p>
              </div>
            )}
          </div>

          {reset.isError && (
            <p role="alert" className="text-bahaya">
              {errorText(reset.error)}
            </p>
          )}
        </form>
      )}
    </Modal>
  )
}