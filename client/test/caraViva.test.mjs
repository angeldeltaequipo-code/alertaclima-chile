import { test } from 'node:test'
import assert from 'node:assert/strict'
import { animoDeFrase } from '../src/services/caraViva.js'

test('ZUMI pone cara de preocupado ante peligros', () => {
  assert.ok(animoDeFrase('Hay alerta amarilla por viento en Linares.').pena > 0)
  assert.equal(animoDeFrase('¡Alerta de tsunami! Evacúa a la zona segura.').pena, 1)
  assert.equal(animoDeFrase('Ojo con la helada de esta noche').alegria, 0)
})

test('ZUMI sonríe con buenas noticias y se pone curioso al preguntar', () => {
  assert.ok(animoDeFrase('Hoy está despejado y sin alertas.').alegria > 0)
  assert.equal(animoDeFrase('¿Cómo estás hoy?').pregunta, 1)
  const n = animoDeFrase('Mañana habrá 18 grados.')
  assert.deepEqual(n, { pena: 0, alegria: 0, pregunta: 0 })
})
