import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    // Cada pantalla en su propio archivo: el Mapa de Red no descarga el código de
    // los demás módulos (antes todo iba en un solo archivo de 1.3 MB).
    TanStackRouterVite({ autoCodeSplitting: true }),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/api/cliente': {
        target: 'https://api.energy.zeia.com.pe',
        changeOrigin: true,
      },
    },
  },
})
