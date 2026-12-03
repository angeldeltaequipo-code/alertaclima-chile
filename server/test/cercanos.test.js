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

test('si cerca hay pocos, se busca más lejos (pueblos chicos), con Nominatim', async () => {
  const urls = []
  const fetchFn = async (u) => {
    urls.push(u)
    const lejos = !u.includes('viewbox=-71.5600')
    const lista = lejos ? [{ osm_type: 'node', osm_id: 9, lat: '-35.80', lon: '-71.60', type: 'fuel', category: 'amenity', name: 'Copec' }, { osm_type: 'node', osm_id: 8, lat: '-35.78', lon: '-71.59', type: 'fuel', category: 'amenity' }, { osm_type: 'node', osm_id: 7, lat: '-35.85', lon: '-71.62', type: 'fuel', category: 'amenity' }, { osm_type: 'way', osm_id: 1, lat: '-35.7', lon: '-71.5', type: 'river', category: 'waterway', name: 'Río' }] : []
    return { ok: true, json: async () => lista }
  }
  const r = await lugaresCercanos({ tipo: 'bencinera', lat: -35.7, lng: -71.5 }, { fetchFn })
  assert.equal(urls.length, 2)
  assert.match(urls[0], /nominatim.*bounded=1.*q=fuel/)
  assert.equal(r.length, 3)
  assert.ok(r[0].m <= r[1].m)
})

test('cajero en Nominatim busca cajeros y bancos (en pueblos el banco del centro es el cajero)', async () => {
  const urls = []
  const fetchFn = async (u) => {
    urls.push(u)
    return { ok: true, json: async () => (u.includes('q=bank') ? [{ osm_type: 'node', osm_id: 5, lat: '-35.7490', lon: '-71.5840', type: 'bank', category: 'amenity', name: 'Banco Estado' }] : [{ osm_type: 'node', osm_id: 6, lat: '-35.8440', lon: '-71.6090', type: 'atm', category: 'amenity', name: 'Banco Falabella' }]) }
  }
  const r = await lugaresCercanos({ tipo: 'cajero', lat: -35.7536, lng: -71.5837 }, { fetchFn })
  assert.equal(r[0].nombre, 'Banco Estado')
  assert.ok(r[0].m < 600)
  assert.ok(urls.some((u) => u.includes('q=atm')) && urls.some((u) => u.includes('q=bank')))
})
