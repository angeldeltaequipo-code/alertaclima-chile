import { test } from 'node:test'
import assert from 'node:assert/strict'
import { elegirDatos, oraciones } from '../services/lugar.js'

const PICHILEMU = `Pichilemu (del mapudungun: pichilemu ‘bosque pequeño’) es una ciudad y comuna de la zona central de Chile, en la región de O'Higgins. Es la capital de la provincia Cardenal Caro.
Integra junto con las comunas de Placilla, Nancagua y Chépica el distrito electoral N.° 16 y pertenece a la 8.ª circunscripción senatorial.
La playa de Pichilemu es una zona de práctica de surf, por lo que Pichilemu es conocida como la «capital chilena del surf».


Historia
Tanto el parque como el ahora centro cultural fueron declarados Monumentos Nacionales en 1988.
Playa Principal o Terrazas: es la más cercana al centro del pueblo, ubicada frente al parque Ross; cuenta con baños.`

const CASTRO = `Castro es una comuna y ciudad de Chile, capital de la provincia de Chiloé.
Toponimia
Se cree que su nombre procede del idioma chono y que significa "cerro pequeño".
Su iglesia fue declarada Monumento Nacional el 27 de julio de 1984 y Patrimonio de la Humanidad en diciembre de 2000.
La comuna presenta según la clasificación climática de Köppen clima oceánico templado y lluvioso todo el año.`

test('los títulos de sección no se pegan a la frase siguiente', () => {
  assert.ok(!oraciones(PICHILEMU).some((o) => o.startsWith('Historia')))
})

test('elige historia, nombre y cultura; descarta lo administrativo, lo suelto y las listas', () => {
  const d = elegirDatos(PICHILEMU, 'Pichilemu')
  assert.ok(d.some((x) => x.startsWith('Pichilemu, que en mapudungun significa «bosque pequeño», es una ciudad')))
  assert.ok(d.some((x) => /capital chilena del surf/.test(x)))
  assert.ok(!d.some((x) => /distrito electoral|^Tanto|Terrazas:/.test(x)))
})

test('«su nombre» dice de quién es y no entra el clima de Köppen', () => {
  const d = elegirDatos(CASTRO, 'Castro')
  assert.ok(d.includes('Se cree que el nombre de Castro procede del idioma chono y que significa "cerro pequeño".'))
  assert.ok(!d.some((x) => /Köppen/.test(x)))
})

test('no entra nada desde «Enlaces externos» (links rotos, Biblioteca del Congreso)', () => {
  const t = `Yerbas Buenas fue declarada Zona Típica en 1987 por su patrimonio colonial.\n\nEnlaces externos\nIndicadores comunales de Yerbas Buenas en la Biblioteca del Congreso Nacional de Chile (enlace roto disponible en Internet Archive).`
  const d = elegirDatos(t, 'Yerbas Buenas')
  assert.equal(d.length, 1)
  assert.ok(!d.some((x) => /Biblioteca|enlace/.test(x)))
})
