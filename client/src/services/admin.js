// Llamadas del panel de administración. La clave se guarda solo mientras la pestaña
// está abierta (sessionStorage), nunca en el almacenamiento permanente.
import { API_URL, ErrorApi } from './reportes'

const CLAVE = 'ac:admin'

export const claveGuardada = () => {
  try {
    return sessionStorage.getItem(CLAVE)
  } catch {
    return null
  }
}
export const guardarClave = (v) => {
  try {
    if (v) sessionStorage.setItem(CLAVE, v)
    else sessionStorage.removeItem(CLAVE)
  } catch {
    /* sin almacenamiento */
  }
}

async function pedir(ruta, clave, opciones = {}) {
  let r
  try {
    r = await fetch(`${API_URL}/api/admin${ruta}`, {
      ...opciones,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${clave}` },
    })
  } catch {
    throw new ErrorApi('No hay conexión con el servidor. Si estuvo inactivo, puede tardar un minuto en despertar.', 0)
  }
  const cuerpo = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorApi(cuerpo.error ?? `El servidor respondió ${r.status}`, r.status)
  return cuerpo
}

export const verificar = (clave) => pedir('/sesion', clave)
export const listar = (clave) => pedir('/alertas', clave)
export const crear = (clave, datos) => pedir('/alertas', clave, { method: 'POST', body: JSON.stringify(datos) })
export const actualizar = (clave, id, datos) =>
  pedir(`/alertas/${id}`, clave, { method: 'PATCH', body: JSON.stringify(datos) })
export const bitacora = (clave) => pedir('/bitacora', clave)

// ---- Moderación del chat ----
export const chatDenunciados = (clave) => pedir('/chat/denunciados', clave)
/** Foto de un mensaje denunciado (aunque esté oculto), como URL local. */
export async function fotoChatAdmin(clave, id) {
  const r = await fetch(`${API_URL}/api/admin/chat/mensajes/${id}/foto`, { headers: { authorization: `Bearer ${clave}` } })
  if (!r.ok) throw new ErrorApi('Sin foto', r.status)
  return URL.createObjectURL(await r.blob())
}
export const moderarMensaje = (clave, id, ocultar) => pedir(`/chat/mensajes/${id}`, clave, { method: 'POST', body: JSON.stringify({ ocultar }) })
export const bloquearUsuario = (clave, id, bloquear, motivo) =>
  pedir(`/usuarios/${id}/bloqueo`, clave, { method: 'POST', body: JSON.stringify({ bloquear, motivo }) })

// ---- Ingresos (plan Familia) ----
export const metricasPlanes = (clave) => pedir('/planes/metricas', clave)
export const regalarPlan = (clave, usuarioId, dias) => pedir('/planes/cortesia', clave, { method: 'POST', body: JSON.stringify({ usuarioId, dias }) })

// Programa de aliados (almacenes y vendedores con su QR)
export const listarAliados = (clave) => pedir('/aliados', clave)
export const crearAliado = (clave, datos) => pedir('/aliados', clave, { method: 'POST', body: JSON.stringify(datos) })
export const cambiarAliado = (clave, id, datos) => pedir(`/aliados/${id}`, clave, { method: 'PATCH', body: JSON.stringify(datos) })
