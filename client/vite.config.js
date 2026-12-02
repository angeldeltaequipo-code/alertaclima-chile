import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base relativa: la app funciona servida en la raíz o en una subcarpeta.
export default defineConfig({
  base: './',
  // versión que acompaña los reportes de errores: el número de compilación de Android o el commit
  define: { __VERSION__: JSON.stringify(process.env.VERSION_CODE || (process.env.GITHUB_SHA ?? '').slice(0, 7) || 'local') },
  // MapLibre 6: módulo ES; el trabajador (maplibre-gl-worker.mjs) se empaqueta aparte y se indica con setWorkerUrl.
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icono.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'ZUMI',
        short_name: 'ZUMI',
        description: 'Alertas oficiales, sismos, SOS y tu familia en el mapa, con tu amigo ZUMI.',
        lang: 'es-CL',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // «Compartir → ZUMI» desde WhatsApp o Google Maps (Android): abre la ruta hacia esa ubicación
        share_target: { action: './?compartir=1', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
      },
      // Service worker propio (src/sw.js): sin conexión + notificaciones.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // La vista de calle (1 MB) solo se descarga si alguien la abre; no se guarda por adelantado.
        globIgnores: ['**/VistaCalle-*'],
      },
    }),
  ],
  build: {
    rollupOptions: {
      // zumi3d.html: página de prueba de ZUMI en 3D (estilo Talking Tom)
      input: { main: 'index.html', zumi3d: 'zumi3d.html' },
      output: {
        manualChunks(id) {
          if (id.includes('leaflet')) return 'mapa'
        },
      },
    },
  },
})
