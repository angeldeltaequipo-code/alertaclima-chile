import { test } from 'node:test'
import assert from 'node:assert/strict'
import { _olvidarEstado, estadoBase } from '../routes/salud.js'

test('el estado de la base se revisa como mucho cada 30 minutos', async () => {
  _olvidarEstado()
  let n = 0
  const revisar = async () => (n++, { ok: true })
  await estadoBase({ ahora: 0, revisar })
  await estadoBase({ ahora: 10 * 60e3, revisar })
  await estadoBase({ ahora: 29 * 60e3, revisar })
  assert.equal(n, 1)
  await estadoBase({ ahora: 31 * 60e3, revisar })
  assert.equal(n, 2)
  await estadoBase({ ahora: 32 * 60e3, revisar, fresco: true })
  assert.equal(n, 3)
})
