import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const headers = { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups' }

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true, headers },
  preview: { headers },
})
