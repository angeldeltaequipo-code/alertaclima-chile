import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esActualidad, preguntarIA } from '../services/zumi.js'

test('reconoce preguntas de actualidad', () => {
  for (const q of [
    '¿Quién es el presidente de Chile?',
    'quién ganó el partido de anoche',
    '¿a cuánto está el dólar?',
    '¿quién es la alcaldesa de Santiago?',
  ])
    assert.ok(esActualidad(q), q)
  for (const q of ['¿va a llover mañana?', 'cuéntame un chiste', '¿qué hago en un sismo?'])
    assert.ok(!esActualidad(q), q)
})

test('la actualidad se responde con Gemini buscando en Google, aunque haya Claude', async () => {
  const antes = { a: process.env.ANTHROPIC_API_KEY, g: process.env.GEMINI_API_KEY }
  process.env.ANTHROPIC_API_KEY = 'x'
  process.env.GEMINI_API_KEY = 'y'
  const pedidos = []
  const fetchFn = async (url, op) => {
    pedidos.push({ url, cuerpo: JSON.parse(op.body) })
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Es José Antonio Kast, desde marzo de 2026.' }] } }],
      }),
      { status: 200 },
    )
  }
  try {
    const r = await preguntarIA({ pregunta: '¿Quién es el presidente de Chile?', contexto: {} }, { fetchFn })
    assert.match(r, /Kast/)
    assert.equal(pedidos.length, 1)
    assert.match(pedidos[0].url, /generativelanguage/)
    assert.deepEqual(pedidos[0].cuerpo.tools, [{ google_search: {} }])
    assert.match(pedidos[0].cuerpo.contents.at(-1).parts[0].text, /^Hoy es /)
  } finally {
    process.env.ANTHROPIC_API_KEY = antes.a ?? ''
    process.env.GEMINI_API_KEY = antes.g ?? ''
    if (!antes.a) delete process.env.ANTHROPIC_API_KEY
    if (!antes.g) delete process.env.GEMINI_API_KEY
  }
})
