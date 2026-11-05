const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

// 22000 menjadi "Rp22.000"
export const formatRupiah = (amount: number) => rupiah.format(amount).replace(/\s/g, '')