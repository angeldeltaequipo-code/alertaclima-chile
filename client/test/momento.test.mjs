import { test } from 'node:test'
import assert from 'node:assert/strict'
import { esDeDia, saludoDelMomento, fijarSol, _olvidarSol } from '../src/services/momento.js'

const a = (h, m = 0, mes = 11) => new Date(2026, mes, 15, h, m)

test('en verano a las 20:30 aún es de día y es «buenas tardes» (el sol se pone 20:55)', () => {
  _olvidarSol()
  fijarSol(a(6, 25), a(20, 55))
  assert.equal(esDeDia(a(20, 30)), true)
  assert.equal(saludoDelMomento(a(20, 30)), 'Buenas tardes')
  assert.equal(esDeDia(a(21, 30)), false)
  assert.equal(saludoDelMomento(a(21, 30)), 'Buenas noches')
  assert.equal(saludoDelMomento(a(9)), 'Buenos días')
})

test('en invierno a las 19 h ya es de noche (sin pronóstico usa la tabla del mes)', () => {
  _olvidarSol()
  assert.equal(esDeDia(a(19, 0, 5)), false)
  assert.equal(saludoDelMomento(a(19, 0, 5)), 'Buenas noches')
  assert.equal(saludoDelMomento(a(7, 0, 5)), 'Buenos días') // aún oscuro, pero es la mañana
  assert.equal(saludoDelMomento(a(3, 0, 5)), 'Buenas noches')
})
