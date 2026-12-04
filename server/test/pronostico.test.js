import test from 'node:test'
import assert from 'node:assert/strict'
import { pronosticoPunto, resumirDia, codigoMetNo } from '../services/pronostico.js'

test('si Open-Meteo responde 429, usa met.no y normaliza las horas', async () => {
  const llamadas = []
  const fetchFn = async (u, o) => {
    llamadas.push(u)
    if (/open-meteo/.test(u)) return { ok: false, status: 429 }
    assert.match(o.headers['User-Agent'], /zumichile/)
    return { ok: true, json: async () => ({ properties: { timeseries: [
      { time: '2026-12-05T06:00:00Z', data: { instant: { details: { air_temperature: -1.5, wind_speed: 2 } }, next_1_hours: { summary: { symbol_code: 'clearsky_night' }, details: { precipitation_amount: 0 } } } },
      { time: '2026-12-05T17:00:00Z', data: { instant: { details: { air_temperature: 24 } }, next_1_hours: { summary: { symbol_code: 'rainshowers_day' }, details: { precipitation_amount: 1.2 } } } },
    ] } }) }
  }
  const p = await pronosticoPunto(-35.75, -71.58, fetchFn)
  assert.equal(p.fuente, 'met.no')
  assert.equal(llamadas.length, 2)
  assert.equal(p.horas[0].t, '2026-12-05T03:00') // 06:00 UTC = 03:00 en Chile (verano)
  assert.equal(p.horas[0].codigo, 0)
  assert.equal(p.horas[1].codigo, 80)
  assert.equal(p.horas[1].lluvia, 80)
  const d = resumirDia(p.horas, '2026-12-05')
  assert.equal(d.max, 24)
  assert.equal(d.min, -1.5)
  assert.equal(d.codigo, 80)
})

test('códigos de met.no y fallo de ambas fuentes', async () => {
  assert.equal(codigoMetNo('heavyrain_showers'), 65)
  assert.equal(codigoMetNo('fog'), 45)
  await assert.rejects(() => pronosticoPunto(-33, -70, async () => ({ ok: false, status: 500 })), /open-meteo 500 · met.no 500/)
})
