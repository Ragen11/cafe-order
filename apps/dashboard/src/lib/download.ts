import { ApiError } from './api'

// Mengunduh file dari API lewat fetch, supaya kesalahan (misalnya rentang terlalu besar)
// tampil di halaman ini, bukan membuka halaman JSON.
export async function downloadFile(url: string) {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.',
    )
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'UNKNOWN',
      body?.error?.message ?? 'Terjadi kesalahan, coba lagi.',
    )
  }

  const blob = await res.blob()
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'laporan'

  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000)
}