import logo from '../assets/logo-4senz.png'

export function Header({ tableNumber }: { tableNumber?: string }) {
  return (
    <header className="flex items-center justify-between px-5 pb-3 pt-5">
      <img src={logo} alt="4Senz" className="h-11 w-auto" />
      {tableNumber && (
        <p className="rounded-full bg-susu px-3 py-1 text-sm font-semibold text-kopi">
          Meja {tableNumber}
        </p>
      )}
    </header>
  )
}