// La memoria de ZUMI: junta todas las bases, agrega una entrada por cada comuna de Chile y responde.
// Se carga aparte (no pesa en el arranque de la app) y queda lista en memoria.
import REGIONES_DATOS from '../../data/comunas.json'
import { buscar, indexar, respuestaDe, sinTildes } from './motor'
import app from './app'
import emergencias from './emergencias'
import clima from './clima'
import chile, { REGIONES } from './chile'
import zumi from './zumi'
import mas from './mas'
import { describir, puntoDeComuna } from '../clima'

const CAPITAL = Object.fromEntries(REGIONES.map(([n, cap]) => [sinTildes(n), cap]))

// Una entrada por comuna: dónde queda y de qué región es.
const COMUNAS = REGIONES_DATOS.flatMap((r) =>
  r.comunas.map((c) => ({ ...c, region: r.etiqueta, capital: CAPITAL[sinTildes(r.nombre)] ?? CAPITAL[sinTildes(r.nombreOficial ?? '')] })),
)
const repetido = new Map()
for (const c of COMUNAS) {
  const k = sinTildes(c.nombre).replace(/^(la|el|los|las) /, '')
  repetido.set(k, (repetido.get(k) ?? 0) + 1)
}
const nombreUnico = (c) => (repetido.get(sinTildes(c.nombre).replace(/^(la|el|los|las) /, '')) > 1 && !/^(la|el|los|las) /i.test(c.nombre) ? `${c.nombre} ${String(c.region).replace(/^Región (de |del )?/i, '')}` : c.nombre)
const porComuna = COMUNAS.map((c) => [
  `en que region esta ${nombreUnico(c)}|donde queda ${nombreUnico(c)}|${nombreUnico(c)} de que region es|region de ${nombreUnico(c)}|ubicacion de ${nombreUnico(c)}`,
  () =>
    `${c.nombre} está en la ${c.region}${c.capital && sinTildes(c.capital) !== sinTildes(c.nombre) ? `, cuya capital es ${c.capital}` : c.capital ? ', y es su capital' : ''}. Si quieres, te cuento cómo está el clima allá: pregúntame cómo está el clima en ${c.nombre}.`,
  { tema: 'chile', estricta: true },
])

// Por región (desde los datos oficiales de comunas): número, cuántas comunas tiene y cuáles son.
const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI']
const nombreRegion = (r) => (sinTildes(r.nombre).includes('metropolitana') ? 'la Región Metropolitana' : `la ${String(r.etiqueta ?? `Región de ${r.nombre}`).replace(/^Región/, 'región')}`)
const lista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0])
const porRegionDatos = REGIONES_DATOS.flatMap((r) => [
  [
    `cuantas comunas tiene la region de ${r.nombre}|cuantas comunas hay en ${r.nombre}|numero de comunas de ${r.nombre}`,
    `${nombreRegion(r).charAt(0).toUpperCase()}${nombreRegion(r).slice(1)} tiene ${r.comunas.length} comunas.`,
    { tema: 'chile', estricta: true },
  ],
  [
    `que comunas tiene la region de ${r.nombre}|comunas de la region de ${r.nombre}|lista de comunas de ${r.nombre}`,
    `Las comunas de ${nombreRegion(r)} son: ${lista(r.comunas.map((c) => c.nombre))}.`,
    { tema: 'chile', estricta: true },
  ],
  ...(r.numero
    ? [[`que numero es la region de ${r.nombre}|numero de la region de ${r.nombre}|region de ${r.nombre} en numero romano`, `${nombreRegion(r).charAt(0).toUpperCase()}${nombreRegion(r).slice(1)} es la región ${r.numero}, la número ${ROMANOS.indexOf(r.numero)} en números romanos. Hoy se usa más su nombre que el número.`, { tema: 'chile', estricta: true }]]
    : []),
])

