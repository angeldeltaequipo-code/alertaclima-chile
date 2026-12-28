// El aliado que trajo a esta persona (almacén o vendedor con su QR: zumichile.com/z/?a=CODIGO).
// - La página del QR guarda el código en el teléfono; la app también lo toma de ?a= en la dirección.
// - Gana el primero: un QR escaneado después no lo cambia.
// - Cuando la persona crea su cuenta (o ya la tiene), se le avisa al servidor una sola vez.
import { API_URL } from './reportes'

const CLAVE = 'ac:afiliado'
const ENVIADO = 'ac:afiliado-enviado'
const limpio = (c) =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16)

export function leerAliado() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null')?.codigo ?? null
  } catch {
    return null
  }
}

/** Al abrir la app: si llegó con ?a=CODIGO y aún no hay aliado, se guarda. */
export function tomarAliadoDeLaDireccion() {
  try {
    const c = limpio(new URLSearchParams(location.search).get('a'))
    if (c.length >= 3 && !localStorage.getItem(CLAVE)) localStorage.setItem(CLAVE, JSON.stringify({ codigo: c, t: Date.now() }))
  } catch {
    /* sin almacenamiento */
  }
}

/**
 * App de Android instalada desde Google Play por el QR de un almacén: Play entrega «afiliado=CODIGO»
 * (el «referrer» de la instalación). Se lee una sola vez, en la primera apertura.
 */
export async function tomarAliadoDeLaInstalacion() {
  try {
    const { Capacitor } = await import('@capacitor/core')
    if (Capacitor.getPlatform?.() !== 'android' || localStorage.getItem('ac:referrer-leido')) return
    localStorage.setItem('ac:referrer-leido', '1')
    const { InstallReferrer } = await import('@capgo/capacitor-install-referrer')
    const { referrer } = await InstallReferrer.getReferrer()
    const q = new URLSearchParams(decodeURIComponent(referrer ?? ''))
    // de qué anuncio, publicación o página vino la instalación (utm_…): se guarda para el panel
    const fuente = q.get('utm_source')
    if (fuente) {
      const { anotarOrigen } = await import('./rastro')
      anotarOrigen(fuente, q.get('utm_medium'), q.get('utm_campaign'), q.get('utm_content'))
    }
    const c = limpio(q.get('afiliado'))
    if (c.length >= 3 && !localStorage.getItem(CLAVE)) localStorage.setItem(CLAVE, JSON.stringify({ codigo: c, t: Date.now() }))
  } catch {
    /* sin Play o sin referrer */
  }
}

/** Con la cuenta abierta: asigna el aliado en el servidor (una vez). */
export async function enviarAliado(token) {
  const codigo = leerAliado()
  if (!codigo || !token || !API_URL) return
  try {
    if (localStorage.getItem(ENVIADO) === codigo) return
    const r = await fetch(`${API_URL}/api/aliados/mio`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ codigo }),
    })
    if (r.ok) localStorage.setItem(ENVIADO, codigo)
  } catch {
    /* se reintenta la próxima vez */
  }
}
