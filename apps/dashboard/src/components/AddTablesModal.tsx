import { useId, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, json } from '../lib/api'
import { errorText } from '../lib/errors'
import { MAX_TABLES_AT_ONCE, planTables } from '../lib/tables'
import { Button } from './Button'
import { Chip } from './Chip'
import { Modal } from './Modal'
import { TextField } from './TextField'

const digits = (value: string) => value.replace(/\D/g, '')

export function AddTablesModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const formId = useId()
  const [mode, setMode] = useState<'single' | 'range'>('single')
  const [single, setSingle] = useState('')
  const [prefix, setPrefix] = useState('')
  const [from, setFrom] = useState('1')
  const [to, setTo] = useState('10')
  const [submitted, setSubmitted] = useState(false)

  const plan = planTables({ mode, single, prefix, from, to })
  const shownError = submitted ? plan.error : undefined

  const run = useMutation({
    mutationFn: async (names: string[]) => {
      const created: string[] = []
      const skipped: string[] = []
      for (const name of names) {
        try {
          await api('/admin/tables', json('POST', { tableNumber: name }))
          created.push(name)
        } catch (error) {
          // Nomor yang sudah ada dilewati, kesalahan lain menghentikan proses
          if (error instanceof ApiError && error.code === 'TABLE_NUMBER_TAKEN') skipped.push(name)
          else throw error
        }
      }
      return { created, skipped }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  })

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (plan.error || run.isPending) return
    run.mutate(plan.names)
  }

  const done = run.data

  return (
    <Modal
      title="Tambah meja"
      onClose={onClose}
      dismissable={!run.isPending}
      footer={
        <div className="flex justify-end gap-3">
          {done ? (
            <Button onClick={onClose}>Selesai</Button>
          ) : (
            <>
              <Button variant="quiet" disabled={run.isPending} onClick={onClose}>
                Batal
              </Button>
              <Button type="submit" form={formId} disabled={run.isPending}>
                {run.isPending ? 'Membuat...' : plan.names.length > 1 ? 'Tambah semua' : 'Tambah'}
              </Button>
            </>
          )}
        </div>
      }
    >
      {done ? (
        <div role="status">
          <p className="text-lg font-semibold">{done.created.length} meja dibuat.</p>
          {done.skipped.length > 0 && (
            <p className="mt-1 text-debu">
              Sudah ada dan dilewati: {done.skipped.join(', ')}.
            </p>
          )}
        </div>
      ) : (
        <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-5">
          <div role="group" aria-label="Cara menambah" className="flex gap-2">
            <Chip active={mode === 'single'} onClick={() => setMode('single')}>
              Satu meja
            </Chip>
            <Chip active={mode === 'range'} onClick={() => setMode('range')}>
              Beberapa meja
            </Chip>
          </div>

          {mode === 'single' ? (
            <TextField
              label="Nomor atau nama meja"
              placeholder="01"
              hint="Contoh: 01, A3, TERAS. Huruf otomatis menjadi huruf besar."
              value={single}
              maxLength={10}
              error={shownError}
              autoCapitalize="characters"
              onChange={(event) => setSingle(event.target.value.toUpperCase())}
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                  label="Awalan (opsional)"
                  placeholder="A"
                  value={prefix}
                  maxLength={6}
                  autoCapitalize="characters"
                  onChange={(event) => setPrefix(event.target.value.toUpperCase())}
                />
                <TextField
                  label="Nomor awal"
                  inputMode="numeric"
                  value={from}
                  onChange={(event) => setFrom(digits(event.target.value))}
                />
                <TextField
                  label="Nomor akhir"
                  inputMode="numeric"
                  value={to}
                  onChange={(event) => setTo(digits(event.target.value))}
                />
              </div>
              {shownError ? (
                <p role="alert" className="text-sm text-bahaya">
                  {shownError}
                </p>
              ) : plan.names.length > 0 ? (
                <p className="text-debu">
                  Akan dibuat: {plan.names[0]} sampai {plan.names[plan.names.length - 1]} (
                  {plan.names.length} meja, maksimal {MAX_TABLES_AT_ONCE} sekaligus)
                </p>
              ) : null}
            </>
          )}

          {run.isError && (
            <p role="alert" className="text-bahaya">
              {errorText(run.error)}
              {plan.names.length > 1 && ' Sebagian meja mungkin sudah dibuat, periksa daftarnya.'}
            </p>
          )}
        </form>
      )}
    </Modal>
  )
}