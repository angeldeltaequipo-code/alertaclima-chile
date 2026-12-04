import test from 'node:test'
import assert from 'node:assert/strict'
import { avisarComunaReporte } from '../services/avisos-vecinos.js'

test('avisa a los suscritos de la comuna con el conteo de vecinos y la categoría en palabras', async () => {
  const enviados = []
  const pool = {
    query: async (sql) => {
      if (/FROM comunas/.test(sql)) return { rows: [{ nombre: 'Yerbas Buenas' }] }
      if (/push_subscription_comunas/.test(sql)) return { rows: [{ id: 1, endpoint: 'e1', p256dh: 'p', auth: 'a' }, { id: 2, endpoint: 'e2', p256dh: 'p', auth: 'a' }] }
      return { rows: [] }
    },
  }
  const r = await avisarComunaReporte(pool, { id: 9, comuna_cut: '07408', categoria: 'humo', confirmaciones: 3, descripcion: 'Humo blanco en el cerro, lado norte' }, { enviar: async (s, m) => enviados.push(JSON.parse(m)) })
  assert.equal(r.enviadas, 2)
  assert.equal(enviados[0].titulo, '👀 3 vecinos confirman: humo o incendio en Yerbas Buenas')
  assert.match(enviados[0].url, /#reporte=9$/)
})
