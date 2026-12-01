// Alarma de auxilio: si quedas atrapado (bajo escombros, en un ascensor, perdido en un cerro), el
// teléfono hace sonar SOS en Morse (· · · — — — · · ·) con un pitido agudo de 3 kHz, el tono que mejor se
// oye a través de paredes y escombros (como los pitos de rescate). Se repite con pausas para cuidar la
// batería, la pantalla parpadea y no se apaga, y el teléfono vibra con el mismo ritmo.
//
// Se genera un audio WAV en el teléfono (sin internet) y se reproduce con un elemento <audio> en bucle:
// así suena también en iPhone, que silencia otros sonidos de la web con el interruptor lateral.

const TASA = 22050
const TONO = 3150 // Hz

function wavSOS() {
  const punto = 0.16
  const raya = 0.48
  const entre = 0.14
  const letra = 0.42
  const pausa = 3.2 // silencio entre llamadas (ahorra batería y deja oír si alguien responde)
  const partes = []
  const sonar = (s) => partes.push([true, s])
  const callar = (s) => partes.push([false, s])
  for (const l of ['...', '---', '...']) {
    for (const c of l) {
      sonar(c === '.' ? punto : raya)
      callar(entre)
    }
    callar(letra)
  }
  callar(pausa)
  const total = Math.round(partes.reduce((a, [, s]) => a + s, 0) * TASA)
  const buf = new ArrayBuffer(44 + total * 2)
  const v = new DataView(buf)
  const txt = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  txt(0, 'RIFF')
  v.setUint32(4, 36 + total * 2, true)
  txt(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, TASA, true)
  v.setUint32(28, TASA * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  txt(36, 'data')
  v.setUint32(40, total * 2, true)
  let i = 0
  for (const [suena, s] of partes) {
    const n = Math.round(s * TASA)
    for (let k = 0; k < n; k++, i++) {
      // tono casi cuadrado (más fuerte al oído) con bordes suaves para que no chasquee
      const borde = Math.min(1, k / 200, (n - k) / 200)
      const x = suena ? Math.tanh(Math.sin((2 * Math.PI * TONO * i) / TASA) * 3) * 0.98 * borde : 0
      v.setInt16(44 + i * 2, Math.round(x * 32767), true)
    }
  }
  return new Blob([buf], { type: 'audio/wav' })
}

// patrón de vibración con el mismo ritmo (· · · — — — · · ·)
const VIBRA = [160, 140, 160, 140, 160, 420, 480, 140, 480, 140, 480, 420, 160, 140, 160, 140, 160]

let activa = null

/** Enciende la alarma. Devuelve una función para apagarla. */
export async function encenderSirena() {
  if (activa) return activa.apagar
  const url = URL.createObjectURL(wavSOS())
  const a = new Audio(url)
  a.loop = true
  a.volume = 1
  a.setAttribute('playsinline', '')
  let pantalla = null
  try {
    pantalla = await navigator.wakeLock?.request('screen')
  } catch {
    /* sin bloqueo de pantalla */
  }
  const vib = setInterval(() => navigator.vibrate?.(VIBRA), 6000)
  navigator.vibrate?.(VIBRA)
  const apagar = () => {
    a.pause()
    URL.revokeObjectURL(url)
    clearInterval(vib)
    navigator.vibrate?.(0)
    pantalla?.release?.().catch(() => {})
    activa = null
  }
  activa = { apagar }
  await a.play()
  return apagar
}

export const sirenaActiva = () => Boolean(activa)
