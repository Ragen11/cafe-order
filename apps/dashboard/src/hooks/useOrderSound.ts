import { useCallback, useEffect, useRef, useState } from 'react'

// Dua nada pendek naik, dibuat langsung oleh browser sehingga tidak butuh file suara
function playChime(context: AudioContext) {
  const start = context.currentTime

  for (const [index, frequency] of [880, 1174.66].entries()) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const at = start + index * 0.22

    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.7)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.75)
  }
}

export function useOrderSound() {
  const supported = typeof window !== 'undefined' && 'AudioContext' in window
  const contextRef = useRef<AudioContext | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    return () => {
      void contextRef.current?.close()
    }
  }, [])

  // Harus dipanggil dari ketukan pengguna, kalau tidak browser menolak bersuara
  const enable = useCallback(async () => {
    if (!contextRef.current) {
      const created = new AudioContext()
      // Tablet bisa menghentikan suara sendiri (layar mati, aplikasi lain berbunyi)
      created.addEventListener('statechange', () => setBlocked(created.state !== 'running'))
      contextRef.current = created
    }
    const context = contextRef.current
    await context.resume().catch(() => undefined)
    setEnabled(true)
    setBlocked(context.state !== 'running')
    playChime(context)
  }, [])

  const disable = useCallback(() => {
    setEnabled(false)
    setBlocked(false)
  }, [])

  const play = useCallback(() => {
    const context = contextRef.current
    if (!enabled || !context) return

    if (context.state !== 'running') {
      void context.resume().catch(() => undefined)
      setBlocked(true)
      return
    }
    playChime(context)
  }, [enabled])

  const test = useCallback(() => {
    const context = contextRef.current
    if (context && context.state === 'running') playChime(context)
  }, [])

  return { supported, enabled, blocked, enable, disable, play, test }
}

export type OrderSound = ReturnType<typeof useOrderSound>