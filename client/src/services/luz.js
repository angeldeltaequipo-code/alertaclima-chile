// Cortes de luz por comuna (datos de la SEC, a través del servidor de ZUMI).
import { API_URL } from './reportes'

export const URL_SEC = 'https://apps.sec.cl/INTONLINEv1/index.aspx'

/** { hora, total, comuna: {nombre, clientes}|null, region, top, tendencia, fuente, url, viejo } */
export async function cortesDeComuna(cut, { signal } = {}) {
  const r = await fetch(`${API_URL}/api/luz${cut ? `?cut=${encodeURIComponent(cut)}` : ''}`, { signal })
  if (!r.ok) throw new Error('No pude revisar la SEC ahora.')
  return r.json()
}

const miles = (n) => Number(n || 0).toLocaleString('es-CL')
export const formatoClientes = (n) => `${miles(n)} ${Number(n) === 1 ? 'cliente' : 'clientes'}`

/** ¿Va subiendo o bajando? Compara el total del país con el de hace 3 horas. */
export function rumbo(tendencia = []) {
  if (tendencia.length < 4) return null
  const ahora = tendencia[tendencia.length - 1].clientes
  const antes = tendencia[tendencia.length - 4].clientes
  if (!antes && !ahora) return null
  const cambio = (ahora - antes) / Math.max(antes, 1)
  if (cambio > 0.15) return 'subiendo'
  if (cambio < -0.15) return 'bajando'
  return 'estable'
}

/** Frase corta para ZUMI (chat y voz). */
export function fraseLuz(d, nombreComuna = 'tu comuna') {
  if (!d) return null
  const hora = d.hora ? new Date(d.hora).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) : null
  const cuando = hora ? ` (dato de la SEC de las ${hora})` : ' (dato de la SEC)'
  if (d.comuna)
    return `En ${d.comuna.nombre === nombreComuna ? nombreComuna : d.comuna.nombre} hay ${formatoClientes(d.comuna.clientes)} sin luz${cuando}. En todo Chile son ${miles(d.total)}.`
  return `La SEC no reporta cortes de luz en ${nombreComuna}${cuando}. En todo Chile hay ${miles(d.total)} clientes sin luz.`
}
