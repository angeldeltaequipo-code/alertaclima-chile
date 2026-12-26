// Sonidos de ZUMI sin palabras: tararea, se ríe, olfatea, bosteza, se sorprende. No gastan la voz del
// servidor y suenan bajito, como un personaje animado.
// No suenan si la voz de ZUMI está silenciada.
import { vozSilenciada } from './narrador'

let ctx = null
function contexto() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}

function tono(ac, { f0, f1 = f0, t0, dur, tipo = 'sine', vol = 0.08, vibrato = 0 }) {
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = tipo
  o.frequency.setValueAtTime(f0, t0)
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur)
  if (vibrato) {
    const l = ac.createOscillator()
    const lg = ac.createGain()
    l.frequency.value = 6
    lg.gain.value = vibrato
    l.connect(lg).connect(o.frequency)
    l.start(t0)
    l.stop(t0 + dur)
  }
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.04, dur / 3))
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(ac.destination)
  o.start(t0)
  o.stop(t0 + dur + 0.02)
}

function soplo(ac, { t0, dur, desde = 1800, hasta = 900, vol = 0.05 }) {
  const n = Math.floor(ac.sampleRate * dur)
  const b = ac.createBuffer(1, n, ac.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const s = ac.createBufferSource()
  s.buffer = b
  const f = ac.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 2
  f.frequency.setValueAtTime(desde, t0)
  f.frequency.exponentialRampToValueAtTime(hasta, t0 + dur)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.3)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  s.connect(f).connect(g).connect(ac.destination)
  s.start(t0)
}

const SONIDOS = {
  // «Mm-mm-mmm ♪»: una melodía cortita con la boca cerrada
  tararea(ac, t) {
    ;[392, 440, 494, 440, 523].forEach((f, i) => tono(ac, { f0: f, t0: t + i * 0.22, dur: 0.24, tipo: 'triangle', vol: 0.06, vibrato: 4 }))
  },
  // «¡Jiji!»: risita aguda
  risa(ac, t) {
    ;[0, 0.11, 0.22].forEach((d, i) => tono(ac, { f0: 900 + i * 60, f1: 700 + i * 60, t0: t + d, dur: 0.09, tipo: 'triangle', vol: 0.07 }))
  },
  // «Snif, snif»: olfatea el aire (¿huele a lluvia?)
  olfatea(ac, t) {
    ;[0, 0.18, 0.5, 0.68].forEach((d) => soplo(ac, { t0: t + d, dur: 0.12, desde: 2600, hasta: 1800, vol: 0.06 }))
  },
  // «Aaaah…»: bostezo que baja
  bostezo(ac, t) {
    tono(ac, { f0: 520, f1: 210, t0: t, dur: 1.3, tipo: 'sine', vol: 0.07, vibrato: 3 })
    soplo(ac, { t0: t + 0.1, dur: 1.2, desde: 1200, hasta: 500, vol: 0.025 })
  },
  // «¿Oh?»: sorpresa que sube
  oh(ac, t) {
    tono(ac, { f0: 330, f1: 620, t0: t, dur: 0.28, tipo: 'triangle', vol: 0.07 })
  },
  // «¡Uf!»: resoplido de calor
  uf(ac, t) {
    soplo(ac, { t0: t, dur: 0.45, desde: 1400, hasta: 600, vol: 0.07 })
    tono(ac, { f0: 300, f1: 200, t0: t, dur: 0.35, tipo: 'sine', vol: 0.04 })
  },
  // «Brrr»: tiritón de frío
  brrr(ac, t) {
    tono(ac, { f0: 180, f1: 170, t0: t, dur: 0.7, tipo: 'sawtooth', vol: 0.025, vibrato: 30 })
  },
}
export const NOMBRES_SONIDOS = Object.keys(SONIDOS)

// Los cuatro sonidos «cantados» están grabados con instrumentos (scripts/componer-sonidos.py): ocarina y
// voces, en vez de pitidos. Se bajan una vez, la primera vez que hay audio; mientras tanto (o sin
// conexión) suena la versión sintetizada de arriba. Los de aire (olfatea, uf, brrr) siguen sintetizados.
const GRABADOS = ['tararea', 'risa', 'oh', 'bostezo']
const grabado = {}
let pedidos = false
function precargar(ac) {
  if (pedidos) return
  pedidos = true
  for (const n of GRABADOS)
    fetch(`${import.meta.env.BASE_URL}zumi/sonidos/${n}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => ac.decodeAudioData(b))
      .then((buf) => (grabado[n] = buf))
      .catch(() => {})
}
function tocarGrabado(ac, buf) {
  const s = ac.createBufferSource()
  s.buffer = buf
  const g = ac.createGain()
  g.gain.value = 0.55 // bajito: acompaña, no interrumpe
  s.connect(g).connect(ac.destination)
  s.start(ac.currentTime + 0.02)
}

/** Hace un sonido de ZUMI («tararea», «risa», «olfatea», «bostezo», «oh», «uf», «brrr»). */
export function sonar(nombre) {
  if (vozSilenciada() || !SONIDOS[nombre]) return false
  const ac = contexto()
  if (!ac || ac.state !== 'running') return false
  try {
    precargar(ac)
    if (grabado[nombre]) tocarGrabado(ac, grabado[nombre])
    else SONIDOS[nombre](ac, ac.currentTime + 0.02)
    return true
  } catch {
    return false
  }
}
