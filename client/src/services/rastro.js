// Comportamiento de uso para el panel del dueño: pantallas, botones tocados, preguntas a ZUMI, planes,
// duración de la sesión. Se junta en lotes y se manda cada pocos segundos (o al salir de la app).
// Va con el id al azar de la instalación y, si hay cuenta, con la sesión (para ver al cliente completo).
// No se manda texto escrito por la persona: solo nombres de pantallas, botones y categorías.
import { API_URL } from './reportes'
import { idInstalacion } from './metricas'
import { cabeceraSesion } from './sesion'
import { esNativa, plataforma } from './nativo'

const cola = []
let temporizador = null
let ultimoClic = { d: '', en: 0 }
let comunaActual = null
let inicioSesion = Date.now()
let activoDesde = Date.now()
let segundosActivos = 0
let instalado = false

const plataformaActual = () => (esNativa() ? plataforma() : matchMedia?.('(display-mode: standalone)').matches ? 'pwa' : 'web')
const version = () => (typeof __VERSION__ === 'undefined' ? null : __VERSION__)

export const fijarComuna = (cut) => (comunaActual = cut ?? null)

// De dónde llegó esta instalación: ?de=tarjeta, ?utm_source=facebook&utm_campaign=..., #familia=…
// Se lee la primera vez y queda guardado: así el panel sabe si la cuenta vino de un anuncio, de una
// tarjeta compartida o de una invitación familiar, aunque la cuenta se cree días después.
const K_ORIGEN = 'ac:origen'
export function origen() {
  try {
    const guardado = localStorage.getItem(K_ORIGEN)
    if (guardado) return guardado
  } catch {
    /* sin almacenamiento */
  }
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  const limpio = (v) => (v ? String(v).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) : '')
  let o = null
  if (q.get('utm_source')) o = ['utm', limpio(q.get('utm_source')), limpio(q.get('utm_medium')), limpio(q.get('utm_campaign')), limpio(q.get('utm_content'))].filter(Boolean).join(':')
  else if (q.get('de')) o = `de:${limpio(q.get('de'))}`
  else if (/familia=/.test(location.hash)) o = 'familia:invitacion'
  else if (document.referrer && !document.referrer.startsWith(location.origin)) {
    try {
      o = `ref:${new URL(document.referrer).hostname.replace(/^www\./, '').slice(0, 40)}`
    } catch {
      o = null
    }
  }
  if (!o) return null
  try {
    localStorage.setItem(K_ORIGEN, o)
  } catch {
    /* sin almacenamiento */
  }
  return o
}

/** El origen que entrega Google Play al instalar (utm de un anuncio, una publicación o una página nuestra). */
export function anotarOrigen(fuente, medio, campana, contenido) {
  const limpio = (v) => (v ? String(v).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24) : '')
  // «google-play / organic» es la búsqueda normal de la tienda: también sirve saberlo
  const o = ['play', limpio(fuente), limpio(medio), limpio(campana), limpio(contenido)].filter(Boolean).join(':')
  try {
    if (localStorage.getItem(K_ORIGEN)) return
    localStorage.setItem(K_ORIGEN, o)
  } catch {
    return
  }
  rastro('instalar', `origen:${o}`)
}

/** Anota un evento: rastro('clic', 'SOS'), rastro('sesion', 'fin', 120). Nunca lanza. */
export function rastro(t, d = null, v = null) {
  if (!API_URL) return
  try {
    cola.push({ t, d: d == null ? null : String(d).slice(0, 80), v: v == null ? null : Math.round(Number(v)) })
    if (cola.length >= 25) enviar()
    else if (!temporizador) temporizador = setTimeout(enviar, 8000)
  } catch {
    /* nunca molesta a la app */
  }
}

function lote() {
  const id = idInstalacion()
  if (!id) return null
  return { id, plataforma: plataformaActual(), version: version(), comuna: comunaActual, eventos: cola.splice(0, 60) }
}

function enviar(final = false) {
  clearTimeout(temporizador)
  temporizador = null
  if (!cola.length) return
  const cuerpo = lote()
  if (!cuerpo) return
  const json = JSON.stringify(cuerpo)
  const url = `${API_URL}/api/metricas/rastro`
  const sesion = cabeceraSesion()
  // Al cerrar la app, el navegador puede cortar un fetch normal: sendBeacon llega igual (sin sesión).
  if (final && !sesion.authorization && navigator.sendBeacon) {
    try {
      if (navigator.sendBeacon(url, new Blob([json], { type: 'text/plain' }))) return
    } catch {
      /* se intenta con fetch */
    }
  }
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...sesion }, body: json, keepalive: true }).catch(() => {})
  if (cola.length) temporizador = setTimeout(enviar, 2000)
}

/** Lo instala la app una vez: clics automáticos, inicio y fin de sesión. */
export function instalarRastro() {
  if (instalado || typeof document === 'undefined') return
  instalado = true
  rastro('sesion', 'inicio')
  const o = origen()
  if (o) rastro('instalar', `origen:${o}`)
  // Clics: cualquier botón o enlace, con su data-rastro, su aria-label o su texto corto. Nada escrito por la persona.
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target instanceof Element ? e.target.closest('[data-rastro], button, a[href], [role="button"], [role="tab"], [role="radio"]') : null
      if (!el) return
      let d = el.getAttribute('data-rastro') ?? el.getAttribute('aria-label')
      if (!d) {
        const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
        d = t.length >= 2 && t.length <= 40 ? t : null
      }
      if (!d) return
      // nombres de comunas y datos de la persona no se anotan como clic
      if (/\d{4,}|@/.test(d)) return
      const ahora = Date.now()
      if (ultimoClic.d === d && ahora - ultimoClic.en < 400) return
      ultimoClic = { d, en: ahora }
      rastro('clic', d)
    },
    { capture: true, passive: true },
  )
  const alOcultar = () => {
    if (document.visibilityState === 'hidden') {
      const tramo = (Date.now() - activoDesde) / 1000
      segundosActivos += tramo
      // cada tramo con la app a la vista (el panel suma los tramos de cada sesión)
      if (tramo >= 1) rastro('sesion', 'activo', tramo)
      enviar(true)
    } else {
      activoDesde = Date.now()
      // si volvió después de media hora, es otra sesión
      if (Date.now() - inicioSesion > 30 * 60e3) {
        inicioSesion = Date.now()
        segundosActivos = 0
        rastro('sesion', 'inicio')
      }
    }
  }
  document.addEventListener('visibilitychange', alOcultar)
  window.addEventListener('pagehide', () => {
    if (document.visibilityState !== 'hidden') alOcultar()
    enviar(true)
  })
}
