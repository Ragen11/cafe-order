export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-12 w-16 shrink-0 place-items-center disabled:opacity-50"
    >
      <span
        className={`relative h-8 w-14 rounded-full border-2 motion-safe:transition-colors ${
          checked ? 'border-kopi bg-kopi' : 'border-debu bg-kertas'
        }`}
      >
        <span
          className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full motion-safe:transition-transform ${
            checked ? 'translate-x-6 bg-kertas' : 'translate-x-0 bg-debu'
          }`}
        />
      </span>
    </button>
  )
}