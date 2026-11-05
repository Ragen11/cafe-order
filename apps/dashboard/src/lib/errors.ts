import { ApiError } from './api'

// Pesan dari backend sudah berbahasa Indonesia dan jelas, jadi dipakai langsung.
// Kesalahan tak dikenal diganti kalimat umum supaya tidak menampilkan istilah teknis.
export function errorText(error: unknown, fallback = 'Belum bisa disimpan. Coba lagi.') {
  if (error instanceof ApiError) {
    if (error.status === 429) return 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.'
    if (error.code !== 'UNKNOWN' && error.code !== 'INTERNAL_ERROR') return error.message
  }
  return fallback
}