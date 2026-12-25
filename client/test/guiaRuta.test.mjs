import test from 'node:test'
import assert from 'node:assert/strict'
import { avisoDeReporte, fraseDondeVoy, fraseNuevaRuta, hayDesvio, hitoDelViaje, nombreVia } from '../src/services/guiaRuta.js'

const base = { d: 60, fuera: 2, vel: 40, precision: 10, msDesdeUltimo: 60000 }
test('desvío: dos lecturas fuera y en movimiento', () => {
  assert.equal(hayDesvio(base), true)
  assert.equal(hayDesvio({ ...base, fuera: 1 }), false)
})
test('desvío: muy lejos basta una lectura', () => assert.equal(hayDesvio({ ...base, d: 200, fuera: 1 }), true))
test('desvío: no con GPS impreciso ni recién recalculado', () => {
  assert.equal(hayDesvio({ ...base, precision: 120 }), false)
  assert.equal(hayDesvio({ ...base, msDesdeUltimo: 2000 }), false)
})
test('desvío: detenido fuera de ruta espera más lecturas', () => {
  assert.equal(hayDesvio({ ...base, vel: 0, fuera: 3 }), false)
  assert.equal(hayDesvio({ ...base, vel: 0, fuera: 5 }), true)
})
test('nueva ruta: dice el primer paso, la hora y cuánto cambia', () => {
  const nav = { pasos: [{ metro: 0, texto: 'Sal por Yumbel' }, { metro: 320, texto: 'Gira a la derecha en Brasil' }] }
  const f = fraseNuevaRuta(nav, 30 * 60, 25 * 60, new Date('2026-12-22T10:00:00-03:00').getTime())
  assert.match(f, /nueva ruta/)
  assert.match(f, /En 300 metros, gira a la derecha en Brasil/)
  assert.match(f, /5 minutos más tarde/)
})
test('vía: nombre de calle o ruta', () => {
  assert.equal(nombreVia({ nombre: 'Avenida León Bustos' }), ' por Avenida León Bustos')
  assert.equal(nombreVia({ nombre: '', ref: '5;L-25' }), ' por la Ruta 5')
  assert.equal(nombreVia({ nombre: '', ref: '' }), '')
})
test('hitos: mitad de camino una sola vez, y el último kilómetro', () => {
  const hitos = new Set()
  const h = hitoDelViaje({ total: 40000, resta: 19000, hitos, destino: 'Linares', llegada: '10:30', msDesdeResumen: 0, segResta: 900 })
  assert.equal(h.id, 'mitad')
  hitos.add(h.id)
  assert.equal(hitoDelViaje({ total: 40000, resta: 18000, hitos, destino: 'Linares', llegada: '10:30', msDesdeResumen: 0, segResta: 900 }), null)
  assert.equal(hitoDelViaje({ total: 40000, resta: 900, hitos, destino: 'Linares', llegada: '10:30', msDesdeResumen: 0, segResta: 60 }).id, '1km')
})

test('acompaña: cada 4 minutos dice por dónde vas, cuánto falta y la hora', () => {
  const h = hitoDelViaje({ total: 60000, resta: 40000, hitos: new Set(['mitad']), destino: 'Linares', llegada: '10:30', msDesdeResumen: 5 * 60e3, segResta: 1800, via: ' por la Ruta 5', comuna: 'Longaví' })
  assert.match(h.texto, /Vas por la Ruta 5, a la altura de Longaví\. Faltan 40 kilómetros para Linares/)
  assert.equal(hitoDelViaje({ total: 60000, resta: 40000, hitos: new Set(['mitad']), destino: 'Linares', llegada: '10:30', msDesdeResumen: 60e3, segResta: 1800 }), null)
})
test('¿dónde voy?: calle, comuna, distancia y llegada', () => {
  assert.equal(fraseDondeVoy({ via: ' por Avenida León Bustos', comuna: 'Linares', resta: 2400, destino: 'el terminal', llegada: '15:20' }), 'Vas por Avenida León Bustos, en Linares. Faltan 2,4 kilómetros para el terminal y llegas cerca de las 15:20.')
  assert.match(fraseDondeVoy({ resta: 500, destino: 'casa', llegada: '9:00' }), /^Vas en camino\. Faltan 500 metros/)
})

test('reportes en la ruta: avisa el vehículo detenido con tiempo, una vez y solo si está en tu camino', () => {
  assert.equal(avisoDeReporte({ categoria: 'vehiculo_detenido', dRuta: 12, adelante: 800 }), 'Ojo: en 800 metros avisaron un vehículo detenido en la vía. Baja la velocidad y pasa con cuidado.')
  assert.equal(avisoDeReporte({ categoria: 'vehiculo_detenido', dRuta: 300, adelante: 800 }), null) // en otra calle
  assert.equal(avisoDeReporte({ categoria: 'vehiculo_detenido', dRuta: 12, adelante: -50 }), null) // ya quedó atrás
  assert.equal(avisoDeReporte({ categoria: 'vehiculo_detenido', dRuta: 12, adelante: 6000 }), null) // todavía lejos
  assert.equal(avisoDeReporte({ categoria: 'corte_luz', dRuta: 5, adelante: 500 }), null) // no afecta al que maneja
})
