import type { ReactNode } from 'react'

export function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto min-h-dvh max-w-[30rem] bg-kertas">{children}</div>
}