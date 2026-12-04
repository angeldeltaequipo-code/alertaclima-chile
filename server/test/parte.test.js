import test from 'node:test'
import assert from 'node:assert/strict'
import { redactarParte, describirCielo } from '../services/parte.js'

test('el parte se lee de corrido, con clima, alerta y cierre', () => {
  const t = redactarParte({
    comuna: 'Yerbas Buenas',
    fecha: new Date('2026-12-04T12:00:00Z'),
    hoy: { codigo: 1, max: 33.4, min: 12, lluvia: 10, viento: 20, uv: 9 },
    manana: { codigo: 61, max: 24, min: 11, lluvia: 70 },
    alertas: [{ nivel: 'amarilla', amenaza: 'Incendio forestal', instrucciones: 'Evite hacer fuego al aire libre.', sin_confirmar: false }],
  })
  assert.match(t, /^Buenos días, les habla ZUMI\. Este es el parte para Yerbas Buenas de este viernes 4 de diciembre\./)
  assert.match(t, /máxima de 33 grados y una mínima de 12/)
  assert.match(t, /Con este calor/)
  assert.match(t, /radiación es muy alto/)
  assert.match(t, /alerta amarilla de SENAPRED por incendio forestal para la comuna\. Evite hacer fuego/)
  assert.match(t, /Para mañana se espera un día con lluvia, entre 11 y 24 grados/)
  assert.match(t, /zumichile punto com/)
  assert.doesNotMatch(t, /predecir|salvar/)
})

test('sin alertas lo dice, y el cielo se describe en palabras', () => {
  const t = redactarParte({ comuna: 'Linares', hoy: { codigo: 0, max: 20, min: 5, lluvia: 0 }, alertas: [] })
  assert.match(t, /No hay alertas oficiales vigentes/)
  assert.equal(describirCielo(95), 'con tormenta eléctrica')
  assert.equal(describirCielo(3), 'nublado')
})
