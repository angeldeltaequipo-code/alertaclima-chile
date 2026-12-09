// Después de un temblor, ZUMI cuenta el sismo que la persona quiere saber (no el microsismo de 2,5 más reciente).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sismoQueImporta } from '../src/services/sismoQueImporta.js'

const h = (n) => Date.now() - n * 3600e3
test('elige el sismo que se sintió en la comuna, o el percibido/≥4 del día, antes que el último de 2,5', () => {
  const micro = { id: 'm', magnitud: 2.6, hora: h(1), fuente: 'CSN' }
  const tolten = { id: 't', magnitud: 4.6, hora: h(2), fuente: 'CSN', percibido: true, intensidades: { comunas: { 13101: { nombre: 'Santiago', mercalli: 2 } } } }
  const viejo = { id: 'v', magnitud: 5.5, hora: h(40), fuente: 'USGS' }
  assert.equal(sismoQueImporta([micro, tolten, viejo], { cut: '13101' }).id, 't')
  assert.equal(sismoQueImporta([micro, tolten, viejo], { cut: '05101' }).id, 't')
  assert.equal(sismoQueImporta([micro, viejo], null).id, 'm')
  assert.equal(sismoQueImporta([micro, { id: 'g', magnitud: 3.4, hora: h(5) }], null).id, 'g')
  assert.equal(sismoQueImporta([], null), null)
})
