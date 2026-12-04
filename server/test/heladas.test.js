import test from 'node:test'
import assert from 'node:assert/strict'
import { pronosticoNoche, validarPredio, revisarHeladas, horaChile } from '../services/heladas.js'

const respuesta = (hourly, actual) => ({ ok: true, json: async () => ({ current: { temperature_2m: actual }, hourly }) })

test('validarPredio exige Chile, umbral acotado y endpoint', () => {
  const p = validarPredio({ lat: -35.75, lng: -71.58, umbral: '0', nombre: '  Parcela  La Esperanza ', endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefghijklmnop' })
  assert.equal(p.umbral, 0)
  assert.equal(p.nombre, 'Parcela La Esperanza')
  assert.throws(() => validarPredio({ lat: 40, lng: -3, endpoint: 'x'.repeat(30) }), /Chile/)
  assert.throws(() => validarPredio({ lat: -35, lng: -71, endpoint: '' }), /activa los avisos/)
  assert.equal(validarPredio({ lat: -35, lng: -71, umbral: 99, endpoint: 'x'.repeat(30) }).umbral, 1)
})

test('pronosticoNoche toma la mínima entre las 0 y las 9 del día siguiente', async () => {
  const manana = new Date(Date.now() + 86400e3)
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(manana)
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date())
  const time = [`${hoy}T22:00`, `${dia}T03:00`, `${dia}T06:00`, `${dia}T12:00`]
  const temperature_2m = [-4, 2, -1.5, 15]
  const pr = await pronosticoNoche(-35.7, -71.6, async () => respuesta({ time, temperature_2m }, 5))
  assert.equal(pr.minima, -1.5)
  assert.equal(pr.hora, '06:00')
  assert.equal(pr.actual, 5)
})

test('revisarHeladas avisa de noche si la mínima baja del umbral y no repite el mismo día', async () => {
  const enviados = []
  const filas = [{ id: 7, nombre: 'Parcela', lat: -35.7, lng: -71.6, umbral: 1, sid: 3, endpoint: 'e', p256dh: 'p', auth: 'a' }]
  const consultas = []
  const pool = { query: async (sql, params) => { consultas.push(sql); return { rows: /SELECT p.id/.test(sql) ? filas : [] } } }
  const manana = new Date(Date.now() + 86400e3)
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(manana)
  const fetchFn = async () => respuesta({ time: [`${dia}T05:00`], temperature_2m: [-2] }, 6)
  // una hora de la noche en Chile: construimos un instante cuya hora chilena sea 20
  let ahora = new Date()
  while (horaChile(ahora) !== 20) ahora = new Date(ahora.getTime() + 3600e3)
  const r = await revisarHeladas(pool, { fetchFn, enviar: async (s, m) => enviados.push(JSON.parse(m)), ahora })
  assert.equal(r.avisos, 1)
  assert.match(enviados[0].titulo, /Helada esta noche en Parcela/)
  assert.match(enviados[0].cuerpo, /-2°/)
  assert.ok(consultas.some((q) => /UPDATE predios_helada SET aviso_noche/.test(q)))
  // fuera de horario no hace nada
  let tarde = new Date()
  while (horaChile(tarde) !== 15) tarde = new Date(tarde.getTime() + 3600e3)
  assert.deepEqual(await revisarHeladas(pool, { fetchFn, ahora: tarde }), { revisados: 0, avisos: 0 })
})
