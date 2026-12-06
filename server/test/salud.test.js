import { test } from 'node:test'
import assert from 'node:assert/strict'

// Este archivo corre en su propio proceso: apuntamos a una base inexistente ANTES de importar la app.
process.env.DATABASE_URL = 'postgres://nadie:nada@127.0.0.1:1/nada'
const { crearApp } = await import('../app.js')

// Sin base de datos disponible, /api/salud responde 200 "degradado" (el servidor sigue vivo; Render no lo da por caído).
test('salud responde aunque la base de datos no esté', async () => {
  const app = crearApp()
  const srv = app.listen(0)
  try {
    const { port } = srv.address()
    const r = await fetch(`http://127.0.0.1:${port}/api/salud`)
    const cuerpo = await r.json()
    assert.equal(r.status, 200)
    assert.equal(cuerpo.estado, 'degradado')
    // sin clave de administración no se revela nada de la infraestructura
    assert.equal(cuerpo.baseDeDatos, undefined)
    assert.equal(cuerpo.hostBase, undefined)
    assert.equal(cuerpo.red, undefined)
    // con la clave, sí llega el detalle
    process.env.ADMIN_TOKEN = 'x'.repeat(40)
    const r2 = await fetch(`http://127.0.0.1:${port}/api/salud`, { headers: { authorization: `Bearer ${'x'.repeat(40)}` } })
    const c2 = await r2.json()
    assert.equal(c2.baseDeDatos.ok, false)
    assert.equal(typeof c2.hostBase, 'string')
    const r3 = await fetch(`http://127.0.0.1:${port}/api/salud`, { headers: { authorization: 'Bearer equivocada'.padEnd(47, 'y') } })
    assert.equal((await r3.json()).baseDeDatos, undefined)
    delete process.env.ADMIN_TOKEN
  } finally {
    srv.close()
  }
})

test('rutas desconocidas de la API devuelven 404 en español', async () => {
  const app = crearApp()
  const srv = app.listen(0)
  try {
    const { port } = srv.address()
    const r = await fetch(`http://127.0.0.1:${port}/api/no-existe`)
    assert.equal(r.status, 404)
    assert.equal((await r.json()).error, 'Ruta no encontrada')
  } finally {
    srv.close()
  }
})
