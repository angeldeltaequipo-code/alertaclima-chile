import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { _olvidarRevisados, avisarSismos, mensajeSismo, radioKm } from '../services/avisos-sismos.js'
beforeEach(() => _olvidarRevisados())

import webpush from 'web-push'

const k = webpush.generateVAPIDKeys()
process.env.VAPID_PUBLIC_KEY ??= k.publicKey
process.env.VAPID_PRIVATE_KEY ??= k.privateKey

// Base falsa: recuerda qué sismos se avisaron y devuelve dos teléfonos cerca
function base() {
  const avisados = new Set()
  const consultas = []
  return {
    avisados,
    consultas,
    async query(sql, p) {
      consultas.push(sql)
      if (sql.startsWith('SELECT 1 FROM sismos_avisados')) return { rows: avisados.has(p[0]) ? [{}] : [] }
      if (sql.startsWith('INSERT INTO sismos_avisados')) avisados.add(p[0])
      if (sql.includes('ST_DWithin')) return { rows: [{ id: 1, endpoint: 'https://a', p256dh: 'x', auth: 'y' }, { id: 2, endpoint: 'https://b', p256dh: 'x', auth: 'y' }] }
      return { rows: [] }
    },
  }
}
const ahora = Date.parse('2026-12-01T13:00:00Z')
const sismo = (o = {}) => ({ id: 'us1', magnitud: 5.6, lugar: 'a 30 km al oeste de Talca', hora: ahora - 8 * 60e3, lat: -35.4, lng: -72, ...o })

test('un sismo fuerte y reciente se avisa una sola vez', async () => {
  const db = base()
  const enviados = []
  const enviar = async (sub, m) => enviados.push([sub.endpoint, JSON.parse(m).titulo])
  const r1 = await avisarSismos(db, { ahora, lista: [sismo()], enviar, urlApp: 'https://z/app/' })
  await avisarSismos(db, { ahora, lista: [sismo()], enviar, urlApp: 'https://z/app/' })
  assert.equal(r1[0].enviadas, 2)
  assert.deepEqual(enviados.map((e) => e[1]), ['Sismo 5,6 a 30 km al oeste de Talca', 'Sismo 5,6 a 30 km al oeste de Talca'])
})

test('los sismos chicos o viejos no se avisan', async () => {
  const db = base()
  let n = 0
  const enviar = async () => n++
  await avisarSismos(db, { ahora, lista: [sismo({ magnitud: 4.7 }), sismo({ id: 'viejo', hora: ahora - 3 * 3600e3 })], enviar })
  assert.equal(n, 0)
  assert.equal(db.avisados.size, 0)
})

test('el radio crece con la magnitud y el mensaje grave pide evacuar en la costa', () => {
  assert.ok(radioKm(5) < radioKm(6) && radioKm(6) < radioKm(7.5))
  const m = mensajeSismo(sismo({ magnitud: 7.1 }), 'https://z/app/')
  assert.equal(m.grave, true)
  assert.match(m.cuerpo, /evacúa/)
  assert.equal(m.url, 'https://z/app/?ver=sismos')
  assert.equal(mensajeSismo(sismo(), 'u').grave, false)
})
