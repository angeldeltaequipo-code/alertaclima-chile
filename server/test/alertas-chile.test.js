import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { alertasRouter } from '../routes/alertas.js'
import { _cargarAlertasDePrueba, COMUNAS } from '../services/senapred.js'

const linares = COMUNAS.find((c) => c.nombre === 'Linares')
const talca = COMUNAS.find((c) => c.nombre === 'Talca')
_cargarAlertasDePrueba([
  { id: 'senapred-1', nivel: 'amarilla', amenaza: 'Evento meteorológico', titulo: 'Alerta Amarilla para la Región del Maule por evento meteorológico', descripcion: 'x'.repeat(900), comunas: [linares.cut, talca.cut], origen: 'senapred', vigente_desde: new Date().toISOString() },
])
const app = express()
app.use('/api/alertas', alertasRouter())
const srv = app.listen(0)
after(() => srv.close())

test('entrega las alertas de todo Chile con sus regiones, sin la lista de comunas', async () => {
  const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/alertas/chile`)
  assert.equal(r.status, 200)
  assert.match(r.headers.get('cache-control'), /max-age=300/)
  const { alertas } = await r.json()
  assert.equal(alertas.length, 1)
  assert.equal(alertas[0].nComunas, 2)
  assert.equal(alertas[0].comunas, undefined)
  assert.equal(alertas[0].regiones.length, 1)
  assert.match(alertas[0].regiones[0], /Maule/)
  assert.ok(alertas[0].descripcion.length <= 400)
})
