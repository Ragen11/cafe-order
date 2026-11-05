import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    // Kalau 5174 sedang dipakai, Vite berhenti dan memberi tahu, bukan diam-diam pindah port.
    // Backend hanya mengizinkan alamat 5173 dan 5174 (CORS_ORIGINS), jadi port lain akan ditolak.
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
})