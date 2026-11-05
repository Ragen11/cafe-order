import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'md' | 'lg' }

const sizes = {
  md: 'min-h-11 px-6 py-2.5',
  lg: 'min-h-14 px-6 py-3',
}

export function Button({ size = 'md', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`rounded-full bg-kopi font-semibold text-kertas active:opacity-90 disabled:opacity-50 ${sizes[size]} ${className}`}
      {...props}
    />
  )
}