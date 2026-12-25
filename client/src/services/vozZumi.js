// Voz propia de ZUMI: la genera nuestro servidor con un motor de voz libre (ver server/services/voz).
// Aquí: saber si está disponible, pedir cada frase (con la siguiente ya encargada mientras habla),
// desbloquear el audio en iPhone y medir la energía del audio para mover la boca.
import { API_URL } from './reportes'

// Versión de la voz única de ZUMI: al cambiarla, el navegador no reutiliza audios de la voz anterior.
const VOZ = 'autonoe-canchero' // versión de la voz: al cambiarla, el teléfono no reutiliza audios guardados de otra
import { guardar } from './almacen'

// ZUMI tiene una sola voz: ya no se puede cambiar por la del teléfono.
export const usarVozPropia = () => true
export const guardarUsarVozPropia = (v) => guardar('zumi:voz-propia', Boolean(v))

let disponible = null
// ¿La voz con IA se quedó sin cupo por hoy? Entonces no se precargan frases (no se gasta nada).
let descansa = false

export const vozDescansa = () => descansa

export async function vozPropiaDisponible() {
  if (!API_URL || !usarVozPropia()) return false
  if (disponible !== null) return disponible
  try {
    const r = await fetch(`${API_URL}/api/voz/estado`, { signal: AbortSignal.timeout(12000) })
    const d = r.ok ? await r.json() : {}
    descansa = d.descansa === true
    // Sin cupo hoy («descansa»): se le siguen pidiendo frases, porque las ya guardadas suenan igual y no
    // gastan cupo; las nuevas responden al tiro con error y ZUMI las muestra escritas en su globo.
    disponible = d.activa === true
    if (descansa) setTimeout(() => (disponible = null), 10 * 60_000) // se vuelve a consultar en 10 minutos
  } catch {
    disponible = false
    setTimeout(() => (disponible = null), 60_000) // se reintenta en un minuto
  }
  return disponible
}

// Un solo elemento de audio para toda la app (en iPhone se desbloquea con el primer toque).
let audio = null
export function elementoAudio() {
  if (!audio && typeof Audio !== 'undefined') {
    audio = new Audio()
    audio.preload = 'auto'
    audio.setAttribute('playsinline', '')
    window.__zumiAudio = audio // para pruebas automáticas (grabar la voz junto a la imagen)
  }
  return audio
}
// Silencio cortito, pero con sonido real (un WAV vacío Safari lo rechaza y el audio nunca se desbloqueaba).
function silencio() {
  const n = 800 // 0,1 s a 8 kHz
  const b = new Uint8Array(44 + n)
  const dv = new DataView(b.buffer)
  const txt = (o, t) => [...t].forEach((c, i) => (b[o + i] = c.charCodeAt(0)))
  txt(0, 'RIFF'); dv.setUint32(4, 36 + n, true); txt(8, 'WAVEfmt '); dv.setUint32(16, 16, true)
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true)
  dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); txt(36, 'data'); dv.setUint32(40, n, true)
  b.fill(128, 44) // 8 bits: 128 = silencio
  let bin = ''
  b.forEach((x) => (bin += String.fromCharCode(x)))
  return 'data:audio/wav;base64,' + btoa(bin)
}
let desbloqueado = false
let probando = false
let pendiente = null // frase que iPhone no dejó sonar: suena con el próximo toque
export const audioDesbloqueado = () => desbloqueado
export function guardarPendiente(fn) {
  pendiente = fn
}
export function desbloquearAudio() {
  if (desbloqueado || probando) return
  const a = elementoAudio()
  if (!a) return
  // Si ZUMI ya está sonando, el audio ya está habilitado: no se corta.
  if (!a.paused && a.src && !a.src.startsWith('data:')) {
    desbloqueado = true
    return
  }
  probando = true
  a.src = silencio()
  a.play().then(
    () => {
      desbloqueado = true
      probando = false
      const p = pendiente
      pendiente = null
      p?.()
    },
    () => (probando = false),
  )
}
if (typeof document !== 'undefined') {
  // En iPhone el sonido solo se habilita al LEVANTAR el dedo (touchend / click), no al apoyarlo.
  const una = () => desbloquearAudio()
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(ev, una, { capture: true, passive: true })
}

/**
 * Energía del audio cada 20 ms (0 a 1), leída directo del WAV de 16 bits que manda el servidor.
 * Sirve para cerrar la boca en las pausas y abrirla más en las sílabas fuertes.
 */
