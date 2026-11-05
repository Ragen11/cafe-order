import { useId, type ReactNode, type SelectHTMLAttributes } from 'react'

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string
  error?: string
  children: ReactNode
}

export function SelectField({ label, error, className = '', children, ...props }: SelectFieldProps) {
  const id = useId()

  return (
    <div className={className}>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-2 h-14 w-full rounded-xl border border-garis bg-kertas px-4 text-base"
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-bahaya">
          {error}
        </p>
      )}
    </div>
  )
}