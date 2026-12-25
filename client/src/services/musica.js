// Música de fondo de ZUMI: cinco temas cortos grabados con instrumentos de verdad (guitarra, piano,
// marimba, arpa, zampoña, cajita de música), de composición propia. Cambia con el clima de tu comuna:
//   despejado → guitarra y marimba, con ánimo       nublado → piano eléctrico y vibráfono, sin apuro
//   lluvia    → piano sobre cuerdas, con lluvia     viento  → zampoña y arpa, con viento
//   noche     → cajita de música, con grillos       alerta  → silencio (nada debe distraer)
// Baja sola cuando ZUMI habla. Viene apagada: se enciende con el botón de nota musical o en Ajustes.
import { alCambiarNarrador } from './narrador'

const CLAVE = 'ac:musica'
const VOLUMEN = 0.5
const leerActiva = () => {
  try {
    // Apagada mientras la persona no la encienda: en una app de alertas el silencio es lo esperado,
    // y la música no debe competir con la voz de ZUMI ni con sus videos.
    return localStorage.getItem(CLAVE) === 'true'
  } catch {
    return false
  }
}

let ctx = null
let maestro = null // volumen general (encendido/apagado y fundidos)
let duck = null // baja cuando ZUMI habla
let activa = leerActiva()
let ambiente = 'despejado'
let capas = [] // ruidos del ambiente (lluvia, viento, grillos)
const oyentes = new Set()
const avisar = () => oyentes.forEach((f) => f(activa))

export const musicaActiva = () => activa
export function alCambiarMusica(fn) {
  oyentes.add(fn)
  fn(activa)
  return () => oyentes.delete(fn)
}

function crear() {
  if (ctx) return true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return false
  ctx = new AC({ latencyHint: 'playback' })
  maestro = ctx.createGain()
  maestro.gain.value = 0
  duck = ctx.createGain()
  duck.gain.value = 1
  duck.connect(maestro).connect(ctx.destination)

  // ZUMI habla → la música baja; termina → vuelve despacio
  alCambiarNarrador((e) => {
    if (!ctx) return
    const t = ctx.currentTime
    duck.gain.cancelScheduledValues(t)
    duck.gain.setTargetAtTime(e?.hablando ? 0.22 : 1, t, e?.hablando ? 0.15 : 1.2)
  })
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend().catch(() => {})
    else if (activa) ctx.resume().catch(() => {})
  })
  return true
}

// ---------- ambiente (lluvia, viento, grillos) ----------
function ruido(segundos = 2, marron = false) {
  const n = ctx.sampleRate * segundos
  const b = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = b.getChannelData(0)
  let ultimo = 0
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    if (marron) {
      ultimo = (ultimo + 0.02 * w) / 1.02
      d[i] = ultimo * 3.5
    } else d[i] = w
  }
  const s = ctx.createBufferSource()
  s.buffer = b
  s.loop = true
  return s
}

function lluvia() {
  const s = ruido(3)
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 900
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 6500
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setTargetAtTime(0.05, ctx.currentTime, 2)
  s.connect(hp).connect(lp).connect(g).connect(duck)
  s.start()
  // gotas sueltas
  const gotas = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    const gg = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(1800 + Math.random() * 1600, t)
    o.frequency.exponentialRampToValueAtTime(500, t + 0.06)
    gg.gain.setValueAtTime(0.012, t)
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
    o.connect(gg).connect(duck)
    o.start(t)
    o.stop(t + 0.1)
  }, 180 + Math.random() * 200)
  return { parar: (t) => (g.gain.setTargetAtTime(0, t, 0.8), setTimeout(() => (s.stop(), clearInterval(gotas)), 3500)) }
}

function viento() {
  const s = ruido(4, true)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 500
  bp.Q.value = 0.8
  const lfo = ctx.createOscillator()
  const prof = ctx.createGain()
  lfo.frequency.value = 0.07
  prof.gain.value = 300
  lfo.connect(prof).connect(bp.frequency)
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setTargetAtTime(0.06, ctx.currentTime, 2)
  s.connect(bp).connect(g).connect(duck)
  s.start()
  lfo.start()
  return { parar: (t) => (g.gain.setTargetAtTime(0, t, 0.8), setTimeout(() => (s.stop(), lfo.stop()), 3500)) }
}

