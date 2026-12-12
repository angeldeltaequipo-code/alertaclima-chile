// Cortes de luz por comuna (datos de la SEC, a través del servidor de ZUMI).
import { API_URL } from './reportes'

export { formatoClientes, rumbo, fraseLuz } from './luzFrases.js'

export const URL_SEC = 'https://apps.sec.cl/INTONLINEv1/index.aspx'

/** { hora, total, comuna: {nombre, clientes}|null, region, top, tendencia, fuente, url, viejo } */
export async function cortesDeComuna(cut, { signal } = {}) {
  const r = await fetch(`${API_URL}/api/luz${cut ? `?cut=${encodeURIComponent(cut)}` : ''}`, { signal })
  if (!r.ok) throw new Error('No pude revisar la SEC ahora.')
  return r.json()
}
