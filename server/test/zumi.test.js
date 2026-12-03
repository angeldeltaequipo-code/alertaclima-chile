import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LIMITES_ZUMI, preguntarIA, prepararPregunta, revisarCupo } from '../services/zumi.js'

test('valida la pregunta y limita el cupo por hora', () => {
  assert.throws(() => prepararPregunta('   '), /pregunta/)
  assert.throws(() => prepararPregunta('a'.repeat(301)), /300/)
  for (let i = 0; i < LIMITES_ZUMI.porHora; i++) revisarCupo('x', 1000 + i)
  assert.throws(() => revisarCupo('x', 2000), /rato/)
  assert.doesNotThrow(() => revisarCupo('x', 1000 + 3601e3))
})

test('arma el pedido a Claude con personalidad, datos e historial, y limpia la respuesta', async () => {
  process.env.ANTHROPIC_API_KEY = 'prueba'
  let pedido
  const f = async (url, o) => {
    pedido = { url, cuerpo: JSON.parse(o.body), clave: o.headers['x-api-key'] }
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: '**¡Hola!** Mañana   llueve.' }] }) }
  }
  const r = await preguntarIA({ pregunta: '¿Llueve?', contexto: { comuna: 'Talca' }, historial: [{ rol: 'zumi', texto: 'hola' }, { rol: 'persona', texto: 'hey' }, { rol: 'zumi', texto: 'dime' }], nombre: 'Ana' }, { fetchFn: f })
  assert.equal(r, '¡Hola! Mañana llueve.')
  assert.match(pedido.url, /anthropic/)
  assert.match(pedido.cuerpo.system, /ZUMI/)
  assert.equal(pedido.cuerpo.messages[0].role, 'user')
  assert.match(pedido.cuerpo.messages.at(-1).content, /<datos>\{"comuna":"Talca"\}<\/datos>[\s\S]*Ana[\s\S]*¿Llueve\?/)
  delete process.env.ANTHROPIC_API_KEY
})

test('sin clave de Claude, ZUMI conversa con Gemini', async () => {
  const { preguntarIA } = await import('../services/zumi.js')
  const prev = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  process.env.GEMINI_API_KEY = 'prueba'
  let url = ''
  const fetchFn = async (u) => ((url = u), { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '¡Hola! Hoy **sol**.' }] } }] }) })
  const t = await preguntarIA({ pregunta: '¿llueve?', contexto: {}, historial: [] }, { fetchFn })
  assert.equal(t, '¡Hola! Hoy sol.')
  assert.match(url, /generativelanguage/)
  delete process.env.GEMINI_API_KEY
  if (prev) process.env.ANTHROPIC_API_KEY = prev
})

test('Gemini responde sin «pensar» y, si el modelo no lo acepta, se pide igual sin eso', async () => {
  const { preguntarIA } = await import('../services/zumi.js')
  const prev = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  process.env.GEMINI_API_KEY = 'prueba'
  const cuerpos = []
  const fetchFn = async (u, o) => {
    const c = JSON.parse(o.body)
    cuerpos.push(c)
    if (c.generationConfig.thinkingConfig) return { ok: false, status: 400, text: async () => 'no' }
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Listo.' }] } }] }) }
  }
  assert.equal(await preguntarIA({ pregunta: 'hola', contexto: {}, historial: [] }, { fetchFn }), 'Listo.')
  assert.equal(cuerpos[0].generationConfig.thinkingConfig.thinkingBudget, 0)
  assert.equal(cuerpos[1].generationConfig.thinkingConfig, undefined)
  delete process.env.GEMINI_API_KEY
  if (prev) process.env.ANTHROPIC_API_KEY = prev
})

test('memoria de ZUMI: separa las líneas [[recordar: …]] y limpia la memoria que manda la app', async () => {
  const { separarRecuerdos, prepararMemoria } = await import('../services/zumi.js')
  const r = separarRecuerdos('¡Qué lindo nombre! Mañana llueve. [[recordar: Tiene una perrita llamada Luna]] [[recordar: Trabaja de noche]] [[recordar: tercero]]')
  assert.equal(r.texto, '¡Qué lindo nombre! Mañana llueve.')
  assert.deepEqual(r.recuerdos, ['Tiene una perrita llamada Luna', 'Trabaja de noche'])
  assert.equal(prepararMemoria('<x>hola</x>'), 'x hola /x')
  assert.equal(prepararMemoria(42), '')
  assert.ok(prepararMemoria('a'.repeat(5000)).length <= 1000)
})
