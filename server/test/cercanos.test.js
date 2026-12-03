import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consulta, interpretar, lugaresCercanos } from '../services/cercanos.js'

const yo = { lat: -35.7536, lng: -71.5837 }
const el = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags })

test('cajeros: el más cercano primero, y un cajero gana a un banco a la misma distancia', () => {
  const d = { elements: [el(1, -35.9, -71.6, { amenity: 'atm', name: 'Lejano' }), el(2, -35.7545, -71.5840, { amenity: 'bank', name: 'BancoEstado' }), el(3, -35.7546, -71.5841, { amenity: 'atm' }), el(4, -35.7600, -71.59, { shop: 'convenience', name: 'Caja Vecina Don Pepe' })] }
  const r = interpretar(d, 'cajero', yo)
  assert.equal(r[0].clase, 'Cajero')
  assert.equal(r[1].nombre, 'BancoEstado')
  assert.equal(r[2].clase, 'CajaVecina')
  assert.equal(r.at(-1).nombre, 'Lejano')
  assert.ok(r[0].m < 200)
})

test('la consulta solo usa filtros conocidos y tipos inventados se rechazan', async () => {
  assert.match(consulta('bencinera', yo, 4000), /around:4000,-35\.75360,-71\.58370\)\[amenity=fuel\]/)
  await assert.rejects(lugaresCercanos({ tipo: 'x"];out;', lat: yo.lat, lng: yo.lng }), /desconocido/)
  await assert.rejects(lugaresCercanos({ tipo: 'cajero', lat: 10, lng: 10 }), /inválida/)
})

test('si cerca hay pocos, se busca más lejos (pueblos chicos)', async () => {
  const radios = []
  const fetchFn = async (u, o) => {
    const q = decodeURIComponent(o.body.slice(5))
    radios.push(Number(q.match(/around:(\d+)/)[1]))
    const els = q.includes('around:4000') ? [] : [el(9, -35.80, -71.60, { amenity: 'fuel', brand: 'Copec' }), el(8, -35.78, -71.59, { amenity: 'fuel' }), el(7, -35.85, -71.62, { amenity: 'fuel' })]
    return { ok: true, json: async () => ({ elements: els }) }
  }
  const r = await lugaresCercanos({ tipo: 'bencinera', lat: -35.7, lng: -71.5 }, { fetchFn })
  assert.ok(radios.includes(25000))
  assert.equal(r.length, 3)
  assert.ok(r[0].m <= r[1].m)
})
