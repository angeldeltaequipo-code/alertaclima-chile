import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { zumiRouter } from '../routes/zumi.js'

test('reportar respuesta de la IA: guarda el reporte y rechaza los incompletos', async () => {
  const guardados = []
  const app = express()
  app.use(express.json())
  app.use('/api/zumi', zumiRouter({ guardarReporte: async (r) => guardados.push(r) }))
  const srv = app.listen(0)
  const url = `http://127.0.0.1:${srv.address().port}/api/zumi/reportar`
  try {
    const ok = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-zumi-instalacion': 'abc12345' },
      body: JSON.stringify({ pregunta: '¿Llueve?', respuesta: 'Respuesta fea' }),
    })
    assert.equal(ok.status, 201)
    assert.deepEqual(guardados, [{ pregunta: '¿Llueve?', respuesta: 'Respuesta fea', motivo: 'ofensiva', huella: 'abc12345' }])
    const malo = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pregunta: 'x' }) })
    assert.equal(malo.status, 400)
    const motivo = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pregunta: 'x', respuesta: 'y', motivo: 'spam' }) })
    assert.equal(motivo.status, 400)
    assert.equal(guardados.length, 1)
  } finally {
    srv.close()
  }
})
