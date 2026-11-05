import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { Button } from '../components/Button'
import { CartBar } from '../components/CartBar'
import { Header } from '../components/Header'
import { ProductRow } from '../components/ProductRow'
import { ProductSheet } from '../components/ProductSheet'
import { useCartSummary } from '../hooks/useCartSummary'
import { menuQuery } from '../lib/queries'
import { loadTableSession } from '../lib/table-session'
import { ActiveOrderBanner } from '../components/ActiveOrderBanner'
import type { Product } from '../lib/types'


const sectionId = (categoryId: number) => `kategori-${categoryId}`

function scrollToSection(id: string) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
}

// Menandai kategori yang sedang terlihat saat halaman digulir
function useActiveSection(ids: string[]) {
  const key = ids.join(',')
  const [active, setActive] = useState('')

  useEffect(() => {
    const list = key ? key.split(',') : []
    if (list.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-72px 0px -65% 0px' },
    )

    for (const id of list) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [key])

  return active || key.split(',')[0]
}

function MenuSkeleton() {
  return (
    <div className="px-5 pt-6" aria-busy="true" aria-label="Memuat menu">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="py-4">
          <div className="h-4 w-1/2 rounded bg-susu motion-safe:animate-pulse" />
          <div className="mt-2 h-3 w-3/4 rounded bg-susu motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  )
}

export default function Menu() {
  const [session] = useState(loadTableSession)
  const [selected, setSelected] = useState<Product | null>(null)

  const { data, error, isPending, isError, refetch } = useQuery(menuQuery)
  const { itemCount, total } = useCartSummary()

  const active = useActiveSection(data?.categories.map((c) => sectionId(c.id)) ?? [])

  // Tanpa meja (belum memindai QR), arahkan ke halaman awal
  if (!session) return <Navigate to="/" replace />

  let body: ReactNode
  if (isPending) {
    body = <MenuSkeleton />
  } else if (isError || !data) {
    body = (
      <div className="px-5 pt-8">
        <h1 className="text-xl font-bold">Menu belum bisa dibuka</h1>
        <p className="mt-2 text-debu">{error?.message ?? 'Terjadi kesalahan, coba lagi.'}</p>
        <Button className="mt-5" onClick={() => refetch()}>
          Coba lagi
        </Button>
      </div>
    )
  } else if (data.categories.length === 0) {
    body = (
      <div className="px-5 pt-8">
        <h1 className="text-xl font-bold">Menu belum tersedia</h1>
        <p className="mt-2 text-debu">Minta bantuan staf untuk memesan.</p>
      </div>
    )
  } else {
    body = (
      <>
        <nav
          aria-label="Kategori menu"
          className="sticky top-0 z-10 border-b border-garis bg-kertas"
        >
          <ul className="flex gap-6 overflow-x-auto px-5">
            {data.categories.map((category) => {
              const id = sectionId(category.id)
              const isActive = id === active
              return (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => scrollToSection(id)}
                    aria-current={isActive ? 'true' : undefined}
                    className={`min-h-12 whitespace-nowrap border-b-2 py-3 font-semibold ${
                      isActive ? 'border-kopi text-kopi' : 'border-transparent text-debu'
                    }`}
                  >
                    {category.name}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <main className={itemCount > 0 ? 'px-5 pb-28' : 'px-5 pb-16'}>
          {data.categories.map((category) => (
            <section key={category.id} id={sectionId(category.id)} className="scroll-mt-16 pt-6">
              <h2 className="text-xl font-bold">{category.name}</h2>
              <ul className="divide-y divide-garis">
                {category.products.map((product) => (
                  <ProductRow key={product.id} product={product} onSelect={setSelected} />
                ))}
              </ul>
            </section>
          ))}
        </main>
      </>
    )
  }

  return (
    <>
      <Header tableNumber={session.tableNumber} />
      <ActiveOrderBanner />
      {body}
      {selected && (
        <ProductSheet key={selected.id} product={selected} onClose={() => setSelected(null)} />
      )}
      {itemCount > 0 && <CartBar itemCount={itemCount} total={total} />}
    </>
  )
}