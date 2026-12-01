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
