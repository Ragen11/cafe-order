import type { OrderSound } from '../hooks/useOrderSound'
import { Button } from './Button'

export function SoundControl({ sound }: { sound: OrderSound }) {
  if (!sound.supported) {
    return <p className="text-sm text-debu">Tablet ini tidak mendukung suara notifikasi.</p>
  }

  if (sound.enabled && sound.blocked) {
    return (
      <div
        role="alert"
        className="flex basis-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-bahaya p-4"
      >
        <p className="font-semibold text-bahaya">
          Suara terhenti oleh tablet. Pesanan baru tidak akan berbunyi.
        </p>
        <Button onClick={() => void sound.enable()}>Nyalakan lagi</Button>
      </div>
    )
  }

  if (!sound.enabled) {
    return (
      <div className="flex basis-full flex-wrap items-center justify-between gap-3 rounded-2xl bg-susu p-4">
        <p>
          <span className="font-semibold">Suara notifikasi mati.</span>{' '}
          <span className="text-debu">Kamu tidak akan mendengar pesanan baru.</span>
        </p>
        <Button onClick={() => void sound.enable()}>Aktifkan suara</Button>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <p className="mr-2 font-semibold text-kopi">Suara menyala</p>
      <Button variant="quiet" onClick={sound.test}>
        Tes suara
      </Button>
      <Button variant="quiet" onClick={sound.disable}>
        Matikan
      </Button>
    </div>
  )
}