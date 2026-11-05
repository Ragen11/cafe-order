import { useEffect, useState } from 'react'

// Ketukan pertama hanya "mengunci". Ketukan kedua dalam batas waktu baru menjalankan aksinya.
export function useConfirmTap(onConfirm: () => void, timeoutMs = 4_000) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), timeoutMs)
    return () => clearTimeout(timer)
  }, [armed, timeoutMs])

  function onClick() {
    if (!armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    onConfirm()
  }

  return { armed, onClick }
}