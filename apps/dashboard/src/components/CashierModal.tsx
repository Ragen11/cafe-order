import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { generatePassword, passwordProblem } from '../lib/password'
import type { AdminCashier } from '../lib/types'
import { Button } from './Button'
import { Modal } from './Modal'
import { TextField } from './TextField'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function CashierModal({
  cashier,
  onClose,
}: {
  cashier: AdminCashier | null // null = kasir baru
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const formId = useId()
  const [name, setName] = useState(cashier?.name ?? '')
  const [email, setEmail] = useState(cashier?.email ?? '')
  const [password, setPassword] = useState('')
  const [generated, setGenerated] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const normalizedEmail = email.trim().toLowerCase()
  const nameError = name.trim() ? undefined : 'Nama wajib diisi'
  const emailError = EMAIL.test(normalizedEmail) ? undefined : 'Isi email yang valid'
  const passwordError = cashier ? undefined : passwordProblem(password)
  const changed =
    !cashier || name.trim() !== cashier.name || normalizedEmail !== cashier.email

  const save = useMutation({
    mutationFn: () => {
      if (!cashier) {
        return api(
          '/admin/cashiers',
          json('POST', { name: name.trim(), email: normalizedEmail, password }),
        )
      }
      const patch: { name?: string; email?: string } = {}
      if (name.trim() !== cashier.name) patch.name = name.trim()
      if (normalizedEmail !== cashier.email) patch.email = normalizedEmail
      return api(`/admin/cashiers/${cashier.id}`, json('PATCH', patch))
    },
    onSuccess: onClose,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    setSubmitted(true)
    if (nameError || emailError || passwordError || !changed) return
    save.mutate()
  }

  function handleGenerate() {
    const value = generatePassword()
    setPassword(value)
    setGenerated(value)
  }

  const showGenerated = password !== '' && password === generated

  return (
    <Modal
      title={cashier ? 'Ubah kasir' : 'Kasir baru'}
      onClose={onClose}
      dismissable={!save.isPending}
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="quiet" disabled={save.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form={formId} disabled={save.isPending || !changed}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          label="Nama"
          value={name}
          maxLength={100}
          error={submitted ? nameError : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          hint="Dipakai kasir untuk masuk."
          value={email}
          error={submitted ? emailError : undefined}
          onChange={(event) => setEmail(event.target.value)}
        />

        {!cashier && (
          <div>
            <TextField
              label="Password"
              type="password"
              autoComplete="new-password"
              hint="Minimal 8 karakter. Kasir bisa menggantinya sendiri di halaman Akun."
              value={password}
              error={submitted ? passwordError : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Button variant="quiet" className="mt-3" onClick={handleGenerate}>
              Buat password acak
            </Button>
            {showGenerated && (
              <div role="status" className="mt-3 rounded-xl bg-susu p-3">
                <p className="text-sm text-debu">
                  Catat password ini dan berikan ke kasir. Setelah disimpan, password tidak bisa
                  dilihat lagi.
                </p>
                <p className="mt-1 select-all font-mono text-2xl font-bold tracking-wider">
                  {generated}
                </p>
              </div>
            )}
          </div>
        )}

        {save.isError && (
          <p role="alert" className="text-bahaya">
            {errorText(save.error)}
          </p>
        )}
      </form>
    </Modal>
  )
}