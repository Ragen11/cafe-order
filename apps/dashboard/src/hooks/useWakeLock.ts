import { useEffect, useState } from 'react'

type WakeLockStatus = 'pending' | 'on' | 'off' | 'unsupported'

// Layar tablet tidak tertidur selama halaman ini terbuka.
// Hanya berfungsi lewat HTTPS (atau localhost), dan dilepas browser saat tab disembunyikan.
export function useWakeLock() {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [status, setStatus] = useState<WakeLockStatus>(supported ? 'pending' : 'unsupported')

  useEffect(() => {
    if (!supported) return

    const lock: { current: WakeLockSentinel | null } = { current: null }
    let cancelled = false

    async function request() {
      if (lock.current && !lock.current.released) return
      try {
        const sentinel = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void sentinel.release()
          return
        }
        lock.current = sentinel
        setStatus('on')
        sentinel.addEventListener('release', () => {
          if (!cancelled) setStatus('off')
        })
      } catch {
        if (!cancelled) setStatus('off')
      }
    }

    // Saat kembali ke tab ini, minta ulang
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') void request()
    }

    void request()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void lock.current?.release()
    }
  }, [supported])

  return status
}