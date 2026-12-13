import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { luzRouter } from '../routes/luz.js'

const app = express()
app.use('/api/luz/interpretar', express.json({ limit: '300kb' }))
app.use(express.json({ limit: '20kb' }))
app.use('/api/luz', luzRouter({ fuente: async () => { throw new Error('geobloqueo') } }))

const srv = app.listen(0)
const base = `http://127.0.0.1:${srv.address().port}`
after(() => srv.close())
const enviar = async (ruta, cuerpo) => {
  const r = await fetch(`${base}${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) })
  return { status: r.status, headers: Object.fromEntries(r.headers), body: await r.json().catch(() => null) }
}

const SERIE = [
  { anho: 2026, mes: 12, dia: 13, hora: 13, clientes_afectados: 900 },
  { anho: 2026, mes: 12, dia: 13, hora: 14, clientes_afectados: 1200 },
]
const POR_COMUNA = [
  { NOMBRE_REGION: 'Maule', NOMBRE_COMUNA: 'Linares', CLIENTES_AFECTADOS: 340 },
  { NOMBRE_REGION: 'Maule', NOMBRE_COMUNA: 'Longavi', CLIENTES_AFECTADOS: 60 },
  { NOMBRE_REGION: 'Biobío', NOMBRE_COMUNA: 'Concepcion', CLIENTES_AFECTADOS: 800 },
]

test('interpreta lo que el teléfono trajo de la SEC, para su comuna', async () => {
  const r = await enviar('/api/luz/interpretar?cut=07401', { serie: SERIE, porComuna: POR_COMUNA })
  assert.equal(r.status, 200)
  assert.equal(r.body.total, 1200)
  assert.deepEqual(r.body.comuna, { nombre: 'Linares', clientes: 340 })
  assert.equal(r.body.region.clientes, 400)
  assert.equal(r.body.top[0].nombre, 'Concepción')
  assert.equal(r.headers['cache-control'], 'no-store')
})

test('acepta todas las comunas aunque pesen más de 20 kB', async () => {
  const muchas = Array.from({ length: 346 }, (_, i) => ({ NOMBRE_REGION: 'Región de prueba larga', NOMBRE_COMUNA: `Comuna número ${i} con nombre largo`, CLIENTES_AFECTADOS: i }))
  const r = await enviar('/api/luz/interpretar', { serie: SERIE, porComuna: muchas })
  assert.equal(r.status, 200)
})

test('rechaza datos que no son de la SEC', async () => {
  for (const cuerpo of [{}, { serie: [], porComuna: [] }, { serie: [{ hola: 1 }], porComuna: [] }, { serie: SERIE, porComuna: [{ x: 1 }] }])
    assert.equal((await enviar('/api/luz/interpretar', cuerpo)).status, 400)
  assert.equal((await enviar('/api/luz/interpretar?cut=abc', { serie: SERIE, porComuna: POR_COMUNA })).status, 400)
})
