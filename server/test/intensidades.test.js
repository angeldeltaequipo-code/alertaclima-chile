import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cutDeComuna, interpretarEvento, interpretarIntensidades, descargarEventosSismo } from '../services/intensidades.js'

const CONTENIDO = `<p>Un sismo de menor intensidad se percibió a las 08:08 horas en las regiones de La Araucanía y Los Ríos. Las intensidades en escala de Mercalli son:</p>
<p><strong>Región: La Araucanía</strong></p>
<table><tr><td>Carahue:</td><td>IV</td></tr><tr><td>Nueva Imperial:</td><td>IV</td></tr><tr><td>Saavedra:</td><td>IV</td></tr><tr><td>Toltén:</td><td>IV</td></tr><tr><td>Cholchol :</td><td>III</td></tr><tr><td>Villarrica:</td><td>III</td></tr><tr><td>Pucón:</td><td>II</td></tr></table>
<p><strong>Región: Los Ríos</strong></p>
<table><tr><td>Mariquina :</td><td>IV</td></tr><tr><td>Mehuín:</td><td>IV</td></tr><tr><td>Valdivia :</td><td>III</td></tr></table>
<p>El Sistema Nacional de Prevención y Respuesta ante Desastres continúa evaluando afectación a personas.</p>
<p>El Centro Sismológico Nacional indica que la magnitud del sismo fue 4.7 localizado a 29 Kms al Noroeste de Toltén</p>`

test('intensidades: reconoce comunas con nombres como los escribe SENAPRED', () => {
  assert.equal(cutDeComuna('Toltén'), '09118')
  assert.equal(cutDeComuna('Saavedra'), '09116')
  assert.equal(cutDeComuna('Cholchol '), '09121') // Chol Chol
  assert.equal(cutDeComuna('Valdivia'), '14101')
  assert.equal(cutDeComuna('Mehuín'), '14106') // localidad de Mariquina
  assert.equal(cutDeComuna('Nowhere'), null)
})

test('intensidades: del contenido salen las comunas con su grado Mercalli', () => {
  const { comunas, sinReconocer } = interpretarIntensidades(CONTENIDO)
  assert.equal(comunas['09118'].mercalli, 4)
  assert.equal(comunas['09121'].mercalli, 3)
  assert.equal(comunas['09115'].mercalli, 2) // Pucón
  assert.equal(comunas['14101'].mercalli, 3)
  assert.deepEqual(sinReconocer, [])
  assert.equal(Object.keys(comunas).length, 9)
})

test('intensidades: el evento completo trae magnitud, lugar, hora y máximo', () => {
  const s = interpretarEvento({ id: 'x1', titulo: 'Sismo de menor intensidad en las regiones de La Araucanía y Los Ríos', contenido: CONTENIDO, fechaHora: '2026-12-09T11:24:00.000Z', urlAccess: 'sismo-x' })
  assert.equal(s.magnitud, 4.7)
  assert.equal(s.lugar, '29 km al Noroeste de Toltén')
  assert.equal(s.horaSismo, '08:08')
  assert.equal(s.maximo, 4)
  assert.equal(s.url, 'https://senapred.cl/evento/sismo-x')
  assert.equal(interpretarEvento({ titulo: 'Incendio forestal en Quilpué', contenido: 'x' }), null)
})

test('intensidades: la descarga filtra por días y deja una publicación por cadena', async () => {
  const fetchFn = async (u, o) => {
    if (/cognito/.test(String(u))) return { ok: true, json: async () => ({ IdentityId: 'id', Credentials: { AccessKeyId: 'a', SecretKey: 's', SessionToken: 't', Expiration: Date.now() / 1000 + 3600 } }) }
    const viejo = new Date(Date.now() - 10 * 864e5).toISOString()
    const hoy = new Date().toISOString()
    return { ok: true, status: 200, json: async () => ({ data: { eventosByDate: { items: [
      { id: 'b', parentId: 'a', titulo: 'Sismo de menor intensidad en la Región de Los Ríos', contenido: CONTENIDO, fechaHora: hoy },
      { id: 'a', parentId: null, titulo: 'Sismo de menor intensidad en la Región de Los Ríos', contenido: CONTENIDO, fechaHora: hoy },
      { id: 'c', parentId: null, titulo: 'Sismo de mediana intensidad en la Región de Coquimbo', contenido: CONTENIDO, fechaHora: viejo },
      { id: 'd', parentId: null, titulo: 'Incendio en Viña', contenido: CONTENIDO, fechaHora: hoy },
    ] } } }) }
  }
  const l = await descargarEventosSismo({ fetchFn })
  assert.equal(l.length, 1)
  assert.equal(l[0].id, 'senapred-b')
})
