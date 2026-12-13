import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EN_LLAMADA, preguntarIAEnVivo, primeraFrase } from '../services/zumi.js'

const sse = (textos) => {
  const ev = textos.map((t) => `event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })}\n\n`)
  ev.push(`event: message_stop\ndata: {"type":"message_stop"}\n\n`)
  return new ReadableStream({
    start(c) {
      for (const e of ev) c.enqueue(new TextEncoder().encode(e))
      c.close()
    },
  })
}

test('primeraFrase corta en el primer punto y no entra al [[recordar]]', () => {
  assert.equal(primeraFrase('Ya, mira… hoy no llueve en Talca. Mañana'), 'Ya, mira… hoy no llueve en Talca.')
  assert.equal(primeraFrase('Hola'), null)
  assert.equal(primeraFrase('Bacán [[recordar: tiene. un perro]] '), null)
})

test('en vivo: entrega la primera frase antes y devuelve el texto completo con el tono de llamada', async () => {
  process.env.ANTHROPIC_API_KEY = 'x'
  let pedido
  const fetchFn = async (url, o) => {
    pedido = JSON.parse(o.body)
    return { ok: true, body: sse(['¡Oye! Hoy ', 'no llueve en Talca. ', '¿Vas a salir?']) }
  }
  const primeras = []
  const r = await preguntarIAEnVivo({ pregunta: '¿llueve?', contexto: {}, historial: [] }, { fetchFn, alPrimera: (f) => primeras.push(f) })
  assert.deepEqual(primeras, ['¡Oye! Hoy no llueve en Talca.'])
  assert.equal(r.texto, '¡Oye! Hoy no llueve en Talca. ¿Vas a salir?')
  assert.equal(pedido.stream, true)
  assert.ok(pedido.system.endsWith(EN_LLAMADA))
  delete process.env.ANTHROPIC_API_KEY
})

test('en vivo: si Claude falla antes de escribir, usa el camino normal', async () => {
  process.env.ANTHROPIC_API_KEY = 'x'
  let n = 0
  const fetchFn = async (url, o) => {
    n++
    if (JSON.parse(o.body).stream) return { ok: false, status: 529, text: async () => '' }
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'Listo.' }] }) }
  }
  const r = await preguntarIAEnVivo({ pregunta: 'hola', contexto: {}, historial: [] }, { fetchFn })
  assert.equal(r.texto, 'Listo.')
  assert.equal(r.primera, null)
  assert.ok(n >= 2)
  delete process.env.ANTHROPIC_API_KEY
})
