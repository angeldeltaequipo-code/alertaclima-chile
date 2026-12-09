// Riesgos naturales en tiempo real, desde fuentes científicas públicas:
// - Sismos: CSN (Centro Sismológico Nacional, U. de Chile), la fuente chilena, unido al USGS
//   (Servicio Geológico de EE.UU.) como respaldo y para lo que el CSN aún no publica.
// - Tsunamis: boletines del Centro de Alerta de Tsunamis del Pacífico (PTWC, NOAA).
//   En Chile la autoridad oficial es el SHOA junto a SENAPRED; la app siempre lo indica.
// - Volcanes: reporte semanal del Programa Global de Volcanismo (Smithsonian), que cita a SERNAGEOMIN.
// Cada fuente se consulta como máximo cada pocos minutos (caché) para no sobrecargarlas.

import { sismosCSN, unirSismos } from './csn.js'
import { sismosPercibidos } from './intensidades.js'

/** Hora de Chile «HH:MM» de una marca de tiempo (como la escribe SENAPRED). */
export const horaChile = (t) => new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)).replace(/^24/, '00')

const CHILE = { minLat: -56.5, maxLat: -17, minLng: -80, maxLng: -66 }
const cache = new Map() // clave -> { hasta, datos }
const fallas = new Map() // clave -> último error (para diagnosticar fuentes caídas)
// Algunas fuentes rechazan pedidos sin identificación: se presenta la app con un contacto.
const CABECERAS = { 'User-Agent': 'ZUMI-Chile/1.0 (+https://zumichile.com)', Accept: '*/*' }

async function conCache(clave, ms, fn) {
  const c = cache.get(clave)
  if (c && Date.now() < c.hasta) return c.datos
  try {
    const datos = await fn()
    cache.set(clave, { hasta: Date.now() + ms, datos })
    fallas.delete(clave)
    return datos
  } catch (e) {
    const motivo = e.cause?.code ?? e.cause?.message ?? e.message
    console.error(`Riesgos (${clave}):`, e.message, motivo)
    fallas.set(clave, String(motivo).slice(0, 120))
    if (c) return c.datos // si falla, se sirve lo último que se tenía
    return null
  }
}

const RUMBOS = { N: 'norte', NNE: 'norte', NE: 'noreste', ENE: 'este', E: 'este', ESE: 'este', SE: 'sureste', SSE: 'sur', S: 'sur', SSW: 'sur', SW: 'suroeste', WSW: 'oeste', W: 'oeste', WNW: 'oeste', NW: 'noroeste', NNW: 'norte' }

/** «34 km NNE of Ovalle, Chile» → «a 34 km al norte de Ovalle». */
export function lugarEnEspanol(lugar) {
  if (!lugar) return null
  const m = /^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+(.+?)(?:,\s*([^,]+))?$/.exec(lugar.trim())
  if (m) {
    const [, km, rumbo, ciudad, pais] = m
    return `a ${km} km al ${RUMBOS[rumbo] ?? rumbo} de ${ciudad}${pais && pais !== 'Chile' ? `, ${pais.replace('Argentina', 'Argentina').replace('Peru', 'Perú').replace('Bolivia', 'Bolivia')}` : ''}`
  }
  // USGS escribe en inglés y con mayúsculas variables («Off the coast of Aisen», «near the coast of…»)
  return lugar
    .replace(/, Chile$/i, '')
    .replace(/^off the coast of\s+/i, 'frente a la costa de ')
    .replace(/^near the coast of\s+/i, 'cerca de la costa de ')
    .replace(/^south of (the )?/i, 'al sur de ')
    .replace(/^north of (the )?/i, 'al norte de ')
    .replace(/^west of (the )?/i, 'al oeste de ')
    .replace(/^east of (the )?/i, 'al este de ')
    .replace(/^southern\s+/i, 'sur de ')
    .replace(/^northern\s+/i, 'norte de ')
    .replace(/^central\s+/i, 'centro de ')
    .replace(/\bAisen\b/g, 'Aysén')
    .replace(/\bValparaiso\b/g, 'Valparaíso')
    .replace(/\bTarapaca\b/g, 'Tarapacá')
    .replace(/\bBiobio\b/g, 'Biobío')
    .replace(/\bNuble\b/g, 'Ñuble')
    .replace(/\bMaule\b/g, 'Maule')
    .replace(/\bEaster Island\b/g, 'Isla de Pascua')
    .replace(/\bPeru\b/g, 'Perú')
    .replace(/\s*region$/i, '')
    .trim()
}

export function interpretarSismo(f) {
  const p = f.properties ?? {}
  const [lng, lat, prof] = f.geometry?.coordinates ?? []
  if (lat == null || p.mag == null) return null
  return {
    id: f.id,
    magnitud: Math.round(p.mag * 10) / 10,
    lugar: lugarEnEspanol(p.place),
    hora: p.time,
    lat,
    lng,
    profundidadKm: prof != null ? Math.round(prof) : null,
    sentido: p.felt ?? null,
    alertaTsunami: p.tsunami === 1,
    url: p.url,
  }
}

/** Sismos para la app: CSN (Chile) unido al USGS. Si una fuente falla, sirve la otra. */
export async function sismos({ fetchFn = fetch } = {}) {
  const [csn, usgs] = await Promise.all([
    conCache('sismos-csn', 2 * 60 * 1000, () => sismosCSN({ fetchFn })),
    sismosUSGS({ fetchFn }),
  ])
  if (!csn && !usgs) return null
  return unirSismos(csn ?? [], usgs ?? [])
}