// Por comuna: a cuánto queda (en línea recta) de Santiago y de la capital de su región.
const kmEntre = ([la1, lo1], [la2, lo2]) => {
  const r = Math.PI / 180
  const a = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2
  return Math.round(12742 * Math.asin(Math.sqrt(a)))
}
const CENTROS = Object.fromEntries(COMUNAS.map((c) => [sinTildes(c.nombre), c.centro]))
const SANTIAGO = CENTROS.santiago
const porDistancia = COMUNAS.filter((c) => c.centro && sinTildes(c.nombre) !== 'santiago').map((c) => {
  const aSantiago = kmEntre(c.centro, SANTIAGO)
  const cap = c.capital && CENTROS[sinTildes(c.capital)]
  const aCapital = cap && sinTildes(c.capital) !== sinTildes(c.nombre) && sinTildes(c.capital) !== 'santiago' ? kmEntre(c.centro, cap) : null
  return [
    `a cuanto esta ${nombreUnico(c)} de santiago|distancia de ${nombreUnico(c)} a santiago|cuantos kilometros hay a ${nombreUnico(c)}|que tan lejos queda ${nombreUnico(c)}`,
    `${c.nombre} está a unos ${aSantiago} kilómetros de Santiago en línea recta${aCapital != null ? ` y a unos ${aCapital} de ${c.capital}, la capital de su región` : ''}. Por camino es más. Si me dices «llévame a ${c.nombre}», te muestro la ruta con el clima del viaje.`,
    { tema: 'chile', estricta: true },
  ]
})

export const TODAS = [...emergencias, ...app, ...clima, ...zumi, ...chile, ...mas, ...porComuna, ...porRegionDatos, ...porDistancia]
export const base = indexar(TODAS)

export const totalFrases = base.frases.length
export const totalRespuestas = TODAS.length

/** Respuesta de la memoria: { texto, puntaje, tema, frase } o null. */
export function deMemoria(pregunta, ctx = {}) {
  const [m] = buscar(base, pregunta, 1)
  if (!m) return null
  const e = TODAS[m.id]
  return { texto: respuestaDe(e, ctx), puntaje: m.puntaje, tema: e[2]?.tema ?? 'general', frase: m.frase }
}

/** Las mejores respuestas de la memoria para una pregunta (para dárselas a la IA como base verificada). */
export function candidatos(pregunta, n = 4) {
  return buscar(base, pregunta, n)
    .filter((m) => m.puntaje >= 0.35)
    .map((m) => ({ pregunta: m.frase, respuesta: String(respuestaDe(TODAS[m.id], {})), puntaje: Math.round(m.puntaje * 100) / 100 }))
}

/**
 * Decide qué hacer, con calibración: responder si está seguro; si duda entre dos respuestas
 * parecidas, preguntar «¿te refieres a…?» (un error seguro destruye la confianza; una pregunta no).
 */
export function decidir(pregunta, ctx = {}, { umbral = 0.7 } = {}) {
  const [a, b] = buscar(base, pregunta, 2)
  if (!a || a.puntaje < 0.55) return { tipo: 'nada' }
  const ea = TODAS[a.id]
  // En una emergencia o un problema de salud nadie tiene tiempo de reformular: ZUMI responde lo más probable
  // al tiro y deja la puerta abierta. La pregunta «¿te refieres a…?» queda para los temas sin apuro.
  const urgente = ['emergencias', 'salud'].includes(ea[2]?.tema)
  const duda = b && b.puntaje >= a.puntaje - (globalThis.__ZUMI_DUDA ?? 0.08) && a.puntaje < 0.9 && TODAS[b.id][1] !== ea[1]
  if (duda && urgente) {
    return { tipo: 'responder', puntaje: a.puntaje, frase: a.frase, tema: ea[2]?.tema ?? 'general', texto: `${respuestaDe(ea, ctx)} Si te referías a otra cosa, dímelo con otras palabras.` }
  }
  if (duda) {
    const bonito = (f) => f.charAt(0).toUpperCase() + f.slice(1)
    return { tipo: 'aclarar', puntaje: a.puntaje, opciones: [a.frase, b.frase], texto: `Quiero entenderte bien: ¿me preguntas «${bonito(a.frase)}» o «${bonito(b.frase)}»? Dímelo con otras palabras y te respondo al tiro.` }
  }
  return { tipo: a.puntaje >= umbral ? 'responder' : 'quizas', puntaje: a.puntaje, frase: a.frase, tema: ea[2]?.tema ?? 'general', texto: respuestaDe(ea, ctx) }
}

const SUGERIR = {
  emergencias: ['¿Qué hago si tiembla?', '¿Qué lleva la mochila de emergencia?', '¿Cuáles son los números de emergencia?'],
  salud: ['¿Qué hago con un golpe de calor?', '¿Cómo hago RCP?', '¿Qué es el hanta?'],
  clima: ['¿Va a llover mañana?', '¿Qué es la isoterma cero?', '¿Qué es el índice UV?'],
  chile: ['¿Cuál es la comida típica de Chile?', '¿Qué significa cachai?', '¿Qué visitar en Los Lagos?'],
  app: ['¿Cómo funciona el GPS familiar?', '¿Qué hace el botón SOS?', '¿Cuánto cuesta ZUMI+?'],
  zumi: ['¿Qué animal eres?', 'Cuéntame un dato curioso', '¿Sabes bailar cueca?'],
  vida: ['¿Qué ropa me pongo?', '¿Puedo tender la ropa?', '¿Cómo cuido mis plantas de la helada?'],
}

