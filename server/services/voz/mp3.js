// WAV (PCM 16 bits) → MP3 liviano para el teléfono (unas 10 veces menos que el WAV) y la «envolvente»
// de la voz (cuánto se abre la boca de ZUMI cada 20 ms), para que la app no tenga que analizar el audio.
import { Mp3Encoder } from '@breezystack/lamejs'

const KBPS = 40

/** Lee el PCM de un WAV de 16 bits: { muestras: Int16Array, hz, canales } o null. */
export function leerWav(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf)
  if (b.length < 44 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') return null
  let p = 12
  let hz = 24000
  let canales = 1
  let bits = 16
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4)
    const tam = b.readUInt32LE(p + 4)
    if (id === 'fmt ') {
      canales = b.readUInt16LE(p + 10)
      hz = b.readUInt32LE(p + 12)
      bits = b.readUInt16LE(p + 22)
    } else if (id === 'data') {
      if (bits !== 16) return null
      const fin = Math.min(b.length, p + 8 + tam)
      const datos = b.subarray(p + 8, fin - ((fin - p - 8) % 2))
      const muestras = new Int16Array(datos.buffer.slice(datos.byteOffset, datos.byteOffset + datos.length))
      return { muestras, hz, canales }
    }
    p += 8 + tam + (tam % 2)
  }
  return null
}

/** Energía cada 20 ms, de 0 a 255 (igual criterio que la app: relativa al máximo de la frase). */
export function envolvente({ muestras, hz, canales }) {
  const paso = Math.max(1, Math.round((hz * canales) / 50))
  const e = []
  let max = 0
  for (let i = 0; i < muestras.length; i += paso) {
    let s = 0
    const fin = Math.min(muestras.length, i + paso)
    for (let j = i; j < fin; j++) s += (muestras[j] / 32768) ** 2
    const rms = Math.sqrt(s / Math.max(1, fin - i))
    e.push(rms)
    if (rms > max) max = rms
  }
  return Buffer.from(e.map((x) => Math.round(255 * Math.min(1, max ? x / (max * 0.75) : 0))))
}

/** Convierte un WAV a { mp3, env }. Si el WAV no se puede leer, devuelve null. */
export function wavAMp3(wav) {
  const pcm = leerWav(wav)
  if (!pcm) return null
  let { muestras } = pcm
  if (pcm.canales === 2) {
    const mono = new Int16Array(muestras.length / 2)
    for (let i = 0; i < mono.length; i++) mono[i] = (muestras[2 * i] + muestras[2 * i + 1]) >> 1
    muestras = mono
  }
  const enc = new Mp3Encoder(1, pcm.hz, KBPS)
  const partes = []
  for (let i = 0; i < muestras.length; i += 1152) {
    const b = enc.encodeBuffer(muestras.subarray(i, i + 1152))
    if (b.length) partes.push(Buffer.from(b))
  }
  const f = enc.flush()
  if (f.length) partes.push(Buffer.from(f))
  return { mp3: Buffer.concat(partes), env: envolvente({ ...pcm, muestras, canales: 1 }) }
}