function grillos() {
  const id = setInterval(() => {
    if (!ctx || ctx.state !== 'running' || Math.random() < 0.35) return
    const t = ctx.currentTime
    const f = 4200 + Math.random() * 600
    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = f
      const t0 = t + k * 0.07
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(0.006, t0 + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05)
      o.connect(g).connect(duck)
      o.start(t0)
      o.stop(t0 + 0.06)
    }
  }, 700)
  return { parar: () => clearInterval(id) }
}

// ---------- los temas: música grabada con instrumentos de verdad, uno por clima ----------
// Los compone y graba client/scripts/componer-musica.py (composición propia, sin derechos de terceros).
// Cada tema está hecho para repetirse sin que se note; al cambiar el clima, uno se va y entra el otro.
const TEMAS = ['despejado', 'nublado', 'lluvia', 'viento', 'noche']
// «Calma»: en vez del tema del clima suena uno muy lento, con un pulso suave para relajarse (mejor con
// audífonos). Nunca mientras se maneja: al volante no se pone música para adormecerse.
const CLAVE_CALMA = 'ac:musica-calma'
let calma = (() => {
  try {
    return localStorage.getItem(CLAVE_CALMA) === 'true'
  } catch {
    return false
  }
})()
let conduciendo = false
let escena = null // el juego pide su propia música («juego», «tension»): suena aunque la de fondo esté apagada
const temaActual = () => escena ?? (calma && !conduciendo ? 'calma' : TEMAS.includes(ambiente) ? ambiente : 'despejado')
const debeSonar = () => Boolean(escena) || (activa && ambiente !== 'alerta')
const grabados = new Map() // ambiente → Promise<AudioBuffer | null>
let sonando = null // { ambiente, fuente, g }

