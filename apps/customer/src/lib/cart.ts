import type { CartLine } from '../stores/cart'
import type { MenuResponse, Product, Variant } from './types'

export type ResolvedLine = {
  line: CartLine
  product: Product
  variants: { groupName: string; variant: Variant }[]
  unitPrice: number
  total: number
}

function resolveLine(line: CartLine, products: Map<number, Product>): ResolvedLine | null {
  const product = products.get(line.productId)
  if (!product || !product.isAvailable) return null // produk sudah tidak ada atau sedang habis

  const variants: ResolvedLine['variants'] = []
  for (const variantId of line.variantIds) {
    let found: ResolvedLine['variants'][number] | null = null
    for (const group of product.variantGroups) {
      const variant = group.variants.find((v) => v.id === variantId)
      if (variant) {
        found = { groupName: group.name, variant }
        break
      }
    }
    if (!found) return null // varian sudah tidak tersedia
    variants.push(found)
  }

  // Grup wajib yang belum terpilih, misalnya admin menambah grup baru setelah item masuk keranjang
  for (const group of product.variantGroups) {
    const covered = variants.some((v) => group.variants.some((gv) => gv.id === v.variant.id))
    if (group.isRequired && !covered) return null
  }

  const unitPrice =
    product.price + variants.reduce((sum, v) => sum + v.variant.priceAdjustment, 0)
  return { line, product, variants, unitPrice, total: unitPrice * line.quantity }
}

// Mencocokkan isi keranjang dengan menu terkini. "missing" = baris yang tidak bisa dipesan lagi.
export function resolveCart(lines: CartLine[], menu: MenuResponse | undefined) {
  const resolved: ResolvedLine[] = []
  const missing: CartLine[] = []
  if (!menu) return { resolved, missing, itemCount: 0, total: 0 }

  const products = new Map<number, Product>()
  for (const category of menu.categories) {
    for (const product of category.products) products.set(product.id, product)
  }

  for (const line of lines) {
    const result = resolveLine(line, products)
    if (result) resolved.push(result)
    else missing.push(line)
  }

  return {
    resolved,
    missing,
    itemCount: resolved.reduce((sum, r) => sum + r.line.quantity, 0),
    total: resolved.reduce((sum, r) => sum + r.total, 0),
  }
}