import { useId, useState, type InputHTMLAttributes } from 'react'
import { EyeIcon, EyeOffIcon } from './icons'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  error?: string
  hideLabel?: boolean
}

export function TextField({
  label,
  hint,
  error,
  hideLabel = false,
  type = 'text',
  className = '',
  ...props
}: TextFieldProps) {
  const id = useId()
  const [revealed, setRevealed] = useState(false)
  const isPassword = type === 'password'
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'block font-semibold'}>
        {label}
      </label>
      <div className={`relative ${hideLabel ? '' : 'mt-2'}`}>
        <input
          id={id}
          type={isPassword && revealed ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`h-14 w-full rounded-xl border border-garis bg-kertas pl-4 text-base placeholder:text-debu ${
            isPassword ? 'pr-14' : 'pr-4'
          }`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((value) => !value)}
            aria-label={revealed ? 'Sembunyikan password' : 'Tampilkan password'}
            aria-pressed={revealed}
            className="absolute right-1 top-1 grid h-12 w-12 place-items-center rounded-lg text-debu"
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-bahaya">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-sm text-debu">
            {hint}
          </p>
        )
      )}
    </div>
  )
}