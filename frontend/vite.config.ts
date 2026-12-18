import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// In development, /api is forwarded to the local Lambda stand-in (backend/dev-server.mjs).
// In production, set VITE_API_URL to the API Gateway URL from `sam deploy`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8787' },
  },
})
