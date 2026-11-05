export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, init)
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.',
    )
  }

  if (!res.ok) {
    // Backend selalu menjawab error dalam bentuk { error: { code, message } }
    const body = await res.json().catch(() => null)
    throw new ApiError(
      res.status,
      body?.error?.code ?? 'UNKNOWN',
      body?.error?.message ?? 'Terjadi kesalahan, coba lagi.',
    )
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

// Isi permintaan JSON, supaya pemanggil cukup menyebut metode dan datanya
export function json(method: 'POST' | 'PATCH' | 'PUT', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}