// Ubicaciones que la gente se comparte: un link de Google Maps o de WhatsApp, de Waze, de Apple Maps,
// un «geo:» de Android o simplemente coordenadas. Pensado para un taxista o para quien recibe
// «estoy acá» por WhatsApp: pegas lo que te mandaron y ZUMI te lleva.
import { API_URL } from './reportes'

const enChile = (lat, lng) => lat <= -17 && lat >= -56.6 && lng <= -66 && lng >= -110
const par = (a, b) => {
  const lat = Number(a)
  const lng = Number(b)
  return Number.isFinite(lat) && Number.isFinite(lng) && enChile(lat, lng) ? { lat, lng } : null
}

/** Busca coordenadas dentro de un texto o link. Devuelve { lat, lng } o null. */
export function coordenadasEn(texto) {
  if (!texto) return null
  let t = String(texto)
  try {
    t = decodeURIComponent(t)
  } catch {
    /* tal cual */
  }
  const N = '(-?\\d{1,3}\\.\\d{3,})'
  const patrones = [
    new RegExp(`!3d${N}!4d${N}`), // Google Maps: lugar exacto marcado
    new RegExp(`[?&](?:q|ll|query|destination|daddr|center|sll)=${N}\\s*,\\s*${N}`), // Google, Waze, Apple
    new RegExp(`@${N},${N}`), // Google Maps: centro del mapa
    new RegExp(`geo:${N},${N}`), // Android
    new RegExp(`(?:^|[^\\d.])${N}\\s*[, ]\\s*${N}(?:[^\\d.]|$)`), // «-35.8538, -71.5953»
  ]
  for (const re of patrones) {
    const m = re.exec(t)
    if (m) {
      const p = par(m[1], m[2])
      if (p) return p
    }
  }
  return null
}

const CORTOS = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|waze\.com\/ul|maps\.apple\.com)/i

/** ¿Parece un link o una ubicación compartida? */
export const pareceUbicacion = (t) => /https?:\/\/|geo:|-?\d{1,3}\.\d{3,}\s*[, ]\s*-?\d{1,3}\.\d{3,}/i.test(t ?? '')

/**
 * Convierte lo que te compartieron en un destino. Los links cortos de Google («maps.app.goo.gl») se
 * abren en el servidor para ver a dónde apuntan. Devuelve un destino o null.
 */
export async function destinoCompartido(texto, { signal } = {}) {
  const url = String(texto ?? '').match(/https?:\/\/\S+/)?.[0]
  let p = coordenadasEn(texto)
  let expandida = url
  if (!p && url && CORTOS.test(url) && API_URL) {
    try {
      const r = await fetch(`${API_URL}/api/calle/expandir?u=${encodeURIComponent(url)}`, { signal })
      if (r.ok) {
        const d = await r.json()
        expandida = d.url ?? url
        p = coordenadasEn(d.url) ?? (d.lat != null ? par(d.lat, d.lng) : null)
      }
    } catch (e) {
      if (e.name === 'AbortError') throw e
    }
  }
  // sin coordenadas pero con nombre de lugar («?q=Hospital de Linares»): se busca ese nombre
  if (!p) {
    const nombre = textoDelLink(expandida)
    return nombre ? { buscar: nombre } : null
  }
  return conNombre(p, { signal })
}

/** Si el link trae un nombre de lugar en vez de coordenadas («?q=Hospital de Linares»), ese texto. */
export function textoDelLink(texto) {
  const url = String(texto ?? '').match(/https?:\/\/\S+/)?.[0]
  if (!url) return null
  try {
    const u = new URL(url)
    const q = u.searchParams.get('q') ?? u.searchParams.get('query') ?? u.searchParams.get('destination') ?? u.searchParams.get('daddr')
    if (q && !coordenadasEn(q)) return q
    const lugar = decodeURIComponent(u.pathname).match(/\/place\/([^/]+)/)?.[1]
    return lugar ? lugar.replace(/\+/g, ' ') : null
  } catch {
    return null
  }
}

async function conNombre(p, { signal } = {}) {
  // nombre legible: la dirección más cercana a ese punto
  let nombre = 'Ubicación compartida'
  let sub = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=es&zoom=18&lat=${p.lat}&lon=${p.lng}`, { signal })
    if (r.ok) {
      const d = await r.json()
      const a = d.address ?? {}
      const calle = [a.road, a.house_number].filter(Boolean).join(' ')
      const lugar = a.city ?? a.town ?? a.village ?? a.suburb ?? ''
      if (calle) nombre = calle
      sub = ['Ubicación compartida', lugar].filter(Boolean).join(' · ')
    }
  } catch (e) {
    if (e.name === 'AbortError') throw e
  }
  return { id: `u-${p.lat.toFixed(5)},${p.lng.toFixed(5)}`, nombre, sub, lat: p.lat, lng: p.lng, tipo: 'direccion', exacto: true }
}
