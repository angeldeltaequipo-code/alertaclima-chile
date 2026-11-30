import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { calleRouter } from '../routes/calle.js'

async function servidor(fetchFn) {
  const app = express()
  app.use('/api/calle', calleRouter({ fetchFn }))
  const s = app.listen(0)
  await new Promise((r) => s.once('listening', r))
  return { s, url: `http://127.0.0.1:${s.address().port}/api/calle/expandir` }
}

test('sigue la redirección de un link corto de Google Maps', async () => {
  const fetchFn = async (u) =>
    String(u).includes('maps.app.goo.gl')
      ? new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/X/@-35.85,-71.59,17z' } })
      : new Response('ok', { status: 200 })
  const { s, url } = await servidor(fetchFn)
  const r = await fetch(`${url}?u=${encodeURIComponent('https://maps.app.goo.gl/abc')}`).then((x) => x.json())
  s.close()
  assert.match(r.url, /@-35\.85,-71\.59/)
})

test('rechaza links que no son de mapas', async () => {
  const { s, url } = await servidor(async () => new Response('x'))
  const r = await fetch(`${url}?u=${encodeURIComponent('https://example.com/x')}`)
  s.close()
  assert.equal(r.status, 400)
})
