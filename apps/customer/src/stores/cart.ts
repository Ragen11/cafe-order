import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type CartLine = {
  key: string
  productId: number
  name: string
  variantIds: number[]
  quantity: number
}

const MAX_QUANTITY = 99
const MAX_LINES = 30

// Pilihan yang sama (produk + varian yang sama) selalu menghasilkan kunci yang sama
const lineKey = (productId: number, variantIds: number[]) =>
  `${productId}:${[...variantIds].sort((a, b) => a - b).join('-')}`

type CartState = {
  lines: CartLine[]
  add: (input: {
    productId: number
    name: string
    variantIds: number[]
    quantity: number
  }) => boolean
  setQuantity: (key: string, quantity: number) => void
  remove: (key: string) => void
  clear: () => void
}

// Isi localStorage bisa rusak atau diubah orang, jadi dicek bentuknya sebelum dipakai
function isCartLine(value: unknown): value is CartLine {
  if (typeof value !== 'object' || value === null) return false
  const line = value as Record<string, unknown>
  return (
    typeof line.key === 'string' &&
    typeof line.name === 'string' &&
    Number.isInteger(line.productId) &&
    Array.isArray(line.variantIds) &&
    line.variantIds.every((id) => Number.isInteger(id)) &&
    Number.isInteger(line.quantity) &&
    (line.quantity as number) >= 1 &&
    (line.quantity as number) <= MAX_QUANTITY
  )
}

function sanitizeLines(persisted: unknown): CartLine[] {
  const lines = (persisted as { lines?: unknown } | null)?.lines
  return Array.isArray(lines) ? lines.filter(isCartLine).slice(0, MAX_LINES) : []
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],

      // Mengembalikan false kalau keranjang penuh
      add: ({ productId, name, variantIds, quantity }) => {
        const { lines } = get()
        const sorted = [...variantIds].sort((a, b) => a - b)
        const key = lineKey(productId, sorted)

        if (lines.some((line) => line.key === key)) {
          set({
            lines: lines.map((line) =>
              line.key === key
                ? { ...line, quantity: Math.min(line.quantity + quantity, MAX_QUANTITY) }
                : line,
            ),
          })
          return true
        }

        if (lines.length >= MAX_LINES) return false

        set({
          lines: [
            ...lines,
            { key, productId, name, variantIds: sorted, quantity: Math.min(quantity, MAX_QUANTITY) },
          ],
        })
        return true
      },

      setQuantity: (key, quantity) =>
        set((state) => ({
          lines:
            quantity < 1
              ? state.lines.filter((line) => line.key !== key)
              : state.lines.map((line) =>
                  line.key === key
                    ? { ...line, quantity: Math.min(quantity, MAX_QUANTITY) }
                    : line,
                ),
        })),

      remove: (key) => set((state) => ({ lines: state.lines.filter((line) => line.key !== key) })),

      clear: () => set({ lines: [] }),
    }),
    {
      name: '4senz:cart',
      version: 1,
      partialize: (state) => ({ lines: state.lines }),
      merge: (persisted, current) => ({ ...current, lines: sanitizeLines(persisted) }),
    },
  ),
)