// Fallas técnicas de la app, anónimas: qué se rompió y en qué parte del código, para arreglarlo.
// Nunca se manda quién eres, dónde estás ni lo que escribiste. Cada falla distinta se manda una vez por sesión.
import { API_URL } from './reportes'
import { esNativa, plataforma } from './nativo'

const enviadas = new Set()
const MAX_POR_SESION = 8
// ruido conocido que no es una falla de ZUMI
const IGNORAR = /ResizeObserver loop|Script error\.?$|AbortError|The play\(\) request was interrupted|NotAllowedError|Load failed|Failed to fetch|NetworkError|cancelado/i

export function reportarError(error, origen = 'app') {
  try {
    if (!API_URL) return
    const mensaje = String(error?.message ?? error ?? '').slice(0, 300)
    if (!mensaje || IGNORAR.test(mensaje) || enviadas.size >= MAX_POR_SESION) return
    // el primer lugar del código donde ocurrió (archivo:línea:columna), sin la dirección completa
    const linea = String(error?.stack ?? '').split('\n').find((l) => /\.(js|jsx|mjs)/.test(l)) ?? ''
    const lugar = `${origen} ${(linea.match(/([\w.-]+\.m?jsx?(?::\d+){1,2})/) ?? [])[1] ?? ''}`.trim()
    const firma = `${mensaje}|${lugar}`
    if (enviadas.has(firma)) return
    enviadas.add(firma)
    const pwa = window.matchMedia?.('(display-mode: standalone)').matches
    fetch(`${API_URL}/api/metricas/error`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mensaje, lugar, plataforma: esNativa() ? plataforma() : pwa ? 'pwa' : 'web', version: typeof __VERSION__ === 'undefined' ? null : __VERSION__ }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* reportar nunca debe romper nada */
  }
}

export function vigilarErrores() {
  window.addEventListener('error', (e) => reportarError(e.error ?? e.message, 'error'))
  window.addEventListener('unhandledrejection', (e) => reportarError(e.reason, 'promesa'))
}
const TECNICO = /cannot read|undefined|null|is not a function|failed to fetch|networkerror|load failed|unexpected token|json|aborted|timeout|typeerror|syntaxerror|referenceerror|\b(4|5)\d\d\b|<!doctype|^\s*$/i
const CONEXION = /failed to fetch|networkerror|load failed|aborted|timeout|offline/i

/**
 * Devuelve un mensaje legible. Si el error ya viene en palabras (los del servidor llegan en español,
 * p. ej. «Primero activa los avisos»), se respeta; si es técnico, se traduce a algo útil.
 */
export function mensajeAmable(e, contexto = 'Algo falló') {
  const m = typeof e === 'string' ? e : e?.message ?? ''
  if (!navigator.onLine || CONEXION.test(m)) return `${contexto}: parece que no hay internet. Revisa tu conexión e intenta de nuevo.`
  if (/429|demasiad|límite|limite/i.test(m)) return `${contexto}: demasiados intentos seguidos. Espera un momento e intenta de nuevo.`
  if (/401|403|sesi[oó]n|token/i.test(m)) return `${contexto}: tu sesión venció. Entra de nuevo con tu cuenta.`
  if (TECNICO.test(m) || !/[a-záéíóúñ]{3,}\s[a-záéíóúñ]{2,}/i.test(m)) return `${contexto}. Intenta de nuevo en un momento; si sigue igual, cierra y abre la app.`
  return m
}
