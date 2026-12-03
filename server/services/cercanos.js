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

// Buscador Nominatim (OpenStreetMap): frase especial → tipos aceptados. Responde en ~1 s (Overpass suele colgarse).
export const NOMINATIM = {
  cajero: [['atm', 'bank'], ['atm', 'bank']],
  banco: [['bank'], ['bank']],
  bencinera: [['fuel'], ['fuel']],
  farmacia: [['pharmacy'], ['pharmacy', 'chemist']],
  hospital: [['hospital'], ['hospital']],
  clinica: [['clinic'], ['clinic', 'doctors']],
  consultorio: [['clinic', 'doctors'], ['clinic', 'doctors', 'centre']],
  supermercado: [['supermarket'], ['supermarket', 'convenience']],
  carabineros: [['police'], ['police']],
  bomberos: [['fire station'], ['fire_station']],
  colegio: [['school'], ['school']],
  restaurante: [['restaurant', 'fast food'], ['restaurant', 'fast_food']],
  cafe: [['cafe'], ['cafe']],
  alojamiento: [['hotel', 'hostel', 'guest house'], ['hotel', 'hostel', 'guest_house', 'motel']],
  estacionamiento: [['parking'], ['parking']],
  ferreteria: [['hardware store'], ['hardware', 'doityourself']],
  panaderia: [['bakery'], ['bakery']],
  veterinaria: [['veterinary'], ['veterinary']],
  bano: [['toilets'], ['toilets']],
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

/** Respuesta de Nominatim → misma forma que Overpass (para usar el mismo orden y etiquetas). */
export function desdeNominatim(lista, tipo) {
  const ok = new Set(NOMINATIM[tipo][1])
  return {
    elements: lista
      .filter((x) => ok.has(x.type))
      .map((x) => ({ type: x.osm_type, id: x.osm_id, lat: Number(x.lat), lon: Number(x.lon), tags: { [x.category === 'shop' ? 'shop' : 'amenity']: x.type, name: x.name || undefined, 'addr:street': x.address?.road, 'addr:housenumber': x.address?.house_number } })),
  }
}

// Nominatim pide máximo un pedido por segundo: se ponen en fila.
let fila = Promise.resolve()
const enFila = (fn) => {
  const p = fila.then(fn, fn)
  fila = p.then(
    () => new Promise((ok) => setTimeout(ok, 1100)),
    () => new Promise((ok) => setTimeout(ok, 1100)),
  )
  return p
}

async function nominatim(tipo, { lat, lng }, grados, fetchFn) {
  const caja = [lng - grados, lat + grados, lng + grados, lat - grados].map((x) => x.toFixed(4)).join(',')
  const elementos = []
  for (const frase of NOMINATIM[tipo][0]) {
    const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=40&bounded=1&viewbox=${caja}&q=${encodeURIComponent(frase)}`
    const lista = await enFila(async () => {
      const r = await fetchFn(u, { headers: { 'User-Agent': CABECERAS['User-Agent'], 'Accept-Language': 'es' }, signal: AbortSignal.timeout(8000) })
      if (!r.ok) throw new Error(`nominatim ${r.status}`)
      return r.json()
    })
    elementos.push(...desdeNominatim(lista, tipo).elements)
  }
  return { elements: elementos }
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
  // Primero cerca (~6 km); si hay pocos, se abre a ~30 km (pueblos chicos, campo).
  // Nominatim primero (rápido); si falla, Overpass en varios servidores.
  let lugares = []
  for (const [grados, radio] of [[0.06, 6000], [0.3, 30000]]) {
    let d
    try {
      d = await nominatim(tipo, punto, grados, fetchFn)
    } catch (e) {
      console.error('Cercanos (Nominatim):', e.message)
      d = await primeraRespuesta(consulta(tipo, punto, radio), fetchFn)
    }
    lugares = interpretar(d, tipo, punto, 15).filter((x) => x.m <= radio * 1.2)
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
