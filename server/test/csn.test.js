import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interpretarCatalogo, unirSismos, diaCatalogo, sismosCSN } from '../services/csn.js'

const html = readFileSync(new URL('./fixtures/csn-catalogo.html', import.meta.url), 'utf8')

test('CSN: lee el catálogo diario con lugar en castellano, hora UTC, coordenadas y magnitud', () => {
  const s = interpretarCatalogo(html)
  assert.equal(s.length, 3)
  const t = s.find((x) => /Toltén/.test(x.lugar))
  assert.equal(t.id, 'csn-396828')
  assert.equal(t.magnitud, 4.6)
  assert.equal(t.escala, 'Mw')
  assert.equal(t.lugar, 'a 32 km al NO de Toltén')
  assert.equal(t.hora, Date.parse('2026-12-09T11:08:31Z'))
  assert.equal(t.lat, -38.929)
  assert.equal(t.lng, -73.361)
  assert.equal(t.profundidadKm, 53)
  assert.equal(t.percibido, true)
  assert.equal(t.fuente, 'CSN')
  assert.equal(t.url, 'https://www.sismologia.cl/sismicidad/informes/2026/12/396828.html')
  assert.equal(s.find((x) => /Ushuaia/.test(x.lugar)).percibido, false)
})

test('CSN: unir con USGS no repite el mismo sismo y conserva los que el CSN no tiene', () => {
  const csn = interpretarCatalogo(html)
  const usgs = [
    { id: 'us1', magnitud: 4.5, lugar: 'a 30 km al NO de Toltén', hora: Date.parse('2026-12-09T11:08:40Z'), lat: -38.9, lng: -73.4 }, // el mismo
    { id: 'us2', magnitud: 5.1, lugar: 'frente a la costa de Coquimbo', hora: Date.parse('2026-12-05T02:00:00Z'), lat: -30.1, lng: -71.9 }, // viejo: solo en USGS
  ]
  const u = unirSismos(csn, usgs)
  assert.equal(u.length, 4)
  assert.equal(u.filter((x) => /Toltén/.test(x.lugar)).length, 1)
  assert.equal(u.find((x) => x.id === 'us2').fuente, 'USGS')
  assert.ok(u[0].hora >= u[1].hora)
})

test('CSN: el catálogo es por día UTC y si falta el de hoy se usa el de ayer', async () => {
  const ahora = Date.parse('2026-12-10T00:30:00Z')
  assert.equal(diaCatalogo(ahora).url, 'https://www.sismologia.cl/sismicidad/catalogo/2026/12/20261210.html')
  assert.equal(diaCatalogo(ahora, 1).clave, '20261209')
  const pedidas = []
  const fetchFn = async (u) => {
    pedidas.push(String(u))
    return /20261210/.test(u) ? { status: 404, ok: false } : { status: 200, ok: true, text: async () => html }
  }
  const s = await sismosCSN({ fetchFn, ahora })
  assert.equal(pedidas.length, 2)
  assert.equal(s.length, 3)
  await assert.rejects(() => sismosCSN({ fetchFn: async () => ({ status: 503, ok: false }), ahora }), /503/)
})
