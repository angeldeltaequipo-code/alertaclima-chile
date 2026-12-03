// «Lo más cercano»: cajeros, bencineras, farmacias… alrededor de una persona, desde OpenStreetMap.
// Se consulta desde el servidor (Overpass rechaza o deja colgados muchos pedidos que salen directo del
// teléfono), se prueba en varios servidores a la vez y se guarda un rato por zona.
import { ErrorValidacion } from './reportes.js'
import { CABECERAS, SERVIDORES } from './evacuacion.js'

// tipo → partes de la consulta (solo estas: el teléfono nunca manda filtros libres)
export const TIPOS = {
  cajero: { nombre: 'Cajero', partes: ['[amenity=atm]', '[atm=yes]', '[amenity=bank]', '["name"~"caja ?vecina|servi ?estado|cajero",i]'] },
  banco: { nombre: 'Banco', partes: ['[amenity=bank]'] },
  bencinera: { nombre: 'Bencinera', partes: ['[amenity=fuel]'] },
  farmacia: { nombre: 'Farmacia', partes: ['[amenity=pharmacy]', '[shop=chemist]["dispensing"="yes"]'] },
  hospital: { nombre: 'Hospital', partes: ['[amenity=hospital]'] },
  clinica: { nombre: 'Clínica', partes: ['[amenity=clinic]'] },
  consultorio: { nombre: 'Consultorio', partes: ['[amenity=clinic]', '[amenity=doctors]', '[healthcare=centre]'] },
  supermercado: { nombre: 'Supermercado', partes: ['[shop=supermarket]', '[shop=convenience]'] },
  carabineros: { nombre: 'Carabineros', partes: ['[amenity=police]'] },
  bomberos: { nombre: 'Bomberos', partes: ['[amenity=fire_station]'] },
  colegio: { nombre: 'Colegio', partes: ['[amenity=school]'] },
  restaurante: { nombre: 'Restaurante', partes: ['[amenity=restaurant]', '[amenity=fast_food]'] },
  cafe: { nombre: 'Café', partes: ['[amenity=cafe]'] },
  alojamiento: { nombre: 'Alojamiento', partes: ['[tourism=hotel]', '[tourism=hostel]', '[tourism=guest_house]', '[tourism=motel]'] },
  estacionamiento: { nombre: 'Estacionamiento', partes: ['[amenity=parking]'] },
  ferreteria: { nombre: 'Ferretería', partes: ['[shop=hardware]', '[shop=doityourself]'] },
  panaderia: { nombre: 'Panadería', partes: ['[shop=bakery]'] },
  veterinaria: { nombre: 'Veterinaria', partes: ['[amenity=veterinary]'] },
  bano: { nombre: 'Baño', partes: ['[amenity=toilets]'] },
}

const ETIQUETA = { atm: 'Cajero', bank: 'Banco', fuel: 'Bencinera', pharmacy: 'Farmacia', hospital: 'Hospital', clinic: 'Centro de salud', doctors: 'Consulta médica', police: 'Carabineros', fire_station: 'Bomberos', supermarket: 'Supermercado', convenience: 'Almacén' }

export const metros = (a, b) => {
  const r = (x) => (x * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

export function consulta(tipo, { lat, lng }, radio) {
  const t = TIPOS[tipo]
  const zona = `(around:${radio},${lat.toFixed(5)},${lng.toFixed(5)})`
  return `[out:json][timeout:10];(${t.partes.map((p) => `nwr${zona}${p};`).join('')});out center tags 300;`
}

/** Elementos de Overpass → lugares ordenados por distancia (el más cercano primero). */
export function interpretar(d, tipo, punto, max = 10) {
  const t = TIPOS[tipo]
  const vistos = new Set()
  const lista = []
  for (const e of d.elements ?? []) {
    const lat = e.lat ?? e.center?.lat
    const lng = e.lon ?? e.center?.lon
    if (lat == null || lng == null || vistos.has(`${e.type}${e.id}`)) continue
    vistos.add(`${e.type}${e.id}`)
    const g = e.tags ?? {}
    let clase = ETIQUETA[g.amenity] ?? ETIQUETA[g.shop] ?? t.nombre
    if (tipo === 'cajero') clase = g.amenity === 'atm' ? 'Cajero' : /caja ?vecina/i.test(g.name ?? '') ? 'CajaVecina' : g.amenity === 'bank' ? 'Banco (con cajero)' : 'Cajero'
    const dir = [g['addr:street'], g['addr:housenumber']].filter(Boolean).join(' ')
    const nombre = g.name || g.brand || g.operator || clase
    lista.push({ id: `n-${e.type}${e.id}`, nombre, clase, dir, lat: +lat.toFixed(6), lng: +lng.toFixed(6), m: Math.round(metros(punto, { lat, lng })) })
  }
  // un cajero «de verdad» le gana a un banco a la misma distancia (±150 m)
  const peso = (x) => x.m + (tipo === 'cajero' && x.clase !== 'Cajero' ? 150 : 0)
  return lista.sort((a, b) => peso(a) - peso(b)).slice(0, max)
}

const cache = new Map() // `${tipo}|${zona}` -> { hasta, lugares }
const CACHE_MS = 6 * 3600e3

export async function lugaresCercanos({ tipo, lat, lng }, { fetchFn = fetch } = {}) {
  if (!TIPOS[tipo]) throw new ErrorValidacion('Tipo de lugar desconocido')
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -57 || lat > -17 || lng < -110 || lng > -66) throw new ErrorValidacion('Ubicación inválida')
  const punto = { lat, lng }
  // zonas de ~500 m: vecinos comparten caché y la distancia se recalcula para cada uno
  const zona = `${(Math.round(lat / 0.005) * 0.005).toFixed(3)},${(Math.round(lng / 0.005) * 0.005).toFixed(3)}`
  const clave = `${tipo}|${zona}`
  const c = cache.get(clave)
  if (c && Date.now() < c.hasta) return conDistancia(c.lugares, punto)
  // Primero cerca (4 km); si hay pocos, se abre a 25 km (pueblos chicos, campo).
  let lugares = []
  for (const radio of [4000, 25000]) {
    const d = await primeraRespuesta(consulta(tipo, punto, radio), fetchFn)
    lugares = interpretar(d, tipo, punto, 15)
    if (lugares.length >= 3) break
  }
  cache.set(clave, { hasta: Date.now() + CACHE_MS, lugares })
  if (cache.size > 2000) cache.delete(cache.keys().next().value)
  return conDistancia(lugares, punto)
}

const conDistancia = (lugares, punto) =>
  lugares
    .map((x) => ({ ...x, m: Math.round(metros(punto, x)) }))
    .sort((a, b) => a.m - b.m)
    .slice(0, 10)

async function primeraRespuesta(q, fetchFn) {
  const control = new AbortController()
  const pedir = async (url) => {
    const r = await fetchFn(url, { method: 'POST', headers: CABECERAS, body: 'data=' + encodeURIComponent(q), signal: AbortSignal.any([control.signal, AbortSignal.timeout(11000)]) })
    if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`)
    const d = await r.json()
    if (d.remark && /error|timed out/i.test(d.remark) && !d.elements?.length) throw new Error(String(d.remark).slice(0, 80))
    return d
  }
  try {
    const d = await Promise.any(SERVIDORES.map(pedir))
    control.abort()
    return d
  } catch (e) {
    console.error('Cercanos:', e.errors?.map((x) => x.cause?.code ?? x.message).join(' | ') ?? e.message)
    throw new ErrorValidacion('No pude buscar lugares cercanos ahora.', 503)
  }
}
