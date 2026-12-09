// Sismos del Centro Sismológico Nacional (CSN, Universidad de Chile): la fuente que citan las noticias y
// SENAPRED en Chile. Publica cada sismo a los pocos minutos, con la referencia en castellano
// («32 km al NO de Toltén») y la magnitud local que la gente compara.
//
// No hay API: se lee el catálogo diario (hora UTC) en sismologia.cl/sismicidad/catalogo/AAAA/MM/AAAAMMDD.html,
// una tabla simple. Si el sitio no responde, el servidor sigue con el USGS (riesgos.js).

const CABECERAS = {
  'User-Agent': 'Mozilla/5.0 (compatible; ZUMI-Chile/1.0; +https://zumichile.com)',
  Accept: 'text/html,application/xhtml+xml',
  'Accept-Language': 'es-CL,es;q=0.9',
}
export const BASE_CSN = 'https://www.sismologia.cl'

const sinEtiquetas = (h) =>
  String(h ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

/** Fecha del catálogo (UTC) con formato AAAAMMDD, hoy o días atrás. */
export function diaCatalogo(ahora = Date.now(), atras = 0) {
  const d = new Date(ahora - atras * 864e5)
  const aaaa = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return { url: `${BASE_CSN}/sismicidad/catalogo/${aaaa}/${mm}/${aaaa}${mm}${dd}.html`, clave: `${aaaa}${mm}${dd}` }
}

/**
 * Lee las filas del catálogo diario. Cada fila trae: enlace al informe + fecha local, lugar, fecha UTC,
 * latitud/longitud, profundidad y magnitud («4.6 Ml», «2.6 Mlv», «6.1 Mw»).
 */
export function interpretarCatalogo(html) {
  const filas = String(html ?? '').match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []
  const sismos = []
  for (const fila of filas) {
    const celdas = (fila.match(/<td[^>]*>[\s\S]*?<\/td>/g) ?? []).map(sinEtiquetas)
    if (celdas.length < 5) continue
    const enlace = /href="([^"]*\/informes\/[^"]+)"/.exec(fila)?.[1] ?? null
    const [localYLugar, utc, latLng, prof, mag] = celdas
    const fechaUtc = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/.exec(utc)
    const coords = /(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/.exec(latLng)
    const magnitud = /(\d+(?:\.\d+)?)\s*(M\w*)?/i.exec(mag)
    if (!fechaUtc || !coords || !magnitud) continue
    const hora = Date.parse(`${fechaUtc[1]}T${fechaUtc[2]}Z`)
    const lugar = localYLugar.replace(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\s*/, '').trim()
    const idInforme = /\/(\d+)\.html$/.exec(enlace ?? '')?.[1]
    sismos.push({
      id: `csn-${idInforme ?? hora}`,
      // el CSN marca en negrita (clase «percibido») los sismos que la gente reportó haber sentido
      percibido: /class="[^"]*percibido/.test(fila),
      magnitud: Math.round(Number(magnitud[1]) * 10) / 10,
      escala: magnitud[2] ?? null,
      lugar: lugar ? `a ${lugar}` : '',
      hora,
      lat: Number(coords[1]),
      lng: Number(coords[2]),
      profundidadKm: /(\d+)/.exec(prof) ? Number(/(\d+)/.exec(prof)[1]) : null,
      sentido: null,
      alertaTsunami: false,
      url: enlace ? `${BASE_CSN}${enlace}` : `${BASE_CSN}/`,
      fuente: 'CSN',
    })
  }
  return sismos
}

/** Sismos de hoy y ayer (UTC) según el CSN, del más nuevo al más antiguo. Lanza si el sitio no responde. */
export async function sismosCSN({ fetchFn = fetch, ahora = Date.now(), dias = 2 } = {}) {
  const todos = []
  let respondio = false
  for (let i = 0; i < dias; i++) {
    const { url } = diaCatalogo(ahora, i)
    const r = await fetchFn(url, { headers: CABECERAS, signal: AbortSignal.timeout(12000) })
    if (r.status === 404) continue // el día aún no tiene catálogo (recién pasó la medianoche UTC)
    if (!r.ok) throw new Error(`CSN respondió ${r.status}`)
    respondio = true
    todos.push(...interpretarCatalogo(await r.text()))
  }
  if (!respondio) throw new Error('CSN sin catálogos')
  const vistos = new Set()
  return todos.filter((s) => !vistos.has(s.id) && vistos.add(s.id)).sort((a, b) => b.hora - a.hora)
}

const RAD = Math.PI / 180
function distanciaKm(a, b) {
  const dLat = (b.lat - a.lat) * RAD
  const dLng = (b.lng - a.lng) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/**
 * Une CSN y USGS: manda el CSN (cifras chilenas), y del USGS solo entran los sismos que el CSN no tiene
 * (fuera de su ventana de dos días, o aún no publicados). Mismo sismo = menos de 2 minutos y 150 km de diferencia.
 */
export function unirSismos(csn = [], usgs = []) {
  const lista = [...csn]
  for (const s of usgs) {
    const repetido = csn.some((c) => Math.abs(c.hora - s.hora) < 120e3 && distanciaKm(c, s) < 150)
    if (!repetido) lista.push({ ...s, fuente: s.fuente ?? 'USGS' })
  }
  return lista.sort((a, b) => b.hora - a.hora)
}
