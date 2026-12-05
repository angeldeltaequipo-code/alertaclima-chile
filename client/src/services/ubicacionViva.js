// «Enviar mi ubicación en vivo»: un enlace que cualquiera abre en el navegador, sin app ni cuenta, y ve
// dónde estoy en el mapa, actualizado mientras lo tenga encendido. Sirve para que te vayan a buscar.
// Viaja cifrado igual que la familia: la clave va después del «#» y nunca llega al servidor.
import { API_URL } from './reportes'

const K = 'ac:ubicacion-viva'
const URL_SEGUIR = 'https://zumichile.com/ubicacion/'
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))
const azar = (n) => b64(crypto.getRandomValues(new Uint8Array(n)))

export function envioActual() {
  try {
    const e = JSON.parse(localStorage.getItem(K) ?? 'null')
    if (e && e.hasta > Date.now()) return e
    if (e) localStorage.removeItem(K)
  } catch {
    /* sin almacenamiento */
  }
  return null
}
const guardar = (e) => {
  try {
    if (e) localStorage.setItem(K, JSON.stringify(e))
    else localStorage.removeItem(K)
  } catch {
    /* sin almacenamiento */
  }
}

export const enlaceDe = (e) => `${URL_SEGUIR}#${e.grupo}.${e.clave}${e.nombre ? `&de=${encodeURIComponent(e.nombre)}` : ''}`

let reloj = null
let ultimoEnvio = 0

async function enviar(e, pos) {
  let bateria = null
  try {
    const bat = await navigator.getBattery?.()
    if (bat) bateria = Math.round(bat.level * 100)
  } catch {
    /* sin batería */
  }
  const datos = {
    nombre: e.nombre,
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    precision: Math.round(pos.coords.accuracy ?? 0),
    vel: pos.coords.speed != null && pos.coords.speed > 1 ? Math.round(pos.coords.speed * 3.6) : null,
    bateria,
    hasta: e.hasta,
    t: Date.now(),
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const k = await crypto.subtle.importKey('raw', deB64(e.clave), 'AES-GCM', false, ['encrypt'])
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(datos)))
  const r = await fetch(`${API_URL}/api/familia/${e.grupo}/${e.yo}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ iv: b64(iv), datos: b64(new Uint8Array(cifrado)) }) })
  return r.ok
}

/** Empieza a enviar (o retoma el envío guardado). Devuelve el envío con su enlace. */
export function empezarEnvio({ horas = 2, nombre = '' } = {}) {
  let e = envioActual()
  if (!e) {
    e = { grupo: azar(18), clave: azar(32), yo: azar(12), nombre: String(nombre).slice(0, 30), hasta: Date.now() + horas * 3600e3, desde: Date.now() }
    guardar(e)
  }
  seguirEnviando(e)
  return { ...e, enlace: enlaceDe(e) }
}

function seguirEnviando(e) {
  if (reloj || !('geolocation' in navigator)) return
  const alLlegar = (pos) => {
    if (Date.now() > e.hasta) return detenerEnvio()
    if (Date.now() - ultimoEnvio < 8000) return // como mucho un envío cada 8 s
    ultimoEnvio = Date.now()
    enviar(e, pos).catch((err) => console.warn('ubicación en vivo: no pude enviar', err?.message))
  }
  // la primera posición sale al tiro; después, cada vez que el teléfono la actualiza
  navigator.geolocation.getCurrentPosition((p) => alLlegar(p), (err) => console.warn('ubicación en vivo: sin posición', err?.message), { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 })
  const vigia = navigator.geolocation.watchPosition(alLlegar, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 })
  // si el teléfono deja de dar posiciones nuevas (quieto), repetimos la última cada 45 s para que no parezca caído
  let ultima = null
  const v2 = navigator.geolocation.watchPosition((p) => (ultima = p), () => {}, { enableHighAccuracy: false, maximumAge: 60000 })
  const latido = setInterval(() => ultima && enviar(e, ultima).catch(() => {}), 45000)
  reloj = { vigia, v2, latido }
}

export function detenerEnvio() {
  const e = envioActual()
  if (reloj) {
    navigator.geolocation.clearWatch(reloj.vigia)
    navigator.geolocation.clearWatch(reloj.v2)
    clearInterval(reloj.latido)
    reloj = null
  }
  guardar(null)
  if (e && API_URL) fetch(`${API_URL}/api/familia/${e.grupo}/${e.yo}`, { method: 'DELETE' }).catch(() => {})
}

/** Al abrir la app: si había un envío en curso, lo retoma. */
export function retomarEnvio() {
  const e = envioActual()
  if (e) seguirEnviando(e)
  return e
}

// ---------- Lado de quien recibe el enlace ----------
const K_SIGO = 'ac:sigo-ubicacion'
/** ¿La app se abrió con #sigue=grupo.clave&de=Nombre? Queda guardado hasta dejar de seguir (sobrevive al portón). */
export function seguimientoEnDireccion() {
  const m = location.hash.match(/sigue=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{32,64})(?:&de=([^&]{1,60}))?/)
  if (m) {
    history.replaceState(null, '', location.pathname + location.search)
    let de = null
    try {
      de = m[3] ? decodeURIComponent(m[3]).slice(0, 30) : null
    } catch {
      de = null
    }
    const s = { grupo: m[1], clave: m[2], de, t: Date.now() }
    try {
      localStorage.setItem(K_SIGO, JSON.stringify(s))
    } catch {
      /* sin almacenamiento */
    }
    return s
  }
  try {
    const s = JSON.parse(localStorage.getItem(K_SIGO) ?? 'null')
    if (s && Date.now() - s.t < 12 * 3600e3) return s
    if (s) localStorage.removeItem(K_SIGO)
  } catch {
    /* sin almacenamiento */
  }
  return null
}
export function dejarDeSeguir() {
  try {
    localStorage.removeItem(K_SIGO)
  } catch {
    /* sin almacenamiento */
  }
}
/** Última posición de la persona seguida (descifrada) o null si aún no hay / ya terminó. */
export async function leerSeguido(s) {
  if (!API_URL) return null
  const r = await fetch(`${API_URL}/api/familia/${s.grupo}`, { cache: 'no-store' })
  if (!r.ok) return null
  const { miembros = [] } = await r.json()
  const k = await crypto.subtle.importKey('raw', deB64(s.clave), 'AES-GCM', false, ['decrypt'])
  for (const m of miembros) {
    try {
      const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(m.iv) }, k, deB64(m.datos))
      const d = JSON.parse(new TextDecoder().decode(plano))
      if (d.hasta && Date.now() > d.hasta) return { ...d, terminado: true }
      return d
    } catch {
      /* no es de este enlace */
    }
  }
  return null
}
