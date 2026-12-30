import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: { fs: { allow: ['.', '../backend/src/modules/catalogue/trade.mjs', '../backend/src/modules/catalogue/load.mjs'] } },
  plugins: [react(), tailwindcss()],
})