function cargarTema(a) {
  if (!grabados.has(a)) {
    grabados.set(
      a,
      fetch(`${import.meta.env.BASE_URL}zumi/musica/${a}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('sin tema'))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => (grabados.delete(a), null)), // sin red: silencio ahora y se reintenta después
    )
  }
  return grabados.get(a)
}

// El mp3 trae unos milisegundos de silencio al principio y al final: se repite solo la parte que suena.
function tramo(buf) {
  const d = buf.getChannelData(0)
  let ini = 0
  let fin = d.length - 1
  while (ini < fin && Math.abs(d[ini]) < 0.0015) ini += 1
  while (fin > ini && Math.abs(d[fin]) < 0.0015) fin -= 1
  return [ini / buf.sampleRate, (fin + 1) / buf.sampleRate]
}

function callar(seg = 2.5) {
  if (!sonando || !ctx) return
  const { fuente, g } = sonando
  sonando = null
  const t = ctx.currentTime
  g.gain.cancelScheduledValues(t)
  g.gain.setValueAtTime(g.gain.value, t)
  g.gain.linearRampToValueAtTime(0, t + seg)
  setTimeout(() => {
    try {
      fuente.stop()
    } catch {
      /* ya había parado */
    }
  }, seg * 1000 + 200)
}

async function componer() {
  if (!ctx || !debeSonar()) return callar(1)
  const a = temaActual()
  if (sonando?.ambiente === a) return
  const buf = await cargarTema(a)
  // mientras cargaba pudo cambiar el clima, apagarse la música o entrar una alerta
  if (!buf || !debeSonar() || temaActual() !== a || sonando?.ambiente === a) return
  callar(3)
  const fuente = ctx.createBufferSource()
  fuente.buffer = buf
  fuente.loop = true
  ;[fuente.loopStart, fuente.loopEnd] = tramo(buf)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, ctx.currentTime)
  g.gain.linearRampToValueAtTime(1, ctx.currentTime + (escena ? 1.2 : 3))
  fuente.connect(g).connect(duck)
  fuente.start(0, fuente.loopStart)
  sonando = { ambiente: a, fuente, g }
}

function ponerCapas() {
  const t = ctx.currentTime
  capas.forEach((c) => c.parar(t))
  capas = []
  if (!activa || escena || temaActual() === 'calma') return // la lluvia y los grillos acompañan solo al tema del clima
  if (ambiente === 'lluvia') capas.push(lluvia())
  if (ambiente === 'viento') capas.push(viento())
  if (ambiente === 'noche') capas.push(grillos())
}

function fundir(a, seg = 2.5) {
  if (!ctx) return
  const t = ctx.currentTime
  maestro.gain.cancelScheduledValues(t)
  maestro.gain.setValueAtTime(maestro.gain.value, t)
  maestro.gain.linearRampToValueAtTime(a, t + seg)
}

/** Llamar en un toque de la persona: crea el audio y empieza a sonar (si está activa). */
export function despertarMusica() {
  if (!activa || ambiente === 'alerta') return
  if (!crear()) return
  ctx.resume().catch(() => {})
  if (maestro.gain.value < 0.01) {
    ponerCapas()
    componer()
    fundir(VOLUMEN, 4)
  }
}

/** El ambiente sigue al clima: despejado, nublado, lluvia, viento, noche o alerta (silencio). */
export function fijarAmbiente(a) {
  if (!a || a === ambiente) return
  ambiente = a
  if (!ctx || !activa) return
  if (a === 'alerta') {
    fundir(0, 1)
    capas.forEach((c) => c.parar(ctx.currentTime))
    capas = []
    callar(1)
    return
  }
  ponerCapas()
  componer()
  fundir(VOLUMEN, 3)
}

export function activarMusica(v) {
  activa = Boolean(v)
  try {
    localStorage.setItem(CLAVE, String(activa))
  } catch {
    /* sin almacenamiento */
  }
  avisar()
  if (activa) despertarMusica()
  else if (ctx) {
    fundir(0, 0.8)
    callar(0.8)
    setTimeout(() => {
      if (activa) return
      capas.forEach((c) => c.parar(ctx.currentTime))
      capas = []
    }, 900)
  }
}

// El primer toque en cualquier parte de la app enciende la música (si la persona no la apagó).
if (typeof window !== 'undefined') {
  const primero = () => {
    despertarMusica()
    if (ctx) ['pointerdown', 'keydown'].forEach((ev) => window.removeEventListener(ev, primero, true))
  }
  ;['pointerdown', 'keydown'].forEach((ev) => window.addEventListener(ev, primero, true))
}

// ---------- calma ----------
export const calmaActiva = () => calma
/** Enciende o apaga el modo calma (y la música, si estaba apagada: pedir calma es pedir que suene). */
export function activarCalma(v) {
  calma = Boolean(v)
  try {
    localStorage.setItem(CLAVE_CALMA, String(calma))
  } catch {
    /* sin almacenamiento */
  }
  if (calma && !activa) return activarMusica(true)
  avisar()
  if (ctx && activa) {
    ponerCapas()
    componer()
  }
}
/** La navegación avisa cuando se está manejando: ahí la calma se cambia por el tema normal del clima. */
export function fijarConduciendo(v) {
  if (conduciendo === Boolean(v)) return
  conduciendo = Boolean(v)
  if (ctx && activa && calma) {
    ponerCapas()
    componer()
  }
}

// ---------- la música del juego ----------
/** «juego», «tension» o null (vuelve a lo de siempre). Llamar desde un toque: los navegadores lo exigen. */
export function musicaDeEscena(nombre) {
  if (escena === nombre) return
  escena = nombre
  if (nombre) {
    if (!crear()) return
    ctx.resume().catch(() => {})
    ponerCapas()
    componer()
    fundir(VOLUMEN, 1)
  } else if (ctx) {
    ponerCapas()
    componer()
    if (!activa || ambiente === 'alerta') fundir(0, 1.5)
  }
}
/** Un tema corto que suena una vez encima de lo demás (la fanfarria al cumplir una misión). */
export async function tocarUnaVez(nombre, volumen = 0.6) {
  if (!crear()) return
  const buf = await cargarTema(nombre)
  if (!buf) return
  const f = ctx.createBufferSource()
  f.buffer = buf
  const g = ctx.createGain()
  g.gain.value = volumen
  f.connect(g).connect(ctx.destination)
  f.start()
}
