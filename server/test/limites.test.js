import { test } from 'node:test'
import assert from 'node:assert/strict'
import { confianzaProxy, limitePorIp } from '../services/limites.js'

const respuesta = () => {
  const r = { estado: 200, cabeceras: {} }
  r.status = (n) => ((r.estado = n), r)
  r.json = (d) => ((r.cuerpo = d), r)
  r.set = (k, v) => ((r.cabeceras[k] = v), r)
  return r
}

test('limita por IP y se libera al pasar la ventana', () => {
  let t = 0
  const lim = limitePorIp({ ventanaMs: 1000, max: 2, ahora: () => t })
  const pasar = (ip) => {
    let paso = false
    const r = respuesta()
    lim({ ip }, r, () => (paso = true))
    return paso ? 'ok' : r.estado
  }
  assert.deepEqual([pasar('a'), pasar('a'), pasar('a'), pasar('b')], ['ok', 'ok', 429, 'ok'])
  t = 1500
  assert.equal(pasar('a'), 'ok')
})

test('nunca se confía en toda la cadena de proxies', () => {
  assert.equal(confianzaProxy('true'), 3)
  assert.equal(confianzaProxy(undefined), 3)
  assert.equal(confianzaProxy('2'), 2)
  assert.equal(confianzaProxy('0'), false)
})
