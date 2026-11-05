import type { AdminProduct } from './types'

const MAX_MONEY = 10_000_000

let counter = 0
// Id sementara untuk daftar di layar. Sengaja bukan crypto.randomUUID:
// itu tidak tersedia di halaman HTTP biasa (misalnya lewat alamat IP laptop).
export const newKey = () => `k${++counter}`

export type VariantDraft = {
  key: string
  name: string
  priceAdjustment: string
  isAvailable: boolean
}

export type GroupDraft = {
  key: string
  name: string
  isRequired: boolean
  variants: VariantDraft[]
}

export type ProductDraft = {
  name: string
  description: string
  price: string
  categoryId: string
  isAvailable: boolean
  groups: GroupDraft[]
}

export const emptyVariant = (): VariantDraft => ({
  key: newKey(),
  name: '',
  priceAdjustment: '0',
  isAvailable: true,
})

export const emptyGroup = (): GroupDraft => ({
  key: newKey(),
  name: '',
  isRequired: true,
  variants: [emptyVariant()],
})

export function emptyDraft(categoryId: number | null): ProductDraft {
  return {
    name: '',
    description: '',
    price: '',
    categoryId: categoryId === null ? '' : String(categoryId),
    isAvailable: true,
    groups: [],
  }
}

export function draftFromProduct(product: AdminProduct): ProductDraft {
  return {
    name: product.name,
    description: product.description ?? '',
    price: String(product.price),
    categoryId: String(product.categoryId),
    isAvailable: product.isAvailable,
    groups: product.variantGroups.map((group) => ({
      key: newKey(),
      name: group.name,
      isRequired: group.isRequired,
      variants: group.variants.map((variant) => ({
        key: newKey(),
        name: variant.name,
        priceAdjustment: String(variant.priceAdjustment),
        isAvailable: variant.isAvailable,
      })),
    })),
  }
}

// Angka bulat tanpa titik atau huruf. Selain itu hasilnya NaN.
export function toInt(value: string) {
  const text = value.trim()
  return /^\d+$/.test(text) ? Number(text) : Number.NaN
}

export function groupsPayload(groups: GroupDraft[]) {
  return groups.map((group) => ({
    name: group.name.trim(),
    isRequired: group.isRequired,
    variants: group.variants.map((variant) => ({
      name: variant.name.trim(),
      priceAdjustment: toInt(variant.priceAdjustment),
      isAvailable: variant.isAvailable,
    })),
  }))
}

export function groupsChanged(a: ProductDraft, b: ProductDraft) {
  return JSON.stringify(groupsPayload(a.groups)) !== JSON.stringify(groupsPayload(b.groups))
}

// Hanya kolom yang berubah, supaya menyimpan tidak menimpa apa yang tidak disentuh
export function basicsPatch(draft: ProductDraft, base: ProductDraft) {
  const patch: {
    categoryId?: number
    name?: string
    description?: string
    price?: number
    isAvailable?: boolean
  } = {}

  if (draft.name.trim() !== base.name.trim()) patch.name = draft.name.trim()
  if (draft.description.trim() !== base.description.trim()) {
    patch.description = draft.description.trim()
  }
  if (draft.price.trim() !== base.price.trim()) patch.price = toInt(draft.price)
  if (draft.categoryId !== base.categoryId) patch.categoryId = Number(draft.categoryId)
  if (draft.isAvailable !== base.isAvailable) patch.isAvailable = draft.isAvailable

  return patch
}

export function isDirty(draft: ProductDraft, base: ProductDraft) {
  return Object.keys(basicsPatch(draft, base)).length > 0 || groupsChanged(draft, base)
}

export type DraftErrors = {
  name?: string
  categoryId?: string
  price?: string
  description?: string
  general?: string
  groups: Record<string, string>
  variants: Record<string, string>
}

export const emptyErrors: DraftErrors = { groups: {}, variants: {} }

export function hasErrors(errors: DraftErrors) {
  return Boolean(
    errors.name ||
      errors.categoryId ||
      errors.price ||
      errors.description ||
      errors.general ||
      Object.keys(errors.groups).length > 0 ||
      Object.keys(errors.variants).length > 0,
  )
}

const normalize = (text: string) => text.trim().toLowerCase()

export function validate(draft: ProductDraft): DraftErrors {
  const errors: DraftErrors = { groups: {}, variants: {} }

  if (!draft.name.trim()) errors.name = 'Nama produk wajib diisi'
  if (!draft.categoryId) errors.categoryId = 'Pilih kategori'

  const price = toInt(draft.price)
  if (!Number.isFinite(price) || price < 1 || price > MAX_MONEY) {
    errors.price = 'Isi harga dengan angka antara 1 dan 10.000.000'
  }
  if (draft.description.trim().length > 500) {
    errors.description = 'Deskripsi maksimal 500 karakter'
  }
  if (draft.groups.length > 5) errors.general = 'Maksimal 5 grup pilihan'

  for (const group of draft.groups) {
    const name = group.name.trim()

    if (!name) {
      errors.groups[group.key] = 'Nama grup wajib diisi'
    } else if (draft.groups.filter((g) => normalize(g.name) === normalize(name)).length > 1) {
      errors.groups[group.key] = 'Nama grup kembar'
    } else if (group.variants.length === 0) {
      errors.groups[group.key] = 'Tambahkan minimal satu pilihan'
    } else if (group.variants.length > 10) {
      errors.groups[group.key] = 'Maksimal 10 pilihan per grup'
    } else if (group.isRequired && !group.variants.some((v) => v.isAvailable)) {
      errors.groups[group.key] = 'Grup wajib harus punya minimal satu pilihan yang tersedia'
    }

    for (const variant of group.variants) {
      const variantName = variant.name.trim()
      const adjustment = toInt(variant.priceAdjustment)

      if (!variantName) {
        errors.variants[variant.key] = 'Nama pilihan wajib diisi'
      } else if (
        group.variants.filter((v) => normalize(v.name) === normalize(variantName)).length > 1
      ) {
        errors.variants[variant.key] = 'Nama pilihan kembar dalam grup ini'
      } else if (!Number.isFinite(adjustment) || adjustment > MAX_MONEY) {
        errors.variants[variant.key] = 'Isi tambahan harga dengan angka (0 kalau tidak ada)'
      }
    }
  }

  return errors
}