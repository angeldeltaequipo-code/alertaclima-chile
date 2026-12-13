import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { esIndicador, indicadoresHoy, textoIndicadores, _olvidarIndicadores } from '../services/indicadores.js'
import { preguntarIA } from '../services/zumi.js'

const MINDICADOR = {
  fecha: '2026-12-13T03:00:00.000Z',
  uf: { codigo: 'uf', valor: 40123.45, fecha: '2026-12-13T03:00:00.000Z' },
  dolar: { codigo: 'dolar', valor: 941.27, fecha: '2026-12-12T03:00:00.000Z' },
  euro: { codigo: 'euro', valor: 1012.5, fecha: '2026-12-12T03:00:00.000Z' },
  utm: { codigo: 'utm', valor: 69542, fecha: '2026-12-01T03:00:00.000Z' },
}
beforeEach(() => _olvidarIndicadores())

test('reconoce preguntas por indicadores', () => {
  for (const q of ['¿Cuánto está el dólar hoy?', 'a cuanto la UF', 'valor de la utm', '¿y el euro?']) assert.ok(esIndicador(q), q)
  for (const q of ['¿va a llover?', 'cuéntame de Europa', 'uf qué calor']) assert.equal(esIndicador(q), q === 'uf qué calor', q)
})

test('arma el texto con los valores oficiales', () => {
  const t = textoIndicadores(MINDICADOR)
  assert.match(t, /dólar observado \$941,27/)
  assert.match(t, /UF \$40\.123,45 \(al 13 de diciembre\)/)
  assert.match(t, /UTM \$69\.542/)
  assert.match(t, /Banco Central/)
  assert.equal(textoIndicadores(null), null)
})

test('guarda los valores una hora y si la fuente falla usa el último', async () => {
  let llamadas = 0
  const ok = async () => (llamadas++, new Response(JSON.stringify(MINDICADOR)))
  const malo = async () => (llamadas++, new Response('no', { status: 500 }))
  assert.equal((await indicadoresHoy({ fetchFn: ok, ahora: 0 })).dolar.valor, 941.27)
  await indicadoresHoy({ fetchFn: ok, ahora: 30 * 60e3 })
  assert.equal(llamadas, 1)
  assert.equal((await indicadoresHoy({ fetchFn: malo, ahora: 2 * 3600e3 })).dolar.valor, 941.27)
  _olvidarIndicadores()
  assert.equal(await indicadoresHoy({ fetchFn: malo, ahora: 0 }), null)
})

test('ZUMI responde el dólar con el valor oficial, sin ir a buscar a Google', async () => {
  const antes = { a: process.env.ANTHROPIC_API_KEY, g: process.env.GEMINI_API_KEY }
  process.env.ANTHROPIC_API_KEY = ''
  process.env.GEMINI_API_KEY = 'y'
  const pedidos = []
  const fetchFn = async (url, op) => {
    if (String(url).includes('mindicador')) return new Response(JSON.stringify(MINDICADOR))
    pedidos.push(JSON.parse(op.body))
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Está en 941 pesos.' }] } }] }))
  }
  try {
    const r = await preguntarIA({ pregunta: '¿Cuánto está el dólar hoy?', contexto: {} }, { fetchFn })
    assert.match(r, /941/)
    assert.equal(pedidos.length, 1)
    assert.equal(pedidos[0].tools, undefined)
    assert.match(pedidos[0].contents.at(-1).parts[0].text, /<indicadores>.*dólar observado \$941,27/)
  } finally {
    process.env.ANTHROPIC_API_KEY = antes.a ?? ''
    process.env.GEMINI_API_KEY = antes.g ?? ''
  }
})
