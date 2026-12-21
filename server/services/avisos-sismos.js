// Aviso de sismo fuerte con la app cerrada: cuando el USGS publica un sismo de magnitud 5 o más en Chile,
// se notifica a quienes siguen comunas cercanas. El radio crece con la magnitud (un 7 se siente muy lejos).
// No es una alerta temprana: llega minutos DESPUÉS del sismo, para saber dónde fue y qué hacer.
import { sismos as sismosUSGS } from './riesgos.js'
import { clavesVapid, enviarALista, enviarUniversal } from './notificaciones.js'

export const MAGNITUD_MINIMA = 5
const MAX_EDAD_MS = 45 * 60e3 // más tarde ya no sirve como aviso

/** Hasta dónde se avisa, en km, según la magnitud. */
export function radioKm(m) {
  if (m >= 7.5) return 1000
  if (m >= 7) return 700
  if (m >= 6.5) return 450
  if (m >= 6) return 300
  if (m >= 5.5) return 200
  return 120
}

const num = (m) => String(Math.round(m * 10) / 10).replace('.', ',')

/** El mensaje de la notificación (mismo formato que las alertas). */
export function mensajeSismo(s, urlApp) {
  const fuerte = s.magnitud >= 6.5
  return {
    titulo: `Sismo ${num(s.magnitud)}${s.lugar ? ` ${s.lugar}` : ''}`,
    cuerpo: fuerte
      ? 'Si estás en la costa y no pudiste mantenerte en pie, evacúa a zona segura ahora. Sigue a SENAPRED y al SHOA. Toca para ver qué hacer.'
      : 'Si estás bien, avísale a tu familia. Toca para ver dónde fue y qué hacer.',
    nivel: fuerte ? 'roja' : 'amarilla',
    grave: fuerte,
    url: `${urlApp}?ver=sismos`,
    etiqueta: `sismo-${s.id}`,
    tipo: 'sismo',
  }
}

// Sismos ya revisados en este proceso: el mismo sismo no vuelve a consultar la base cada 2 minutos durante 45
// (así la base de Neon puede dormirse entre un sismo fuerte y otro).
const revisados = new Set()
export const _olvidarRevisados = () => revisados.clear()

export async function avisarSismos(pool, { ahora = Date.now(), lista, enviar = enviarUniversal, urlApp } = {}) {
  const todos = lista ?? (await sismosUSGS())
  const app = urlApp ?? process.env.APP_URL ?? 'https://zumichile.com/app/'
  const resumen = []
  for (const s of todos ?? []) {
    if (!s?.id || !(s.magnitud >= MAGNITUD_MINIMA) || !Number.isFinite(s.hora) || ahora - s.hora > MAX_EDAD_MS) continue
    if (revisados.has(s.id)) continue
    if (revisados.size > 2000) revisados.clear()
    // mismo sismo ya avisado (por su id, o por otra fuente con otro id: CSN y USGS lo publican por separado)
    const { rows: ya } = await pool.query(
      `SELECT 1 FROM sismos_avisados WHERE id = $1
          OR (hora BETWEEN $2::timestamptz - interval '3 minutes' AND $2::timestamptz + interval '3 minutes' AND abs(magnitud - $3) < 1.2)`,
      [s.id, new Date(s.hora), s.magnitud],
    )
    if (ya.length) {
      revisados.add(s.id) // solo cuando la base respondió: si estaba caída, se vuelve a intentar
      continue
    }
    // se marca ANTES de enviar: si algo se cae a la mitad, nadie recibe el aviso dos veces
    await pool.query('INSERT INTO sismos_avisados (id, magnitud, lugar, hora) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING', [
      s.id,
      s.magnitud,
      s.lugar,
      new Date(s.hora),
    ])
    await clavesVapid(pool)
    const { rows } = await pool.query(
      `SELECT DISTINCT p.id, p.endpoint, p.p256dh, p.auth
       FROM push_subscriptions p
       JOIN push_subscription_comunas c ON c.subscription_id = p.id
       JOIN comunas k ON k.cut = c.comuna_cut
       WHERE ST_DWithin(k.geom::geography, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)`,
      [s.lng, s.lat, radioKm(s.magnitud) * 1000],
    )
    const r = rows.length
      ? await enviarALista(pool, rows, JSON.stringify(mensajeSismo(s, app)), { enviar, opciones: { TTL: 3600, urgency: 'high', topic: `sismo-${s.id}`.slice(0, 32) } })
      : { enviadas: 0 }
    const latencia = Math.round((Date.now() - s.hora) / 1000)
    await pool.query('UPDATE sismos_avisados SET enviadas = $2, latencia_s = $3 WHERE id = $1', [s.id, r.enviadas, latencia])
    resumen.push({ id: s.id, magnitud: s.magnitud, enviadas: r.enviadas, latencia })
    revisados.add(s.id)
  }
  return resumen
}
