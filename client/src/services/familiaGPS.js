// GPS familiar con cifrado de punta a punta.
//
// - Una familia = un grupo (identificador al azar) + una clave AES-256 que se crea en el teléfono.
// - El enlace de invitación lleva ambos DESPUÉS del «#» (esa parte nunca viaja a ningún servidor).
// - Cada integrante que acepta comparte su ubicación cifrada; el servidor solo guarda lo último
//   (cifrado) por 48 horas. Nadie más —ni ZUMI— puede saber dónde está tu familia.
// - Se comparte solo si la persona lo activa, se ve quién ve tu ubicación y se puede salir cuando sea.
// - En la web la ubicación se actualiza mientras la app está abierta (los navegadores no permiten
//   rastrear en segundo plano); al abrir la app se envía al tiro.
import { URL_APP } from './compartir'
import { API_URL } from './reportes'

const CLAVE = 'ac:familia-gps'
const CADA_MS = 60e3
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))
const azar = (n) => b64(crypto.getRandomValues(new Uint8Array(n)))

export function leerGrupo() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
  } catch {
    return null
  }
}
function guardarGrupo(g) {
  try {
    if (g) localStorage.setItem(CLAVE, JSON.stringify(g))
    else localStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new CustomEvent('ac:familia-gps'))
}

export function crearFamilia({ nombre, rol }) {
  const g = { grupo: azar(18), clave: azar(32), yo: { id: azar(12), nombre: nombre.trim().slice(0, 30), rol }, compartir: true, creada: Date.now() }
  guardarGrupo(g)
  return g
}

/** Enlace para invitar: quien lo abre entra a la familia (la clave va tras «#», no llega al servidor). */
export function enlaceInvitacion(g = leerGrupo()) {
  if (!g) return null
  const de = g.yo?.nombre ? `&de=${encodeURIComponent(g.yo.nombre)}` : ''
  // Siempre la dirección pública de la app (desde el teléfono nativo o la web): la persona invitada la abre
  // en su navegador. Antes se armaba con la base relativa «./» y salía «zumichile.com./#familia», rota en WhatsApp.
  // …/familia/ es una página mínima que trae la imagen de ZUMI para la vista previa de WhatsApp y pasa
  // de inmediato a la app con la misma clave (los enlaces antiguos a …/app/ siguen funcionando).
  return `${URL_APP.replace(/app\/$/, 'familia/')}#familia=${g.grupo}.${g.clave}${de}`
}

const PENDIENTE = 'ac:familia-invitacion'
/**
 * ¿La app se abrió desde una invitación? Devuelve { grupo, clave, de } y limpia la dirección.
 * La invitación queda guardada en el teléfono hasta que la persona se una: así sobrevive al portón
 * (crear la cuenta con Google), a una recarga o a cerrar la app a medio camino.
 */
export function invitacionEnDireccion() {
  const m = location.hash.match(/familia=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{40,64})(?:&de=([^&]{1,60}))?/)
  if (m) {
    history.replaceState(null, '', location.pathname + location.search)
    let de = null
    try {
      de = m[3] ? decodeURIComponent(m[3]).slice(0, 30) : null
    } catch {
      de = null
    }
    const inv = { grupo: m[1], clave: m[2], de, t: Date.now() }
    if (!leerGrupo()) {
      try {
        localStorage.setItem(PENDIENTE, JSON.stringify(inv))
      } catch {
        /* sin almacenamiento */
      }
    }
    return inv
  }
  try {
    const p = JSON.parse(localStorage.getItem(PENDIENTE) ?? 'null')
    if (p && Date.now() - (p.t ?? 0) < 14 * 86400e3 && !leerGrupo()) return p
    if (p) localStorage.removeItem(PENDIENTE)
  } catch {
    /* sin almacenamiento */
  }
  return null
}

export function olvidarInvitacion() {
  try {
    localStorage.removeItem(PENDIENTE)
  } catch {
    /* sin almacenamiento */
  }
}

export function unirseAFamilia({ grupo, clave }, { nombre, rol }) {
  const g = { grupo, clave, yo: { id: azar(12), nombre: nombre.trim().slice(0, 30), rol }, compartir: true, creada: Date.now() }
  guardarGrupo(g)
  olvidarInvitacion()
  return g
}

export async function salirDeFamilia() {
  const g = leerGrupo()
  if (g && API_URL) await fetch(`${API_URL}/api/familia/${g.grupo}/${g.yo.id}`, { method: 'DELETE' }).catch(() => {})
  guardarGrupo(null)
}

// ---- Lugares seguros y teléfono (se comparten cifrados) ----
export const lugaresFamilia = () => leerGrupo()?.lugares?.l ?? []
export function guardarLugares(l) {
  const g = leerGrupo()
  if (!g) return
  g.lugares = { v: Date.now(), l: l.slice(0, 8) }
  guardarGrupo(g)
  reenviar()
}
export function cambiarTelefono(tel) {
  const g = leerGrupo()
  if (!g) return
  g.yo.tel = String(tel ?? '').replace(/[^\d+]/g, '').slice(0, 16)
  guardarGrupo(g)
  reenviar()
}
/**
 * Comparte con la familia el viaje en curso (cifrado): destino, hora de llegada y, al final, que llegó.
 * v = { d: 'Linares', eta: ms } · { llego: true } · null para dejar de compartir.
 */
