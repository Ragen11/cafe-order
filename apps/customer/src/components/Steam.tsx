export function Steam({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 32"
      width="24"
      height="32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`overflow-visible ${className}`}
    >
      <path className="steam-wisp" d="M8 28c-3-4 3-6 0-10s3-6 0-10" />
      <path className="steam-wisp steam-wisp-late" d="M16 26c-3-4 3-6 0-10s3-6 0-10" />
    </svg>
  )
}