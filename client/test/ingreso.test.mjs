import test from 'node:test'
import assert from 'node:assert/strict'
import { opcionesIngreso } from '../src/services/opcionesIngreso.js'

test('Google nunca pide scopes: en Android el complemento rechaza el ingreso', () => {
  const o = opcionesIngreso('google')
  assert.equal(o.provider, 'google')
  assert.equal('scopes' in o.options, false)
})

test('Apple sí pide nombre y correo', () => {
  assert.deepEqual(opcionesIngreso('apple').options.scopes, ['email', 'name'])
})
