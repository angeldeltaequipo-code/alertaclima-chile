// Las órdenes por voz: lo que debe abrir algo y lo que debe quedar como conversación.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entenderOrden } from '../src/services/ordenesVoz.js'

const tipo = (t) => entenderOrden(t)?.tipo ?? null

test('emergencias abren el SOS', () => {
  for (const t of ['SOS', 'auxilio', 'emergencia', 'estoy atrapado', 'llama a los bomberos', 'llama al 133', 'mi mamá se cayó, ayuda', 'mi papá no reacciona']) assert.equal(tipo(t), 'sos', t)
  assert.equal(entenderOrden('quedé atrapada').atrapado, true)
})

test('preguntas informativas no abren el SOS', () => {
  for (const t of ['cómo preparo una mochila de emergencia', 'números de emergencia', 'qué hago si alguien no respira', 'qué hago si tiembla', 'qué es un plan de emergencia']) assert.notEqual(tipo(t), 'sos', t)
})

test('rutas y lugares', () => {
  assert.deepEqual([tipo('Concordia 58 Linares'), entenderOrden('llévame a Concordia 58, Linares').destino], ['ruta', 'Concordia 58, Linares'])
  assert.equal(entenderOrden('farmacia cerca').destino, 'farmacia')
  assert.equal(tipo('quiero ir a Pucón'), 'ruta')
  for (const t of ['vamos a ver', 'quiero ir a dormir', 'ir al baño']) assert.equal(tipo(t), null, t)
})

test('pantallas y callar', () => {
  assert.equal(entenderOrden('¿Tembló?').vista, 'riesgos')
  assert.equal(entenderOrden('abre el radar').vista, 'radar')
  assert.equal(tipo('dónde está mi hijo'), 'familia')
  assert.equal(tipo('vamos a viajar'), 'viajar')
  for (const t of ['cállate', 'apágate', 'cállate zumi', 'silencio por favor']) assert.equal(tipo(t), 'callar', t)
})

test('el dictado se corrige antes de entender', async () => {
  const { corregirDictado } = await import('../src/services/dictado.js')
  assert.equal(corregirDictado('zumi va a llober'), 'zumi va a llover')
  assert.equal(corregirDictado('mijo ta en santiago'), 'mi hijo está en santiago')
  assert.equal(corregirDictado('ta helado'), 'está helado')
  assert.equal(tipo('sumi tenblo'), 'vista')
  assert.equal(tipo('mañana voy a viajar a viña'), null)
  assert.equal(tipo('qué significa alerta amarilla'), null)
  assert.equal(tipo('cómo activo las alertas'), null)
})

test('incendios: ver los focos de calor; los consejos siguen siendo conversación', () => {
  for (const t of ['hay incendios cerca', 'dónde hay incendios', 'muéstrame los focos de calor']) assert.equal(entenderOrden(t)?.focos, true, t)
  for (const t of ['qué hago si hay un incendio', 'se está quemando el cerro']) assert.notEqual(entenderOrden(t)?.focos, true, t)
})
