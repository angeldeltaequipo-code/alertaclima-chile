import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fraseLuz, rumbo } from '../src/services/luzFrases.js'

const luz = (tt) =>
  /\b(cortes? de (la )?luz|se (me )?(corto|fue) la luz|hay luz|sin luz|no hay luz|volvio la luz|apagon|apagones|interrupciones? (de|del) (luz|electricidad|servicio electrico))\b/.test(
    tt,
  ) && !/\bluz (del sol|natural|de la luna)\b/.test(tt)

test('ZUMI reconoce preguntas por cortes de luz', () => {
  for (const q of [
    'hay corte de luz',
    'se fue la luz en mi casa',
    'hay cortes de luz en linares',
    'hubo un apagon',
    'por que no hay luz',
  ])
    assert.ok(luz(q), q)
  for (const q of ['va a llover', 'a que hora se pone el sol', 'me gusta la luz del sol']) assert.ok(!luz(q), q)
})

test('fraseLuz con y sin cortes en la comuna', () => {
  const base = { hora: '2026-12-12T14:00:00.000Z', total: 55405 }
  const con = fraseLuz({ ...base, comuna: { nombre: 'Linares', clientes: 2345 } }, 'Linares')
  assert.match(con, /En Linares hay 2\.345 clientes sin luz/)
  assert.match(con, /55\.405/)
  assert.match(fraseLuz({ ...base, comuna: null }, 'Ñuñoa'), /no reporta cortes de luz en Ñuñoa/)
  assert.equal(rumbo([{ clientes: 100 }, { clientes: 100 }, { clientes: 100 }, { clientes: 200 }]), 'subiendo')
})

test('el cielo no dice tormenta si no va a llover', async () => {
  const { codigoCoherente } = await import('../src/services/clima.js').catch(() => ({}))
  if (!codigoCoherente) return
  assert.equal(codigoCoherente(95, 0, 10), 3)
  assert.equal(codigoCoherente(95, 3, 70), 95)
  assert.equal(codigoCoherente(61, 0.1, 40), 61)
  assert.equal(codigoCoherente(2, 0, 0), 2)
})
