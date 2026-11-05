import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useConfirmTap } from '../hooks/useConfirmTap'
import { api } from '../lib/api'
import { errorText } from '../lib/errors'
import { adminProductsQuery } from '../lib/queries'
import { Button } from './Button'
import { CameraIcon } from './icons'
import { Modal } from './Modal'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024

// Pemeriksaan cepat di layar. Server tetap memeriksa isi file yang sebenarnya.
function checkFile(file: File) {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return 'Pilih foto berformat JPG, PNG, atau WebP. Foto HEIC dari iPhone belum didukung.'
  }
  if (file.size > MAX_BYTES) return 'Foto terlalu besar. Maksimal 10 MB.'
  return null
}

const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

export function ProductPhotoModal({
  productId,
  onClose,
}: {
  productId: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const product = useQuery(adminProductsQuery).data?.products.find((item) => item.id === productId)

  const inputRef = useRef<HTMLInputElement>(null)
  const urlRef = useRef<string | null>(null)
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  // Alamat sementara untuk pratinjau dilepas saat jendela ditutup
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    },
    [],
  )

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file)
      // Tanpa header Content-Type: browser mengisinya sendiri, lengkap dengan batas bagian-bagiannya
      return api(`/admin/products/${productId}/image`, { method: 'PUT', body })
    },
    onSuccess: onClose,
    onSettled: refresh,
  })

  const remove = useMutation({
    mutationFn: () => api(`/admin/products/${productId}/image`, { method: 'DELETE' }),
    onSuccess: onClose,
    onSettled: refresh,
  })

  const confirmRemove = useConfirmTap(() => remove.mutate())

  if (!product) return null

  const busy = upload.isPending || remove.isPending
  const shownUrl = picked?.url ?? product.image

  function discard() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
    setPicked(null)
  }

  function handleChoose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // supaya memilih file yang sama lagi tetap terdeteksi
    if (!file) return

    const problem = checkFile(file)
    if (problem) {
      setFileError(problem)
      return
    }

    setFileError(null)
    upload.reset()
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    const url = URL.createObjectURL(file)
    urlRef.current = url
    setPicked({ file, url })
  }

  return (
    <Modal
      title={`Foto ${product.name}`}
      onClose={onClose}
      dismissable={!busy}
      footer={
        <div className="flex justify-end">
          <Button disabled={busy} onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleChoose}
      />

      <div className="flex flex-wrap gap-6">
        <div className="shrink-0">
          <div className="grid h-64 w-64 place-items-center overflow-hidden rounded-2xl border border-garis bg-susu text-debu">
            {shownUrl ? (
              <img src={shownUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="text-center">
                <CameraIcon className="mx-auto" />
                <p className="mt-2">Belum ada foto</p>
              </div>
            )}
          </div>
          {(picked || product.image) && (
            <p className="mt-2 text-sm text-debu">
              {picked ? 'Pratinjau potongan persegi' : 'Foto saat ini'}
            </p>
          )}
        </div>

        <div className="min-w-0 flex-1 basis-56 space-y-4">
          <p className="text-debu">
            Foto dipotong persegi dari tengah dan dikecilkan otomatis. Pakai JPG, PNG, atau WebP
            dengan sisi terpendek minimal 300 piksel dan ukuran maksimal 10 MB. Hasil terbaik kalau
            objeknya ada di tengah foto.
          </p>

          {picked && (
            <p className="text-sm">
              <span className="font-semibold">{picked.file.name}</span> (
              {megabytes(picked.file.size)})
            </p>
          )}

          {fileError && (
            <p role="alert" className="text-bahaya">
              {fileError}
            </p>
          )}
          {upload.isError && (
            <p role="alert" className="text-bahaya">
              {errorText(upload.error, 'Foto belum bisa diunggah. Coba lagi.')}
            </p>
          )}
          {remove.isError && (
            <p role="alert" className="text-bahaya">
              {errorText(remove.error, 'Foto belum bisa dihapus. Coba lagi.')}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {picked ? (
              <>
                <Button disabled={busy} onClick={() => upload.mutate(picked.file)}>
                  {upload.isPending ? 'Mengunggah...' : 'Simpan foto'}
                </Button>
                <Button variant="quiet" disabled={busy} onClick={() => inputRef.current?.click()}>
                  Pilih foto lain
                </Button>
                <Button variant="quiet" disabled={busy} onClick={discard}>
                  Batal pilih
                </Button>
              </>
            ) : (
              <>
                <Button disabled={busy} onClick={() => inputRef.current?.click()}>
                  {product.image ? 'Ganti foto' : 'Pilih foto'}
                </Button>
                {product.image && (
                  <Button
                    variant={confirmRemove.armed ? 'strong' : 'quiet'}
                    disabled={busy}
                    onClick={confirmRemove.onClick}
                  >
                    {confirmRemove.armed ? 'Ketuk lagi untuk menghapus' : 'Hapus foto'}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}