export function compartirViaje(v) {
  const g = leerGrupo()
  if (!g?.compartir) return false
  if (v === null) g.viaje = null
  else if (v.llego) g.viaje = { ...(g.viaje ?? {}), llego: Date.now(), t: Date.now() }
  else g.viaje = { d: String(v.d).slice(0, 40), eta: v.eta, inicio: g.viaje?.d === v.d ? g.viaje.inicio : Date.now(), t: Date.now() }
  guardarGrupo(g)
  reenviar()
  return true
}

/** Envía al tiro mi ubicación (después de un cambio que la familia debe ver). */
export function reenviar() {
  if (!('geolocation' in navigator)) return
  navigator.geolocation.getCurrentPosition((p) => enviarUbicacion(p).catch(() => {}), () => {}, { enableHighAccuracy: true, maximumAge: 60e3, timeout: 15e3 })
}

export function cambiarCompartir(v) {
  const g = leerGrupo()
  if (!g) return
  g.compartir = Boolean(v)
  guardarGrupo(g)
  if (!v && API_URL) fetch(`${API_URL}/api/familia/${g.grupo}/${g.yo.id}`, { method: 'DELETE' }).catch(() => {})
}

async function llave(g) {
  return crypto.subtle.importKey('raw', deB64(g.clave), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** Envía mi ubicación cifrada. */
export async function enviarUbicacion(pos, extra = {}) {
  const g = leerGrupo()
  if (!g?.compartir || !API_URL) return false
  let bateria = null
  let bat = null
  try {
    bat = await navigator.getBattery?.()
    if (bat) bateria = Math.round(bat.level * 100)
  } catch {
    /* sin batería */
  }
  // «Estoy bien» / «Necesito ayuda»: viaja cifrado junto a la ubicación y dura 24 horas
  const estado = g.estado && Date.now() - g.estado.t < 24 * 3600e3 ? g.estado : undefined
  const vel = pos.coords.speed != null && pos.coords.speed > 1.5 ? Math.round(pos.coords.speed * 3.6) : null
  const datos = {
    nombre: g.yo.nombre,
    rol: g.yo.rol,
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    precision: Math.round(pos.coords.accuracy ?? 0),
    bateria,
    cargando: bat?.charging ?? null,
    vel,
    tel: g.yo.tel || undefined,
    lugares: g.lugares?.l?.length ? g.lugares : undefined, // los lugares seguros viajan cifrados con cada uno
    viaje: g.viaje && Date.now() - g.viaje.t < 12 * 3600e3 ? g.viaje : undefined, // «va camino a Linares, llega 21:45»
    t: Date.now(),
    estado,
    cuidado: g.cuidado?.activo ? { hasta: g.cuidado.hasta } : undefined, // «cuidado diario»: avisa cada mañana
    amanecer: g.amanecer && esHoy(g.amanecer.t) ? g.amanecer : undefined,
    ...extra,
  }
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await llave(g), new TextEncoder().encode(JSON.stringify(datos)))
  const r = await fetch(`${API_URL}/api/familia/${g.grupo}/${g.yo.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ iv: b64(iv), datos: b64(cifrado) }),
  })
  return r.ok
}

/**
 * Avisa a toda la familia cómo estás («bien» o «ayuda»), cifrado como la ubicación.
 * Si el GPS no responde a tiempo, usa tu última ubicación conocida.
 */
export async function marcarEstado(v) {
  const g = leerGrupo()
  if (!g) return false
  g.estado = { v, t: Date.now() }
  if (v === 'ayuda') g.compartir = true // pedir ayuda sin ubicación no sirve
  guardarGrupo(g)
  const pos = await new Promise((ok) =>
    'geolocation' in navigator ? navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: true, timeout: 12e3, maximumAge: 60e3 }) : ok(null),
  )
  const yo = ultima.find((m) => m.yo)
  const p = pos ?? (yo ? { coords: { latitude: yo.lat, longitude: yo.lng, accuracy: yo.precision } } : null)
  if (!p) return false
  return enviarUbicacion(p).catch(() => false)
}
// ---------- Cuidado diario («¿cómo amaneciste?») ----------
// Pensado para los abuelos: cada mañana ZUMI pregunta cómo amaneció; un toque avisa a la familia.
// Si a la hora límite no ha avisado, la familia lo ve y recibe un aviso en su teléfono.
const esHoy = (t) => t && new Date(t).toDateString() === new Date().toDateString()
export const cuidadoDiario = () => leerGrupo()?.cuidado ?? null
export function activarCuidado(hasta = '11:00') {
  const g = leerGrupo()
  if (!g) return false
  g.cuidado = { activo: true, hasta: /^\d{2}:\d{2}$/.test(hasta) ? hasta : '11:00' }
  g.compartir = true // el aviso viaja con la ubicación cifrada
  guardarGrupo(g)
  return true
}
export function desactivarCuidado() {
  const g = leerGrupo()
  if (!g) return
  delete g.cuidado
  guardarGrupo(g)
}
export const amaneciHoy = () => esHoy(leerGrupo()?.amanecer?.t)
/** Hay que preguntar «¿cómo amaneciste?»: cuidado activo, es de mañana (6 a 14) y aún no avisó hoy. */
export function tocaPreguntarAmanecer(h = new Date().getHours()) {
  const g = leerGrupo()
  return Boolean(g?.cuidado?.activo) && h >= 6 && h < 14 && !esHoy(g.amanecer?.t)
}
/** Avisa a la familia que amanecí bien (cifrado, con mi ubicación si la hay). */
export async function avisarAmaneci() {
  const g = leerGrupo()
  if (!g) return false
  g.amanecer = { t: Date.now() }
  g.estado = { v: 'bien', t: Date.now() }
  guardarGrupo(g)
  const pos = await new Promise((ok) =>
    'geolocation' in navigator ? navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: false, timeout: 10e3, maximumAge: 10 * 60e3 }) : ok(null),
  )
  const yo = ultima.find((m) => m.yo)
  const p = pos ?? (yo ? { coords: { latitude: yo.lat, longitude: yo.lng, accuracy: yo.precision } } : { coords: { latitude: 0, longitude: 0, accuracy: 0 } })
  return enviarUbicacion(p).catch(() => false)
}
/** Cómo va el cuidado de un familiar hoy: 'aviso' (ya avisó), 'espera' (aún no, antes de la hora), 'sin-aviso' (pasó la hora), null (no lo tiene activo). */
export function cuidadoDe(m, ahora = new Date()) {
  if (!m?.cuidado) return null
  if (m.amanecer && esHoy(m.amanecer.t)) return { estado: 'aviso', t: m.amanecer.t, hasta: m.cuidado.hasta }
  const [hh, mm] = String(m.cuidado.hasta ?? '11:00').split(':').map(Number)
  const limite = new Date(ahora)
  limite.setHours(hh, mm, 0, 0)
  return { estado: ahora >= limite ? 'sin-aviso' : 'espera', hasta: m.cuidado.hasta }
}

export const miEstado = () => {
  const e = leerGrupo()?.estado
  return e && Date.now() - e.t < 24 * 3600e3 ? e : null
}

/** Lee y descifra la ubicación de cada integrante. */
export async function leerFamilia() {
  const g = leerGrupo()
  if (!g || !API_URL) return []
  const r = await fetch(`${API_URL}/api/familia/${g.grupo}`, { cache: 'no-store' })
  if (!r.ok) throw new Error('No se pudo leer la familia')
  const { miembros } = await r.json()
  const k = await llave(g)
  const out = []
  for (const m of miembros) {
    try {
      const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(m.iv) }, k, deB64(m.datos))
      out.push({ id: m.id, yo: m.id === g.yo.id, ...JSON.parse(new TextDecoder().decode(plano)) })
    } catch {
      /* mensaje de otra clave o dañado: se ignora */
    }
  }
  ultima = out.sort((a, b) => Number(b.yo) - Number(a.yo) || b.t - a.t)
  // Lugares seguros: gana la versión más nueva que tenga cualquiera de la familia
  const nueva = out.map((m) => m.lugares).filter((l) => l?.v).sort((a, b) => b.v - a.v)[0]
  const yoG = leerGrupo()
  if (yoG && nueva && nueva.v > (yoG.lugares?.v ?? 0)) {
    yoG.lugares = nueva
    guardarGrupo(yoG)
  }
  return ultima
}
let ultima = []
export const ultimaFamilia = () => ultima

// ---- envío automático mientras la app está abierta ----
let vigilando = null
export function vigilarUbicacion() {
  if (vigilando || !('geolocation' in navigator)) return
  const enviar = () => {
    const g = leerGrupo()
    if (!g?.compartir || document.hidden) return
    navigator.geolocation.getCurrentPosition((p) => enviarUbicacion(p).catch(() => {}), () => {}, { enableHighAccuracy: true, maximumAge: 60e3, timeout: 20e3 })
  }
  enviar()
  vigilando = setInterval(enviar, CADA_MS)
  document.addEventListener('visibilitychange', () => !document.hidden && enviar())
}

const R = 6371
export function distanciaKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180
  const d1 = rad(b.lat - a.lat)
  const d2 = rad(b.lng - a.lng)
  const h = Math.sin(d1 / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(d2 / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function haceCuanto(t, ahora = Date.now()) {
  const m = Math.round((ahora - t) / 60e3)
  if (m < 1) return 'ahora mismo'
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60)
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`
}
