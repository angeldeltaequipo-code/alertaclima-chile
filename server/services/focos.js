// Focos de calor detectados por satélite (NASA FIRMS, sensores VIIRS de NOAA-20 y NOAA-21), últimas 24 horas.
// Un foco de calor puede ser un incendio forestal, una quema agrícola o una fuente industrial: es una pista
// temprana, no la confirmación de un incendio. Los incendios confirmados los informan CONAF y SENAPRED.
// Archivos públicos, sin clave: https://firms.modaps.eosdis.nasa.gov/active_fire/
const FUENTES = [
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-20-viirs-c2/csv/J1_VIIRS_C2_South_America_24h.csv',
  'https://firms.modaps.eosdis.nasa.gov/data/active_fire/noaa-21-viirs-c2/csv/J2_VIIRS_C2_South_America_24h.csv',
]
const CADA_MS = 20 * 60e3
const enChileAprox = (lat, lng) => lat < -17.4 && lat > -56.1 && lng > -76 && lng < -66.3

/** Convierte el CSV de FIRMS en focos con hora (UTC), potencia (MW) y confianza. */
export function leerCsv(texto) {
  const filas = String(texto ?? '').trim().split('\n')
  const cab = (filas.shift() ?? '').split(',')
  const col = (n) => cab.indexOf(n)
  const [iLat, iLng, iFecha, iHora, iConf, iFrp] = ['latitude', 'longitude', 'acq_date', 'acq_time', 'confidence', 'frp'].map(col)
  if (iLat < 0 || iLng < 0) return []
  const out = []
  for (const f of filas) {
    const c = f.split(',')
    const lat = Number(c[iLat])
    const lng = Number(c[iLng])
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !enChileAprox(lat, lng)) continue
    const conf = c[iConf] === 'h' || c[iConf] === 'high' ? 'alta' : c[iConf] === 'l' || c[iConf] === 'low' ? 'baja' : 'media'
    if (conf === 'baja') continue
    const hhmm = String(c[iHora] ?? '').padStart(4, '0')
    const hora = Date.parse(`${c[iFecha]}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}:00Z`)
    out.push({ lat, lng, hora: Number.isFinite(hora) ? hora : null, frp: Number(c[iFrp]) || 0, confianza: conf })
  }
  return out
}

/** Junta los focos que son el mismo fuego visto por dos satélites (a menos de ~400 m). */
export function agrupar(focos) {
  const grupos = []
  for (const f of focos) {
    const ya = grupos.find((g) => Math.abs(g.lat - f.lat) < 0.004 && Math.abs(g.lng - f.lng) < 0.005)
    if (!ya) grupos.push({ ...f })
    else {
      ya.frp = Math.max(ya.frp, f.frp)
      ya.hora = Math.max(ya.hora ?? 0, f.hora ?? 0) || null
      if (f.confianza === 'alta') ya.confianza = 'alta'
    }
  }
  return grupos
}

export function creaFocos({ pool, fetcher = fetch, ahora = () => Date.now() } = {}) {
  let cache = { actualizado: null, focos: [] }
  let pidiendo = null

  async function enComunas(focos) {
    if (!pool || !focos.length) return focos.map((f) => ({ ...f, comuna: null }))
    const { rows } = await pool.query(
      `SELECT f.i::int AS i, k.nombre
       FROM unnest($1::float8[], $2::float8[]) WITH ORDINALITY AS f(lng, lat, i)
       JOIN comunas k ON ST_Contains(k.geom, ST_SetSRID(ST_MakePoint(f.lng, f.lat), 4326))`,
      [focos.map((f) => f.lng), focos.map((f) => f.lat)],
    )
    // solo los que caen dentro de una comuna de Chile (la caja incluye parte de Argentina y del mar)
    return rows.map((r) => ({ ...focos[r.i - 1], comuna: r.nombre }))
  }

  async function actualizar() {
    const textos = await Promise.all(
      FUENTES.map((u) =>
        fetcher(u, { signal: AbortSignal.timeout(30_000), headers: { 'user-agent': 'ZUMI Chile (zumichile.com)' } })
          .then((r) => (r.ok ? r.text() : ''))
          .catch(() => ''),
      ),
    )
    if (!textos.some(Boolean)) throw new Error('FIRMS no respondió')
    const focos = await enComunas(agrupar(textos.flatMap(leerCsv)))
    cache = { actualizado: ahora(), focos: focos.sort((a, b) => (b.hora ?? 0) - (a.hora ?? 0)) }
    return cache
  }

  return {
    async obtener() {
      const viejo = cache.actualizado == null || ahora() - cache.actualizado > CADA_MS
      if (viejo) {
        pidiendo ??= actualizar().finally(() => (pidiendo = null))
        // si ya hay datos, se responden al tiro y se actualizan por detrás
        if (cache.actualizado != null) pidiendo.catch((e) => console.error('Focos:', e.message))
        else await pidiendo
      }
      return cache
    },
  }
}
