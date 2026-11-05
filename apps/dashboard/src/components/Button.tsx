import type { ButtonHTMLAttributes } from 'react'

type Variant = 'primary' | 'quiet' | 'strong'
type Size = 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-kopi text-kertas active:opacity-90 disabled:opacity-50',
  strong: 'bg-tinta text-kertas active:opacity-90 disabled:opacity-50',
  quiet: 'border border-kopi text-kopi active:bg-susu disabled:opacity-50',
}

const sizes: Record<Size, string> = {
  md: 'min-h-12 px-6 py-2.5',
  lg: 'min-h-14 px-8 py-3',
}

// Dipakai juga oleh tautan yang harus tampil seperti tombol
export const buttonStyle = (variant: Variant = 'primary', size: Size = 'md', extra = '') =>
  `inline-flex items-center justify-center rounded-full font-semibold ${variants[variant]} ${sizes[size]} ${extra}`.trim()

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
}

export function Button({ variant = 'primary', size = 'md', className = '', ...props }: ButtonProps) {
  return <button type="button" className={buttonStyle(variant, size, className)} {...props} />
}