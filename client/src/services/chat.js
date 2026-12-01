// Chat por comuna: lectura, envío, denuncias y borrado de mensajes propios.
import { API_URL } from './reportes'
import { cabeceraSesion, cerrarSesion } from './sesion'

export const LARGO_MAXIMO = 500

async function pedir(ruta, opciones = {}) {
  let r
  try {
    r = await fetch(`${API_URL}/api/chat${ruta}`, {
      ...opciones,
      headers: { 'content-type': 'application/json', ...cabeceraSesion(), ...(opciones.headers ?? {}) },
    })
  } catch {
    throw new Error('No hay conexión. Revisa tu señal.')
  }
  const d = await r.json().catch(() => ({}))
  if (r.status === 401) cerrarSesion()
  if (!r.ok) throw new Error(d.error ?? `El servidor respondió ${r.status}`)
  return d
}

const revivir = (m) => ({ ...m, hora: new Date(m.hora) })

/** Mensajes de la comuna y si está en modo lento (segundos entre mensajes; 0 = normal). */
export async function leerMensajes(cut, antes) {
  const { mensajes, lento = 0 } = await pedir(`/${cut}${antes ? `?antes=${antes}` : ''}`)
  return { mensajes: mensajes.map(revivir), lento }
}

/** Envía un mensaje. El servidor puede tapar groserías u ocultar datos personales: lo informa en `aviso`. */
export async function enviarMensaje(cut, texto) {
  const { mensaje, datosOcultos = false, censurado = false, lento = 0 } = await pedir(`/${cut}`, { method: 'POST', body: JSON.stringify({ texto }) })
  return { mensaje: revivir(mensaje), aviso: { datosOcultos, censurado }, lento }
}

export const denunciarMensaje = (id) => pedir(`/mensajes/${id}/denunciar`, { method: 'POST' })
export const borrarMensaje = (id) => pedir(`/mensajes/${id}`, { method: 'DELETE' })
export { revivir as revivirMensaje }

// ---- Fotos ----
const MAX_FOTO = 580 * 1024

/** Achica la foto en el teléfono antes de enviarla: lado mayor 1280 px, JPEG, menos de ~580 KB. */
export async function achicarFoto(archivo) {
  if (!/^image\//.test(archivo?.type ?? '')) throw new Error('Eso no es una foto.')
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null)
  if (!bmp) throw new Error('No pude abrir esa foto. Prueba con otra.')
  for (const lado of [1280, 1024, 800]) {
    const k = Math.min(1, lado / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k)
    c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    for (const q of [0.82, 0.7, 0.58]) {
      const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q))
      if (b && b.size <= MAX_FOTO) return b
    }
  }
  throw new Error('La foto es muy pesada. Prueba con otra.')
}

/** Envía una foto (ya achicada) con un pie de foto opcional. */
export async function enviarFoto(cut, blob, texto = '') {
  const q = texto.trim() ? `?texto=${encodeURIComponent(texto.trim())}` : ''
  const { mensaje, datosOcultos = false, censurado = false, lento = 0 } = await pedir(`/${cut}/foto${q}`, { method: 'POST', body: blob, headers: { 'content-type': 'image/jpeg' } })
  return { mensaje: revivir(mensaje), aviso: { datosOcultos, censurado }, lento }
}

/** La foto de un mensaje como URL local (se pide con la sesión, por eso no va directo en <img src>). */
const fotos = new Map()
export async function urlFoto(id) {
  if (fotos.has(id)) return fotos.get(id)
  const r = await fetch(`${API_URL}/api/chat/mensajes/${id}/foto`, { headers: cabeceraSesion() })
  if (!r.ok) throw new Error('La foto ya no está disponible')
  const u = URL.createObjectURL(await r.blob())
  fotos.set(id, u)
  return u
}