export async function sismosUSGS({ fetchFn = fetch } = {}) {
  return conCache('sismos', 90 * 1000, async () => {
    const u = new URL('https://earthquake.usgs.gov/fdsnws/event/1/query')
    const desde = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 19)
    Object.entries({
      format: 'geojson',
      starttime: desde,
      minlatitude: CHILE.minLat,
      maxlatitude: CHILE.maxLat,
      minlongitude: CHILE.minLng,
      maxlongitude: CHILE.maxLng,
      minmagnitude: 2.5,
      orderby: 'time',
      limit: 150,
    }).forEach(([k, v]) => u.searchParams.set(k, v))
    const r = await fetchFn(u, { headers: CABECERAS, signal: AbortSignal.timeout(12000) })
    if (!r.ok) throw new Error(`USGS respondió ${r.status}`)
    const d = await r.json()
    return (d.features ?? []).map(interpretarSismo).filter(Boolean)
  })
}

const entre = (xml, etiqueta) => {
  const m = new RegExp(`<${etiqueta}[^>]*>([\\s\\S]*?)</${etiqueta}>`, 'i').exec(xml)
  return m ? m[1].trim() : null
}
const sinEtiquetas = (h) =>
  (h ?? '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Último boletín del PTWC (océano Pacífico). nivel: 'informacion' | 'aviso' | 'amenaza'. */
export function interpretarTsunami(xml) {
  const entradas = xml.split(/<entry>/i).slice(1)
  return entradas.slice(0, 3).map((e) => {
    const resumen = sinEtiquetas(entre(e, 'summary'))
    const categoria = /Category:\s*([A-Za-z]+)/i.exec(resumen)?.[1]?.toLowerCase() ?? 'information'
    const mag = /Magnitude:\s*([\d.]+)/i.exec(resumen)?.[1]
    return {
      zona: sinEtiquetas(entre(e, 'title')),
      hora: entre(e, 'updated'),
      lat: Number(entre(e, 'geo:lat')),
      lng: Number(entre(e, 'geo:long')),
      magnitud: mag ? Number(mag) : null,
      nivel: /warning/.test(categoria) ? 'alerta' : /threat|advisory|watch/.test(categoria) ? 'amenaza' : 'informacion',
      enlace: /href="([^"]+)"[^>]*rel="alternate"/.exec(e)?.[1] ?? /<link[^>]*href="([^"]+)"/.exec(e)?.[1] ?? null,
    }
  })
}

export async function tsunami({ fetchFn = fetch } = {}) {
  return conCache('tsunami', 3 * 60 * 1000, async () => {
    const r = await fetchFn('https://www.tsunami.gov/events/xml/PHEBAtom.xml', { headers: CABECERAS, signal: AbortSignal.timeout(12000) })
    if (!r.ok) throw new Error(`PTWC respondió ${r.status}`)
    const boletines = interpretarTsunami(await r.text())
    // Solo los de los últimos 2 días son relevantes.
    return boletines.filter((b) => b.hora && Date.now() - new Date(b.hora).getTime() < 2 * 864e5)
  })
}

const NIVEL_VOLCAN = { green: 'Verde', yellow: 'Amarilla', orange: 'Naranja', red: 'Roja' }

export function interpretarVolcanes(xml) {
  return xml
    .split(/<item>/i)
    .slice(1)
    .map((it) => {
      const titulo = sinEtiquetas(entre(it, 'title'))
      if (!/\(Chile\)/i.test(titulo) && !/Chile/i.test(titulo)) return null
      const desc = sinEtiquetas(entre(it, 'description'))
      const punto = entre(it, 'georss:point')?.split(/\s+/).map(Number)
      const nivel = /Alert Level[^.]*?\b(Green|Yellow|Orange|Red)\b/i.exec(desc)?.[1]?.toLowerCase()
      return {
        nombre: titulo.split('(')[0].trim(),
        estado: /New/i.test(titulo) ? 'Nueva actividad' : 'Actividad continua',
        nivel: nivel ? NIVEL_VOLCAN[nivel] : null,
        lat: punto?.[0] ?? null,
        lng: punto?.[1] ?? null,
        enlace: entre(it, 'link'),
      }
    })
    .filter(Boolean)
}

export async function volcanesActivos({ fetchFn = fetch } = {}) {
  return conCache('volcanes', 60 * 60 * 1000, async () => {
    // Nota: el Smithsonian rechaza (403) los pedidos desde nubes como Render o GitHub. Si falla,
    // la app muestra los volcanes cercanos sin el nivel semanal y enlaza a la Red de SERNAGEOMIN.
    const r = await fetchFn('https://volcano.si.edu/news/WeeklyVolcanoRSS.xml', { headers: CABECERAS, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`Smithsonian respondió ${r.status}`)
    const buf = Buffer.from(await r.arrayBuffer())
    return interpretarVolcanes(new TextDecoder('latin1').decode(buf))
  })
}

export async function resumenRiesgos(opciones) {
  const [s, t, v, p] = await Promise.all([sismos(opciones), tsunami(opciones), volcanesActivos(opciones), sismosPercibidos(opciones)])
  // a cada sismo se le pega su reporte de intensidades (SENAPRED), si lo hay: mismo cuarto de hora
  const conIntensidades = (s ?? []).map((x) => {
    const rep = p.find((e) => Math.abs(e.publicado - x.hora) < 6 * 3600e3 && e.horaSismo === horaChile(x.hora) && (e.magnitud == null || Math.abs(e.magnitud - x.magnitud) < 1))
    return rep ? { ...x, intensidades: { comunas: rep.comunas, maximo: rep.maximo, url: rep.url } } : x
  })
  return { sismos: s ? conIntensidades : s, tsunami: t, volcanes: v, percibidos: p, hora: new Date().toISOString(), ...(fallas.size ? { fallas: Object.fromEntries(fallas) } : {}) }
}

export function limpiarCacheRiesgos() {
  cache.clear()
}
