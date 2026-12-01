// Datos de la comuna donde está la persona, para que ZUMI le cuente algo de su lugar apenas abre la app:
// historia, de dónde viene el nombre, cultura y patrimonio (Wikipedia en español, vía nuestro servidor),
// más lo que sale de los datos de la app (altura sobre el mar, la puesta de sol, lo imperdible de la región).
import { guardar, leer } from './almacen'
import { API_URL } from './reportes'
import { REGIONES } from './saber/chile'

const SEMANA = 7 * 24 * 3600e3

/** Frases de historia y cultura de la comuna (se guardan una semana en el teléfono). */
export async function historiaDeComuna(comuna) {
  if (!comuna?.nombre || !API_URL) return []
  const k = `lugar2:${comuna.cut ?? comuna.nombre}`
  const g = leer(k, null)
  if (g && Date.now() - g.en < SEMANA) return g.datos
  try {
    const region = String(comuna.region?.etiqueta ?? '').replace(/^Región (de(l)? )?/i, '')
    const q = new URLSearchParams({ cut: comuna.cut ?? '', nombre: comuna.nombre, region })
    const r = await fetch(`${API_URL}/api/lugar/datos?${q}`, { signal: AbortSignal.timeout(9000) })
    const d = r.ok ? await r.json() : { datos: [] }
    const datos = (d.datos ?? []).slice(0, 4)
    guardar(k, { datos, en: Date.now() })
    return datos
  } catch {
    return g?.datos ?? []
  }
}

/** Datos que salen de la propia app (sin internet extra). */
export function datosPropios({ comuna, elevacion, dias }) {
  const l = []
  const lugar = comuna?.nombre
  if (!lugar) return l
  const etiqueta = String(comuna.region?.etiqueta ?? '')
  const reg = REGIONES.find(([nombre]) => etiqueta.toLowerCase().includes(nombre.toLowerCase().replace(/^región /, '')))
  if (reg) l.push(`Estás en la ${etiqueta.replace(/^Región/, 'región')}. Algo que no te puedes perder: ${reg[3]}.`)
  if (elevacion != null && elevacion >= 50) l.push(`${lugar} está a unos ${Math.round(elevacion / 10) * 10} metros sobre el nivel del mar.`)
  const puesta = dias?.[0]?.puesta
  if (puesta instanceof Date && puesta > new Date()) l.push(`Hoy el sol se pone a las ${puesta.getHours()}:${String(puesta.getMinutes()).padStart(2, '0')}.`)
  return l
}
