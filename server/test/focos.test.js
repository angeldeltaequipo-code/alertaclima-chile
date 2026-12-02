import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agrupar, creaFocos, leerCsv } from '../services/focos.js'

const CSV = `latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight
-33.05,-71.50,330.1,0.4,0.4,2026-12-01,1812,N20,nominal,2.0NRT,295,12.5,D
-33.0502,-71.5001,331.0,0.4,0.4,2026-12-01,1855,N21,high,2.0NRT,296,20.1,D
-22.5,-48.8,304,0.5,0.4,2026-12-01,0414,N20,nominal,2.0NRT,286,2.5,N
-37.2,-72.6,320,0.4,0.4,2026-12-01,0530,N20,low,2.0NRT,290,1.1,N`

test('lee el CSV de la NASA: solo Chile y sin confianza baja', () => {
  const f = leerCsv(CSV)
  assert.equal(f.length, 2)
  assert.equal(f[0].hora, Date.parse('2026-12-01T18:12:00Z'))
  assert.equal(f[1].confianza, 'alta')
})

test('el mismo fuego visto por dos satélites cuenta una vez, con su mayor potencia', () => {
  const g = agrupar(leerCsv(CSV))
  assert.equal(g.length, 1)
  assert.equal(g[0].frp, 20.1)
  assert.equal(g[0].confianza, 'alta')
})

test('sin base de datos igual responde; con datos viejos no espera la descarga', async () => {
  let llamadas = 0
  const fetcher = async () => (llamadas++, { ok: true, text: async () => CSV })
  const t = 1000
  const f = creaFocos({ fetcher, ahora: () => t })
  const a = await f.obtener()
  assert.equal(a.focos.length, 1)
  assert.equal(llamadas, 2)
  await f.obtener()
  assert.equal(llamadas, 2) // todavía fresco
})
