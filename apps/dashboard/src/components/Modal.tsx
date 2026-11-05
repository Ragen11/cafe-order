import { useEffect, useId, useRef, type ReactNode } from 'react'

type ModalProps = {
  title: string
  onClose: () => void
  // false = Esc dan ketukan di area gelap tidak menutup (dipakai saat ada isian yang belum disimpan)
  dismissable?: boolean
  size?: 'md' | 'lg'
  footer?: ReactNode
  children: ReactNode
}

export function Modal({
  title,
  onClose,
  dismissable = true,
  size = 'md',
  footer,
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    ref.current?.showModal()
    document.body.style.overflow = 'hidden' // halaman di belakang tidak ikut tergulir
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (!dismissable) event.preventDefault()
      }}
      onClick={(event) => {
        if (dismissable && event.target === event.currentTarget) ref.current?.close()
      }}
      className={`fixed inset-0 m-auto h-fit max-h-[90dvh] w-[calc(100%-2rem)] overflow-hidden rounded-3xl bg-kertas p-0 text-tinta backdrop:bg-tinta/50 ${
        size === 'lg' ? 'max-w-3xl' : 'max-w-xl'
      }`}
    >
      <div className="flex max-h-[90dvh] flex-col">
        <h2 id={titleId} className="border-b border-garis px-6 py-4 text-xl font-bold">
          {title}
        </h2>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="border-t border-garis px-6 py-4">{footer}</div>}
      </div>
    </dialog>
  )
}