/**
 * Nunca «no sé»: si la pregunta se parece a algo que ZUMI conoce, lo ofrece; si no, propone temas.
 */
export function respaldo(pregunta, { nombre } = {}) {
  const opciones = buscar(base, pregunta, 3)
  const [m] = opciones
  if (m && m.puntaje >= 0.45) {
    const e = TODAS[m.id]
    return `${nombre ? `${nombre}, ` : ''}creo que me preguntas algo como «${m.frase}». Te cuento: ${respuestaDe(e, {})}`
  }
  const temas = Object.values(SUGERIR)
  const tres = [0, 1, 2].map((i) => temas[(Math.floor(Math.random() * temas.length) + i * 2) % temas.length][i])
  return `${nombre ? `Uy, ${nombre}` : 'Uy'}, esa pregunta me pilló volando, ¡pero aprendo todos los días! Te puedo ayudar con el clima de cualquier comuna de Chile, emergencias, primeros auxilios, la app o datos de Chile. Por ejemplo: ${tres.join(' ')}`
}

// ---- El clima de cualquier comuna de Chile, al momento ----
const NOMBRES = COMUNAS.map((c) => ({ c, n: sinTildes(c.nombre) })).sort((a, b) => b.n.length - a.n.length)
const PIDE_CLIMA = /\b(clima|tiempo|temperatura|grados|llov|lluv|llue|calor|frio|pronostico|viento|nieve|neva|como esta|como estara|hace)/

/** ¿Pregunta por el clima en otra comuna? Devuelve la comuna o null. */
export function comunaPedida(pregunta, { cualquiera = false } = {}) {
  const t = ` ${sinTildes(pregunta).replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ')} `
  if (!cualquiera && !PIDE_CLIMA.test(t)) return null
  for (const { c, n } of NOMBRES) {
    const i = t.indexOf(` ${n} `)
    if (i < 0) continue
    // el nombre tiene que venir después de «en», «de», «para» o «a» (así «Navidad» o «Primavera» sueltas no se confunden)
    const antes = t.slice(Math.max(0, i - 6), i)
    if (/\b(en|de|para|a|por|sobre)\s*$/.test(antes)) return c
  }
  return null
}

export async function climaDeComuna(c, pregunta) {
  // El mismo punto que usa la pantalla de esa comuna (el pueblo cabecera, no el centro geográfico), para
  // que ZUMI diga los mismos grados que muestra la app si la persona después abre esa comuna.
  const p = await puntoDeComuna(c).catch(() => ({ lat: c.centro[0], lng: c.centro[1] }))
  const lat = p.lat.toFixed(4)
  const lng = p.lng.toFixed(4)
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code&forecast_days=3&timezone=auto`
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error('sin clima')
  const d = await r.json()
  const t = sinTildes(pregunta)
  const k = /pasado manana/.test(t) ? 2 : /manana/.test(t) ? 1 : 0
  const g = (n) => `${Math.round(n)} grados`
  const dia = { max: d.daily.temperature_2m_max[k], min: d.daily.temperature_2m_min[k], mm: d.daily.precipitation_sum[k], prob: d.daily.precipitation_probability_max?.[k], codigo: d.daily.weather_code[k] }
  const cuando = k === 2 ? 'Pasado mañana' : k === 1 ? 'Mañana' : 'Hoy'
  const lluvia = dia.mm >= 1 ? `, con unos ${Math.round(dia.mm)} milímetros de lluvia` : dia.prob >= 40 ? `, con ${dia.prob} por ciento de probabilidad de lluvia` : ', sin lluvia importante'
  const ahora = k === 0 && d.current ? `En ${c.nombre} ahora hay ${g(d.current.temperature_2m)} y ${describir(d.current.weather_code).texto.toLowerCase()}. ` : `${cuando} en ${c.nombre}: `
  return `${ahora}${k === 0 ? 'Hoy' : ''}${k === 0 ? ' la' : 'la'} máxima será de ${g(dia.max)} y la mínima de ${g(dia.min)}${lluvia}.`.replace(/\s+/g, ' ')
}
