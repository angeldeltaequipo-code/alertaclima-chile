import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { createHash } from 'node:crypto'

// Política de seguridad de contenido (CSP) de la web, al final de la compilación: solo corre código de
// nuestro origen, de Google (entrar con cuenta, Firebase) y de Meta (píxel, cuando se active); los tres
// scripts en línea de index.html se autorizan por su hash. En la app Android se quita después de
// `cap sync` (el puente nativo de Capacitor inyecta su propio script en línea).
function cspWeb() {
  return {
    name: 'zumi-csp',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
          (m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
        )
        const csp = [
          "default-src 'self'",
          `script-src 'self' https://accounts.google.com https://www.gstatic.com https://apis.google.com https://connect.facebook.net ${hashes.join(' ')}`,
          "style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "media-src 'self' blob: data: https:",
          "connect-src 'self' blob: data: https: wss:",
          "worker-src 'self' blob:",
          // 'self': en computador la app corre dentro de un teléfono en pantalla (iframe del mismo sitio);
          // windy: el reproductor de las cámaras públicas.
          "frame-src 'self' https://accounts.google.com https://appleid.apple.com https://*.firebaseapp.com https://*.windy.com https://windy.com",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self' https://accounts.google.com https://appleid.apple.com",
        ].join('; ')
        return html
          .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/, '')
          .replace(
            '<meta charset="UTF-8" />',
            `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
          )
      },
    },
  }
}

// base relativa: la app funciona servida en la raíz o en una subcarpeta.
// La vista de calle (mapillary-js) arma su filtro de fotos con `new Function`, que la política de
// seguridad de la web (CSP, sin 'unsafe-eval') bloquea: el visor no abría. ZUMI no usa filtros, así que
// el caso sin filtro se resuelve con una función normal y la política queda igual de estricta.
function calleSinEval() {
  const viejo = 'return new Function("node", "return " + this._compile(filter) + ";");'
  return {
    name: 'calle-sin-eval',
    enforce: 'pre',
    transform(codigo, id) {
      if (!id.includes('mapillary-js') || !codigo.includes(viejo)) return null
      // y el lienzo transparente: donde la foto no alcanza a cubrir la pantalla se ve el fondo
      // desenfocado que pone VistaCalle, no un borde negro
      const lienzo = 'new WebGLRenderer({ canvas: canvas })'
      return {
        code: codigo.replace(viejo, 'if (filter == null || filter.length <= 1) return () => true; ' + viejo).replace(lienzo, 'new WebGLRenderer({ canvas: canvas, alpha: true })'),
        map: null,
      }
    },
  }
}

export default defineConfig({
  base: './',
  // versión que acompaña los reportes de errores: el número de compilación de Android o el commit
  define: {
    __VERSION__: JSON.stringify(process.env.VERSION_CODE || (process.env.GITHUB_SHA ?? '').slice(0, 7) || 'local'),
  },
  // MapLibre 6: módulo ES; el trabajador (maplibre-gl-worker.mjs) se empaqueta aparte y se indica con setWorkerUrl.
  plugins: [
    cspWeb(),
    calleSinEval(),
    react(),
    tailwindcss(),
    VitePWA({
      // «prompt»: la versión nueva queda esperando y entra la próxima vez que se abre la app.
      // Con «autoUpdate» la app se recargaba sola en medio del uso (se veía la pantalla negra de «ZUMI»).
      registerType: 'prompt',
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
