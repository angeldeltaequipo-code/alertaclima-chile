import test from 'node:test'
import assert from 'node:assert/strict'
import { redactarBuenosDias, enviarBuenosDias } from '../services/buenos-dias.js'
import { horaChile } from '../services/heladas.js'

test('el saludo es corto, con clima, consejo y alerta', () => {
  const t = redactarBuenosDias({ comuna: 'Linares', hoy: { codigo: 61, max: 18.6, min: 9, lluvia: 70, viento: 20 }, alertas: [{ nivel: 'amarilla', amenaza: 'Lluvias intensas' }] })
  assert.equal(t, 'Linares: con lluvia, máxima 19° y mínima 9°. Lluvia probable (70 %): lleva paraguas. Ojo: alerta amarilla de SENAPRED por lluvias intensas.')
  assert.match(redactarBuenosDias({ comuna: 'Talca', hoy: null }), /no pude leer el pronóstico.*Sin alertas/)
})

test('fuera de las 7 no manda nada; a las 7 agrupa por comuna y marca enviados', async () => {
  let tarde = new Date()
  while (horaChile(tarde) !== 15) tarde = new Date(tarde.getTime() + 3600e3)
  assert.deepEqual(await enviarBuenosDias({ query: async () => ({ rows: [] }) }, { ahora: tarde }), { comunas: 0, enviados: 0 })
  let siete = new Date()
  while (horaChile(siete) !== 7) siete = new Date(siete.getTime() + 3600e3)
  const consultas = []
  const enviados = []
  const pool = {
    query: async (sql, params) => {
      consultas.push([sql, params])
      if (/FROM push_subscriptions s WHERE s.manana/.test(sql)) return { rows: [{ id: 1, endpoint: 'e1', p256dh: 'p', auth: 'a', cut: '07408' }, { id: 2, endpoint: 'e2', p256dh: 'p', auth: 'a', cut: '07408' }] }
      if (/FROM comunas WHERE cut/.test(sql)) return { rows: [{ nombre: 'Yerbas Buenas', region_nombre: 'Maule', lat: -35.75, lng: -71.58 }] }
      return { rows: [] }
    },
  }
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(siete)
  const fetchFn = async () => ({ ok: true, json: async () => ({ hourly: { time: [`${dia}T14:00`], temperature_2m: [27], weather_code: [1], precipitation_probability: [5], wind_gusts_10m: [20] } }) })
  const r = await enviarBuenosDias(pool, { fetchFn, enviar: async (s, m) => enviados.push(JSON.parse(m)), ahora: siete })
  assert.equal(r.comunas, 1)
  assert.equal(r.enviados, 2)
  assert.match(enviados[0].cuerpo, /^Yerbas Buenas: parcialmente nublado, máxima 27° y mínima 27°/)
  assert.ok(consultas.some(([q]) => /SET manana_enviado/.test(q)))
})
