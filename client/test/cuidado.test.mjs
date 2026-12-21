import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cargar, cumplir, disponible, estadoInicial, MISIONES, nivelDe, pendientesHoy, preguntaDelDia } from '../src/services/cuidado.js'

const H = 3600e3
const t0 = new Date(2026, 11, 20, 10).getTime()

test('cumplir una misión da XP y no se repite el mismo día', () => {
  const e = estadoInicial(t0)
  const r = cumplir(e, 'simulacro', t0)
  assert.equal(r.ganado.xp, 35)
  assert.equal(r.estado.xp, 35)
  assert.deepEqual(r.ganado.medallas, ['primer-simulacro'])
  assert.equal(cumplir(r.estado, 'simulacro', t0 + H), null)
  assert.ok(cumplir(r.estado, 'simulacro', t0 + 24 * H))
})

test('la racha cuenta días seguidos y entrega medallas', () => {
  let e = estadoInicial(t0)
  for (let d = 0; d < 3; d++) e = cumplir(e, 'saludar', t0 + d * 24 * H).estado
  assert.equal(e.racha, 3)
  assert.ok(e.medallas.includes('racha-3'))
  e = cumplir(e, 'saludar', t0 + 5 * 24 * H).estado // se saltó días: vuelve a 1, sin castigo
  assert.equal(e.racha, 1)
})

test('subir de nivel', () => {
  assert.equal(nivelDe(0).titulo, 'Cachorro')
  assert.equal(nivelDe(60).numero, 2)
  let e = { ...estadoInicial(t0), xp: 50 }
  const r = cumplir(e, 'quiz', t0, { acerto: true })
  assert.equal(r.ganado.subioNivel, true)
  assert.equal(r.ganado.nivel.titulo, 'Aprendiz')
})

test('ZUMI nunca se enferma: tras días sin venir solo baja hasta 40', () => {
  const e = cargar(t0 + 30 * 24 * H, { ...estadoInicial(t0), energia: 90, animo: 90 })
  assert.equal(e.energia, 40)
  assert.equal(e.animo, 40)
  assert.equal(e.volviste, true)
})

test('misiones semanales y de una vez', () => {
  let e = cumplir(estadoInicial(t0), 'mochila', t0, { completa: true }).estado
  const mochila = MISIONES.find((m) => m.id === 'mochila')
  assert.equal(disponible(e, mochila, t0 + 3 * 24 * H), false)
  assert.equal(disponible(e, mochila, t0 + 7 * 24 * H), true)
  e = cumplir(e, 'familia', t0).estado
  assert.equal(disponible(e, MISIONES.find((m) => m.id === 'familia'), t0 + 100 * 24 * H), false)
  assert.equal(pendientesHoy(estadoInicial(t0), t0), MISIONES.filter((m) => !m.clima).length)
})

test('la pregunta del día cambia de un día a otro y es la misma durante el día', () => {
  assert.equal(preguntaDelDia(t0), preguntaDelDia(t0 + 5 * H))
  assert.notEqual(preguntaDelDia(t0).p, preguntaDelDia(t0 + 24 * H).p)
})

import { abrirCofre, climaDelDia, cofre, misionesDeHoy } from '../src/services/cuidado.js'

test('las misiones del clima aparecen solo cuando el pronóstico las pide', () => {
  const c = climaDelDia({ ahora: { temperatura: 12 }, horas: [{ temperatura: 10, lluvia: 2 }] })
  assert.equal(c.lluvia, true)
  assert.ok(misionesDeHoy(c).some((m) => m.id === 'lluvia'))
  assert.ok(!misionesDeHoy({}).some((m) => m.id === 'lluvia' || m.id === 'frio'))
  assert.equal(climaDelDia({ ahora: { temperatura: 31 }, horas: [] }).calor, true)
})

test('el cofre se abre al cumplir todas las diarias, una vez al día', () => {
  let e = estadoInicial(t0)
  assert.equal(cofre(e, t0).listo, false)
  for (const id of ['saludar', 'simulacro', 'quiz', 'agua']) e = cumplir(e, id, t0).estado
  assert.equal(cofre(e, t0).listo, true)
  const r = abrirCofre(e, t0)
  assert.ok(r.ganado.xp >= 30)
  assert.equal(abrirCofre(r.estado, t0), null)
})

import { desafio, desafioDe, reclamarDesafio, semanaDe } from '../src/services/cuidado.js'

test('el desafío de la semana suma con su misión y se reclama una vez', () => {
  // busca un día cuya semana tenga el desafío de simulacros
  let t = t0
  while (desafioDe(t).id !== 'simulacros') t += 7 * 24 * H
  const lunes = t - ((new Date(t).getDay() + 6) % 7) * 24 * H
  let e = estadoInicial(lunes)
  for (let d = 0; d < 3; d++) e = cumplir(e, 'simulacro', lunes + d * 24 * H).estado
  assert.equal(desafio(e, lunes + 2 * 24 * H).listo, true)
  const r = reclamarDesafio(e, lunes + 2 * 24 * H)
  assert.equal(r.ganado.xp, 80)
  assert.ok(r.estado.medallas.includes('semanal'))
  assert.equal(reclamarDesafio(r.estado, lunes + 2 * 24 * H), null)
  // la semana siguiente parte de cero
  assert.equal(desafio(r.estado, lunes + 7 * 24 * H).cuenta, 0)
  assert.equal(semanaDe(lunes) + 1, semanaDe(lunes + 7 * 24 * H))
})
