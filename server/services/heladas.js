// Alerta de heladas para el campo (Maule y todo Chile): un predio es un punto con un umbral.
// - Noche (20:00–21:59 hora de Chile): mínima prevista entre las 00:00 y las 09:00 de la madrugada
//   siguiente; si es ≤ umbral, avisa «esta noche hiela».
// - Madrugada (02:00–04:59): si la temperatura real ya está ≤ umbral + 1, avisa «está helando ahora».
// Un aviso de cada tipo por noche y por predio. Usa la misma suscripción push de las alertas.
import { enviarALista, enviarUniversal } from './notificaciones.js'
import { ErrorValidacion } from './reportes.js'

const ZONA = 'America/Santiago'
export const horaChile = (d = new Date()) => Number(new Intl.DateTimeFormat('es-CL', { hour: 'numeric', hourCycle: 'h23', timeZone: ZONA }).format(d))
export const fechaChile = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(d) // YYYY-MM-DD

const num = (v, min, max) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= min && n <= max ? n : null
}

export function validarPredio(b = {}) {
  const lat = num(b.lat, -56.5, -17)
  const lng = num(b.lng, -110, -66)
  if (lat == null || lng == null) throw new ErrorValidacion('Ubicación del predio inválida (debe estar en Chile)')
  const umbral = num(b.umbral, -5, 5) ?? 1
  const nombre = String(b.nombre ?? 'Mi predio').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Mi predio'
  const endpoint = String(b.endpoint ?? '')
  if (endpoint.length < 20 || endpoint.length > 2000) throw new ErrorValidacion('Primero activa los avisos de ZUMI en este teléfono')
  return { lat, lng, umbral, nombre, endpoint }
}

export async function guardarPredio(db, b) {
  const p = validarPredio(b)
  const { rows: s } = await db.query('SELECT id FROM push_subscriptions WHERE endpoint = $1', [p.endpoint])
  if (!s.length) throw new ErrorValidacion('Primero activa los avisos de ZUMI en este teléfono')
  const { rows } = await db.query(
    `INSERT INTO predios_helada (subscription_id, nombre, lat, lng, umbral) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (subscription_id) DO UPDATE SET nombre = EXCLUDED.nombre, lat = EXCLUDED.lat, lng = EXCLUDED.lng, umbral = EXCLUDED.umbral, aviso_noche = NULL, aviso_madrugada = NULL
     RETURNING id, nombre, lat, lng, umbral, ultima_minima`,
    [s[0].id, p.nombre, p.lat, p.lng, p.umbral],
  )
  return rows[0]
}

export async function predioDe(db, endpoint) {
  const { rows } = await db.query(
    `SELECT p.id, p.nombre, p.lat, p.lng, p.umbral, p.ultima_minima, p.aviso_noche, p.aviso_madrugada FROM predios_helada p JOIN push_subscriptions s ON s.id = p.subscription_id WHERE s.endpoint = $1`,
    [String(endpoint ?? '')],
  )
  return rows[0] ?? null
}

export async function borrarPredio(db, endpoint) {
  await db.query('DELETE FROM predios_helada p USING push_subscriptions s WHERE s.id = p.subscription_id AND s.endpoint = $1', [String(endpoint ?? '')])
}

/** Mínima prevista para la madrugada que viene (00:00–09:00 del día siguiente) y temperatura actual. */
export async function pronosticoNoche(lat, lng, fetchFn = fetch) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&hourly=temperature_2m&current=temperature_2m&forecast_days=2&timezone=${encodeURIComponent(ZONA)}`
  const r = await fetchFn(u, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`open-meteo ${r.status}`)
  const j = await r.json()
  const manana = new Date(Date.now() + 86400e3)
  const dia = fechaChile(manana)
  const horas = j.hourly.time.map((t, i) => ({ t, v: j.hourly.temperature_2m[i] })).filter((h) => h.t.startsWith(dia) && Number(h.t.slice(11, 13)) <= 9)
  const min = horas.reduce((m, h) => (h.v != null && (m == null || h.v < m.v) ? h : m), null)
  return { minima: min?.v ?? null, hora: min ? min.t.slice(11, 16) : null, actual: j.current?.temperature_2m ?? null }
}

const mensaje = (titulo, cuerpo, etiqueta, url) => JSON.stringify({ titulo, cuerpo, nivel: 'amarilla', grave: false, url, etiqueta, tipo: 'helada' })

/** Revisa todos los predios según la hora de Chile. Devuelve cuántos avisos salieron. */
export async function revisarHeladas(pool, { fetchFn = fetch, enviar = enviarUniversal, ahora = new Date(), urlApp } = {}) {
  const h = horaChile(ahora)
  const esNoche = h >= 20 && h <= 21
  const esMadrugada = h >= 2 && h <= 4
  if (!esNoche && !esMadrugada) return { revisados: 0, avisos: 0 }
  const hoy = fechaChile(ahora)
  const col = esNoche ? 'aviso_noche' : 'aviso_madrugada'
  const { rows } = await pool.query(
    `SELECT p.id, p.nombre, p.lat, p.lng, p.umbral, s.id AS sid, s.endpoint, s.p256dh, s.auth FROM predios_helada p JOIN push_subscriptions s ON s.id = p.subscription_id
     WHERE p.${col} IS DISTINCT FROM $1::date AND s.fallos < 5 LIMIT 500`,
    [hoy],
  )
  const app = urlApp ?? process.env.APP_URL ?? 'https://zumichile.com/app/'
  let avisos = 0
  for (const p of rows) {
    try {
      const pr = await pronosticoNoche(p.lat, p.lng, fetchFn)
      await pool.query(`UPDATE predios_helada SET ${col} = $2, ultima_minima = $3 WHERE id = $1`, [p.id, hoy, pr.minima])
      let m = null
      if (esNoche && pr.minima != null && pr.minima <= p.umbral) {
        m = mensaje(`❄️ Helada esta noche en ${p.nombre}`, `Mínima prevista ${Math.round(pr.minima)}° cerca de las ${pr.hora}. Prepara el riego o los calefactores con tiempo.`, `helada-${p.id}-${hoy}`, app)
      } else if (esMadrugada && pr.actual != null && pr.actual <= p.umbral + 1) {
        m = mensaje(`❄️ Está helando ahora en ${p.nombre}`, `Ahora hay ${Math.round(pr.actual)}°${pr.minima != null ? ` y la mínima llegaría a ${Math.round(pr.minima)}°` : ''}.`, `helada-ya-${p.id}-${hoy}`, app)
      }
      if (m) {
        const r = await enviarALista(pool, [{ id: p.sid, endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth }], m, { enviar, opciones: { TTL: 4 * 3600, urgency: 'high', topic: `helada-${p.id}`.slice(0, 32) } })
        avisos += r.enviadas
      }
    } catch (e) {
      console.error('Heladas:', p.id, e.message)
    }
  }
  return { revisados: rows.length, avisos }
}
