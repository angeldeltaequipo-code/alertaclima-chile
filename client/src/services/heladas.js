// Alerta de heladas para el campo: un predio (punto + umbral) ligado a los avisos de este teléfono.
import { API_URL } from './reportes'
import { endpointActual, activar, comunasSuscritas, permiso } from './notificaciones'

const K = 'ac:predio-helada'
export const predioGuardado = () => {
  try {
    return JSON.parse(localStorage.getItem(K) ?? 'null')
  } catch {
    return null
  }
}
const guardarLocal = (p) => {
  try {
    if (p) localStorage.setItem(K, JSON.stringify(p))
    else localStorage.removeItem(K)
  } catch {
    /* sin almacenamiento */
  }
}

/** Activa la alerta: si no hay avisos todavía, los activa para la comuna y luego registra el predio. */
export async function activarHelada({ lat, lng, nombre, umbral, comuna }) {
  let endpoint = await endpointActual().catch(() => null)
  if (!endpoint) {
    await activar(comuna ? [comuna] : comunasSuscritas())
    endpoint = await endpointActual()
  }
  const r = await fetch(`${API_URL}/api/heladas`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lat, lng, nombre, umbral, endpoint }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? 'No se pudo guardar el predio')
  guardarLocal(j.predio)
  return j
}

export async function desactivarHelada() {
  const endpoint = await endpointActual().catch(() => null)
  guardarLocal(null)
  if (!endpoint) return
  await fetch(`${API_URL}/api/heladas`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint }) }).catch(() => {})
}

export const avisosListos = () => permiso() === 'granted'
