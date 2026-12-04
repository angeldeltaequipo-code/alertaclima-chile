// Cuando 3 vecinos confirman un reporte (humo en el cerro, calle anegada, camino cortado…), ZUMI se lo
// cuenta a todos los que siguen esa comuna: información verificada por la propia gente, antes que la oficial.
import { CATEGORIAS } from './reportes.js'
import { enviarALista, enviarUniversal } from './notificaciones.js'

export async function avisarComunaReporte(pool, reporte, { enviar = enviarUniversal, urlApp } = {}) {
  if (!reporte?.comuna_cut) return { enviadas: 0 }
  const { rows: c } = await pool.query('SELECT nombre FROM comunas WHERE cut = $1', [reporte.comuna_cut])
  const comuna = c[0]?.nombre ?? 'tu comuna'
  const { rows } = await pool.query(
    `SELECT DISTINCT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s JOIN push_subscription_comunas pc ON pc.subscription_id = s.id
     WHERE pc.comuna_cut = $1 AND s.fallos < 5`,
    [reporte.comuna_cut],
  )
  const que = CATEGORIAS[reporte.categoria] ?? 'Peligro'
  const app = urlApp ?? process.env.APP_URL ?? 'https://zumichile.com/app/'
  const mensaje = JSON.stringify({
    titulo: `👀 ${reporte.confirmaciones} vecinos confirman: ${que.toLowerCase()} en ${comuna}`,
    cuerpo: reporte.descripcion ? String(reporte.descripcion).slice(0, 120) : 'Reporte vecinal confirmado. Ábrelo en el mapa de ZUMI.',
    nivel: 'amarilla',
    grave: false,
    url: `${app}#reporte=${reporte.id}`,
    etiqueta: `vecinos-${reporte.id}`,
    tipo: 'vecinos',
  })
  const r = await enviarALista(pool, rows, mensaje, { enviar, opciones: { TTL: 2 * 3600, urgency: 'high', topic: `vecinos-${reporte.id}`.slice(0, 32) } })
  await pool.query('INSERT INTO admin_log (accion, detalle) VALUES ($1, $2)', ['vecinos:avisar', { reporte: String(reporte.id), comuna: reporte.comuna_cut, ...r }]).catch(() => {})
  return r
}
