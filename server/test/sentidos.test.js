import test from 'node:test'
import assert from 'node:assert/strict'
import { validarVoto, votar } from '../services/sentidos.js'

test('validarVoto acepta texto o número y exige la instalación', () => {
  const v = validarVoto({ intensidad: 'fuerte', comuna: '07408' }, 'csn-2026-12-05-001', 'instalacion-abcdefgh')
  assert.equal(v.intensidad, 2)
  assert.equal(v.comuna, '07408')
  assert.equal(v.huella.length, 32)
  assert.throws(() => validarVoto({ intensidad: 5 }, 'csn-2', 'instalacion-abcdefgh'), /Intensidad/)
  assert.throws(() => validarVoto({ intensidad: 1 }, 'csn-2', ''), /identificador/)
})

test('votar guarda y devuelve el resumen con mi voto', async () => {
  const sqls = []
  const db = { query: async (q, p) => { sqls.push(q); return /SELECT COUNT/.test(q) ? { rows: [{ total: 12, sintieron: 10, fuerte: 3, sintieron_comuna: 4, mio: 2 }] } : { rows: [] } } }
  const r = await votar(db, { intensidad: 2, comuna: '07408' }, 'csn-1', 'instalacion-abcdefgh')
  assert.deepEqual(r, { total: 12, sintieron: 10, fuerte: 3, comuna: { cut: '07408', sintieron: 4 }, mio: 'fuerte' })
  assert.match(sqls[0], /ON CONFLICT \(sismo_id, huella\)/)
})