export function envolvente(buf) {
  const dv = new DataView(buf)
  if (dv.getUint32(0, false) !== 0x52494646) return null // «RIFF»
  const rate = dv.getUint32(24, true)
  let p = 12
  while (p + 8 <= dv.byteLength) {
    const id = dv.getUint32(p, false)
    const tam = dv.getUint32(p + 4, true)
    if (id === 0x64617461) {
      const n = Math.floor(Math.min(tam, dv.byteLength - p - 8) / 2)
      const paso = Math.round(rate * 0.02)
      const e = []
      let max = 1e-6
      for (let i = 0; i < n; i += paso) {
        let s = 0
        const fin = Math.min(n, i + paso)
        for (let j = i; j < fin; j++) {
          const v = dv.getInt16(p + 8 + j * 2, true) / 32768
          s += v * v
        }
        const rms = Math.sqrt(s / Math.max(1, fin - i))
        e.push(rms)
        if (rms > max) max = rms
      }
      return e.map((x) => Math.min(1, x / (max * 0.75)))
    }
    p += 8 + tam + (tam % 2)
  }
  return null
}

/** Pide la frase al servidor. Devuelve { url, env, ms } o lanza error (se usa entonces la voz del teléfono). */
export async function pedirFrase(texto, { signal } = {}) {
  // Frases cortas ya guardadas en memoria (las de «déjame pensar»): suenan al instante, sin esperar al servidor.
  const g = enMemoria.get(texto)
  if (g) return { url: URL.createObjectURL(new Blob([g.buf], { type: g.tipo })), env: g.env, ms: g.env ? g.env.length * 20 : null }
  // MP3: ~10 veces más liviano que WAV, así llega y empieza a sonar mucho antes. El movimiento de la boca viene en un encabezado.
  const r = await fetch(urlFrase(texto), { signal: signal ?? AbortSignal.timeout(15000) })
  if (!r.ok) {
    // 503: se acabó el cupo de voz a mitad del día. Se anota al tiro (para que ZUMI responda con la voz
    // del teléfono en vez de quedar mudo) y se vuelve a consultar en 10 minutos.
    if (r.status === 503 && !descansa) {
      descansa = true
      setTimeout(() => (disponible = null), 10 * 60_000)
    }
    throw new Error(`voz ${r.status}`)
  }
  const buf = await r.arrayBuffer()
  const tipo = r.headers.get('content-type') ?? ''
  const env = tipo.includes('mpeg') ? envolventeDeCabecera(r.headers.get('x-voz-env')) : envolvente(buf)
  return { url: URL.createObjectURL(new Blob([buf], { type: tipo.includes('mpeg') ? 'audio/mpeg' : 'audio/wav' })), env, ms: env ? env.length * 20 : null }
}

const urlFrase = (t) => `${API_URL}/api/voz?t=${encodeURIComponent(t)}&v=${VOZ}&f=mp3`

/** El servidor manda el volumen cada 20 ms como bytes (0-255) en base64; lo pasamos a 0-1 para la boca. */
export function envolventeDeCabecera(b64) {
  if (!b64) return null
  try {
    const bin = atob(b64)
    const env = []
    for (let i = 0; i < bin.length; i++) env.push(bin.charCodeAt(i) / 255)
    return env.length ? env : null
  } catch {
    return null
  }
}

/**
 * Prepara en silencio las primeras frases del reporte (quedan en la caché del navegador), para que
 * ZUMI empiece a hablar al instante cuando la persona lo abre. Solo unas pocas, de a una.
 */
let precargado = ''
export async function precargarFrases(textos, max = 3) {
  const clave = textos.slice(0, max).join('|')
  if (!textos.length || clave === precargado || !(await vozPropiaDisponible()) || descansa) return
  precargado = clave
  for (const t of textos.slice(0, max)) {
    try {
      await fetch(urlFrase(t), { signal: AbortSignal.timeout(20000) }).then((r) => r.arrayBuffer())
    } catch {
      return
    }
  }
}

// Frases que ZUMI tiene que decir al instante (mientras piensa): se piden una vez y quedan en memoria.
const enMemoria = new Map()
/** ¿Esta frase ya está lista para sonar al instante? */
export const frasEnMemoria = (t) => enMemoria.has(t)
/** Guarda un audio fijo (archivo de la app) como la voz de esa frase: suena al instante y sin servidor. */
export async function guardarAudioFijo(texto, url) {
  if (enMemoria.has(texto)) return true
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('audio')) return false
    enMemoria.set(texto, { buf: await r.arrayBuffer(), tipo: 'audio/mpeg', env: null })
    return true
  } catch {
    return false
  }
}
export async function guardarEnMemoria(textos) {
  if (!(await vozPropiaDisponible()) || descansa) return
  for (const t of textos) {
    if (enMemoria.has(t)) continue
    try {
      const r = await fetch(urlFrase(t), { signal: AbortSignal.timeout(20000) })
      if (!r.ok) return
      const buf = await r.arrayBuffer()
      const tipo = (r.headers.get('content-type') ?? '').includes('mpeg') ? 'audio/mpeg' : 'audio/wav'
      const env = tipo === 'audio/mpeg' ? envolventeDeCabecera(r.headers.get('x-voz-env')) : envolvente(buf)
      enMemoria.set(t, { buf, tipo, env })
    } catch {
      return
    }
  }
}
