import { StrictMode, Suspense, useEffect, useState } from 'react'
import { lazySeguro } from './services/cargaSegura'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'

import { esNativa, iniciarNativo } from './services/nativo'
import { montarMarco, usarMarco } from './services/marcoEscritorio'
import { vigilarErrores } from './services/errores'

vigilarErrores()

// Service worker: guarda la interfaz para abrir sin conexión y se actualiza solo.
// En la app de tienda (Capacitor) la interfaz ya viene dentro de la app: no hace falta.
if (!esNativa()) registerSW({ immediate: true })
// Si quedó una versión vieja en caché y falta un trozo de la app, se recarga una vez (ver cargaSegura.js).
window.addEventListener('vite:preloadError', (ev) => {
  try {
    if (sessionStorage.getItem('ac:recarga-version')) return
    sessionStorage.setItem('ac:recarga-version', '1')
  } catch {
    return
  }
  ev.preventDefault()
  location.reload()
})
setTimeout(() => {
  try {
    sessionStorage.removeItem('ac:recarga-version')
  } catch {
    /* sin almacenamiento */
  }
}, 20000)
// Tocar una notificación abre el detalle de alertas; si es de un sismo, la pantalla de Riesgos.
const abrirAviso = (d) => {
  // «Buenos días de ZUMI» con la app ya abierta: ZUMI cuenta el día
  if (d?.tipo === 'manana' || /#dia$/.test(d?.url ?? '')) {
    history.replaceState(null, '', location.pathname + location.search + '#dia')
    return window.dispatchEvent(new CustomEvent('ac:escuchar-dia'))
  }
  window.dispatchEvent(new CustomEvent(d?.tipo === 'sismo' || /ver=sismos/.test(d?.url ?? '') ? 'ac:ver-sismos' : 'ac:abrir-alertas'))
}
iniciarNativo({ onAbrirAviso: abrirAviso })
navigator.serviceWorker?.addEventListener?.('message', (e) => e.data?.tipo === 'notificacion-abierta' && abrirAviso(e.data))

// El panel de administración vive en la misma app, en la dirección …/#admin.
const PanelAdmin = lazySeguro(() => import('./components/admin/PanelAdmin.jsx'))

function Raiz() {
  const [admin, setAdmin] = useState(() => location.hash === '#admin')
  useEffect(() => {
    const cambio = () => setAdmin(location.hash === '#admin')
    window.addEventListener('hashchange', cambio)
    return () => window.removeEventListener('hashchange', cambio)
  }, [])
  if (!admin) return <App />
  return (
    <Suspense fallback={<p className="p-6">Cargando panel…</p>}>
      <PanelAdmin />
    </Suspense>
  )
}

// En un computador la app se muestra dentro de un teléfono (la misma experiencia que en el celular)
if (usarMarco(esNativa())) montarMarco()
else
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Raiz />
    </StrictMode>,
  )
// Si la primera pantalla no tiene escenario (sin conexión, etc.), la portada se va igual
setTimeout(() => window.__quitarSplash?.(), 2500)
