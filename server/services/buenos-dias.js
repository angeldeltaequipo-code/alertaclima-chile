// «Buenos días de ZUMI»: a las 7 de la mañana (hora de Chile), un aviso corto por comuna con el clima del
// día y la alerta vigente si la hay. Lo que hace que la gente abra ZUMI todos los días.
import { alertasDeComuna } from './alertas.js'
import { enviarALista, enviarUniversal } from './notificaciones.js'
import { centroComuna, describirCielo } from './parte.js'
import { pronosticoPunto, resumirDia } from './pronostico.js'
import { fechaChile, horaChile } from './heladas.js'

const NIVEL = { preventiva: 'alerta preventiva', amarilla: 'alerta amarilla', roja: 'alerta roja', evacuacion: 'evacuación' }

/** El texto del saludo (puro, para probarlo). */
export function redactarBuenosDias({ comuna, hoy, alertas = [] }) {
  const partes = []
  if (hoy) {
    partes.push(`${comuna}: ${describirCielo(hoy.codigo)}, máxima ${Math.round(hoy.max)}° y mínima ${Math.round(hoy.min)}°.`)
    if (hoy.lluvia >= 50) partes.push(`Lluvia probable (${Math.round(hoy.lluvia)} %): lleva paraguas.`)
    else if (hoy.max >= 32) partes.push('Mucho calor: agua a mano y sombra al mediodía.')
    else if (hoy.min <= 1) partes.push('Madrugada con riesgo de helada.')
    else if (hoy.viento >= 45) partes.push(`Viento fuerte, ráfagas de ${Math.round(hoy.viento)} km/h.`)
  } else {
    partes.push(`${comuna}: no pude leer el pronóstico, pero aquí estoy.`)
  }
  const a = alertas.find((x) => !x.sin_confirmar)
  if (a) partes.push(`Ojo: ${NIVEL[a.nivel] ?? 'alerta'} de SENAPRED por ${String(a.amenaza ?? a.titulo ?? '').toLowerCase()}.`)
  else partes.push('Sin alertas oficiales.')
  return partes.join(' ')
}

export async function fijarBuenosDias(db, endpoint, activo) {
  const { rowCount } = await db.query('UPDATE push_subscriptions SET manana = $2 WHERE endpoint = $1', [String(endpoint ?? ''), Boolean(activo)])
  return rowCount > 0
}

export async function buenosDiasDe(db, endpoint) {
  const { rows } = await db.query('SELECT manana FROM push_subscriptions WHERE endpoint = $1', [String(endpoint ?? '')])
  return rows[0]?.manana ?? false
}

/** Manda los saludos pendientes de hoy (solo entre las 7:00 y las 7:59 de Chile). */
export async function enviarBuenosDias(pool, { fetchFn = fetch, enviar = enviarUniversal, ahora = new Date(), urlApp } = {}) {
  if (horaChile(ahora) !== 7) return { comunas: 0, enviados: 0 }
  const hoy = fechaChile(ahora)
  const { rows } = await pool.query(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth, (SELECT pc.comuna_cut FROM push_subscription_comunas pc WHERE pc.subscription_id = s.id ORDER BY pc.comuna_cut LIMIT 1) AS cut
     FROM push_subscriptions s WHERE s.manana AND s.fallos < 5 AND s.manana_enviado IS DISTINCT FROM $1::date LIMIT 5000`,
    [hoy],
  )
  const porComuna = new Map()
  for (const s of rows) if (s.cut) (porComuna.get(s.cut) ?? porComuna.set(s.cut, []).get(s.cut)).push(s)
  const app = urlApp ?? process.env.APP_URL ?? 'https://zumichile.com/app/'
  let enviados = 0
  for (const [cut, subs] of porComuna) {
    try {
      const c = await centroComuna(pool, cut)
      if (!c) continue
      let hoyD = null
      try {
        const pr = await pronosticoPunto(c.lat, c.lng, fetchFn)
        hoyD = resumirDia(pr.horas, hoy)
      } catch {
        hoyD = null
      }
      const alertas = await alertasDeComuna(pool, cut).catch(() => [])
      const cuerpo = redactarBuenosDias({ comuna: c.nombre, hoy: hoyD, alertas })
      const m = JSON.stringify({ titulo: '☀️ Buenos días, dice ZUMI', cuerpo, nivel: 'preventiva', grave: false, url: `${app}?de=manana#dia`, etiqueta: `manana-${hoy}`, tipo: 'manana' })
      const r = await enviarALista(pool, subs, m, { enviar, opciones: { TTL: 3 * 3600, urgency: 'normal', topic: 'buenos-dias' } })
      enviados += r.enviadas
      await pool.query('UPDATE push_subscriptions SET manana_enviado = $1 WHERE id = ANY($2::bigint[])', [hoy, subs.map((s) => s.id)])
    } catch (e) {
      console.error('Buenos días:', cut, e.message)
    }
  }
  return { comunas: porComuna.size, enviados }
}
