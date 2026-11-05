import type { ReactNode } from 'react'

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-12 rounded-full border px-5 font-semibold ${
        active ? 'border-kopi bg-kopi text-kertas' : 'border-garis text-kopi'
      }`}
    >
      {children}
    </button>
  )
}