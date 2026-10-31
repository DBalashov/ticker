import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Yahoo Finance не отдаёт CORS-заголовки, поэтому в dev/preview ходим через прокси.
// Для production нужен свой прокси/бэкенд: задайте адрес в VITE_YAHOO_BASE.
const yahooProxy = {
  '/api/yahoo': {
    target: 'https://query1.finance.yahoo.com',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/yahoo/, ''),
    headers: { 'User-Agent': 'Mozilla/5.0' },
  },
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { proxy: yahooProxy },
  preview: { proxy: yahooProxy },
})
