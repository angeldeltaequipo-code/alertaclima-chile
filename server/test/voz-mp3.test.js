import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wavAMp3, leerWav } from '../services/voz/mp3.js'

function wav(segundos, hz = 24000) {
  const n = Math.round(segundos * hz)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(hz, 24); b.writeUInt32LE(hz * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin((i * 2 * Math.PI * 200) / hz) * (i < n / 2 ? 1 : 0.1)), 44 + i * 2)
  return b
}

test('el WAV de la voz pasa a MP3 mucho más liviano, con su envolvente cada 20 ms', () => {
  const w = wav(2)
  const r = wavAMp3(w)
  assert.ok(r.mp3.length < w.length / 6, `mp3 ${r.mp3.length} vs wav ${w.length}`)
  assert.equal(r.mp3[0], 0xff) // cabecera de cuadro MP3
  assert.ok(Math.abs(r.env.length - 100) <= 1) // 2 s / 20 ms
  assert.ok(r.env[10] > r.env[90]) // la primera mitad suena más fuerte
})

test('un archivo que no es WAV no se convierte', () => {
  assert.equal(leerWav(Buffer.from('hola')), null)
  assert.equal(wavAMp3(Buffer.from('no es audio')), null)
})
