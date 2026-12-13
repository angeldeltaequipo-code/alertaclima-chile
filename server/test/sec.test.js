import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { _reiniciarSec, cortesLuz, horaSec, interpretarSec, luzDeComuna } from '../services/sec.js'
import { luzRouter } from '../routes/luz.js'

// Formato real de la SEC (12-12-2026, 11:00), recortado
const SERIE = [
  { anho: 2026, mes: 12, dia: 12, hora: 10, clientes_afectados: 61210 },
  { anho: 2026, mes: 12, dia: 12, hora: 11, clientes_afectados: 55405 },
]
const POR_COMUNA = [
  { NOMBRE_REGION: 'Maule', NOMBRE_COMUNA: 'Linares', CLIENTES_AFECTADOS: 2345 },
  { NOMBRE_REGION: 'Maule', NOMBRE_COMUNA: 'Longavi', CLIENTES_AFECTADOS: 5081 },
  { NOMBRE_REGION: 'Maule', NOMBRE_COMUNA: 'Curico', CLIENTES_AFECTADOS: 3784 },
  { NOMBRE_REGION: 'Los Rios', NOMBRE_COMUNA: 'Valdivia', CLIENTES_AFECTADOS: 2953 },
  { NOMBRE_REGION: 'Aysén', NOMBRE_COMUNA: 'Coyhaique', CLIENTES_AFECTADOS: 127 },
  { NOMBRE_REGION: 'Biobio', NOMBRE_COMUNA: 'Los Angeles', CLIENTES_AFECTADOS: 1672 },
  { NOMBRE_REGION: 'Atacama', NOMBRE_COMUNA: 'Copiapo', CLIENTES_AFECTADOS: 0 },
]

test('SEC: la hora de Chile (verano, UTC-3) se convierte bien', () => {
  assert.equal(horaSec({ anho: 2026, mes: 12, dia: 12, hora: 11 }), '2026-12-12T14:00:00.000Z')
  // invierno (UTC-4)
  assert.equal(horaSec({ anho: 2026, mes: 7, dia: 1, hora: 9 }), '2026-07-01T13:00:00.000Z')
})

test('SEC: comunas con su código oficial aunque vengan sin tildes, ordenadas y sin ceros', () => {
  const d = interpretarSec(SERIE, POR_COMUNA)
  assert.equal(d.total, 55405)
  assert.equal(d.hora, '2026-12-12T14:00:00.000Z')
  assert.equal(d.comunas[0].nombre, 'Longaví')
  assert.equal(d.comunas[0].cut, '07403')
  assert.equal(d.comunas.find((c) => c.cut === '11101').clientes, 127)
  assert.equal(d.comunas.find((c) => c.cut === '08301').nombre, 'Los Ángeles')
  assert.ok(!d.comunas.some((c) => c.cut === '03101'), 'las comunas con 0 no se listan')
  assert.equal(d.tendencia.length, 2)
})

test('SEC: resumen de una comuna con su región y el país', () => {
  const r = luzDeComuna(interpretarSec(SERIE, POR_COMUNA), '07401')
  assert.deepEqual(r.comuna, { nombre: 'Linares', clientes: 2345 })
  assert.deepEqual(r.region, { nombre: 'Maule', clientes: 2345 + 5081 + 3784 })
  assert.equal(r.total, 55405)
  assert.equal(r.top[0].nombre, 'Longaví')
  // comuna sin cortes
  const s = luzDeComuna(interpretarSec(SERIE, POR_COMUNA), '13101')
  assert.equal(s.comuna, null)
  assert.equal(s.total, 55405)
})

test('SEC: pide la última hora, usa cache y si después falla entrega lo último marcado como viejo', async () => {
  _reiniciarSec()
  const pedidas = []
  const ok = async (url, op) => {
    pedidas.push([url.split('/').pop(), op.body])
    return { ok: true, json: async () => (url.endsWith('/Get') ? SERIE : POR_COMUNA) }
  }
  const a = await cortesLuz({ fetchFn: ok, ahora: 1_000 })
  assert.equal(a.total, 55405)
  assert.deepEqual(pedidas[1], ['GetPorFecha', JSON.stringify({ anho: 2026, mes: 12, dia: 12, hora: 11 })])
  await cortesLuz({ fetchFn: ok, ahora: 2_000 })
  assert.equal(pedidas.length, 2, 'dentro de 10 minutos no vuelve a pedir')
  const malo = async () => ({ ok: false, status: 503, json: async () => null })
  const b = await cortesLuz({ fetchFn: malo, ahora: 1_000 + 11 * 60e3 })
  assert.equal(b.viejo, true)
  assert.equal(b.total, 55405)
  _reiniciarSec()
  await assert.rejects(() => cortesLuz({ fetchFn: malo, ahora: 5_000 }))
})

test('SEC: la ruta valida la comuna y responde 503 si la SEC no contesta', async () => {
  const app = express()
  app.use('/api/luz', luzRouter({ fuente: async () => interpretarSec(SERIE, POR_COMUNA) }))
  app.use('/api/luz-caida', luzRouter({ fuente: async () => { throw new Error('caída') } }))
  const srv = app.listen(0)
  const base = `http://127.0.0.1:${srv.address().port}`
  try {
    const r = await fetch(`${base}/api/luz?cut=07401`).then((x) => x.json())
    assert.equal(r.comuna.clientes, 2345)
    assert.equal((await fetch(`${base}/api/luz?cut=abc`)).status, 400)
    assert.equal((await fetch(`${base}/api/luz-caida?cut=07401`)).status, 503)
  } finally {
    srv.close()
  }
})

test('si la SEC falla, no se reintenta en cada pregunta (responde al tiro por 5 minutos)', async () => {
  _reiniciarSec()
  let intentos = 0
  const caida = async () => {
    intentos++
    throw new Error('connect timeout')
  }
  await assert.rejects(cortesLuz({ fetchFn: caida, ahora: 0 }))
  await assert.rejects(cortesLuz({ fetchFn: caida, ahora: 60e3 }), /no disponible/)
  assert.equal(intentos, 1)
  await assert.rejects(cortesLuz({ fetchFn: caida, ahora: 6 * 60e3 }))
  assert.equal(intentos, 2)
  _reiniciarSec()
})
