// Planes: Gratis, «ZUMI+» (individual) y «ZUMI Familia». El servidor decide los límites y si el cobro está activo.
// Cobro: compras de la tienda en la app de iPhone y Android (RevenueCat). El cobro web (Flow) queda apagado.
import { API_URL } from './reportes'
import { sesionActual } from './sesion'
import { esNativa, plataforma } from './nativo'
import { idInstalacion } from './metricas'
import { fijarCobro } from './estadoCobro'

const conSesion = () => {
  const t = sesionActual()?.token
  const inst = idInstalacion()
  // el teléfono va en cada pedido: la prueba gratis es una sola vez por cuenta y por teléfono
  return { ...(t ? { authorization: `Bearer ${t}` } : {}), ...(inst ? { 'x-zumi-instalacion': inst } : {}) }
}

export const LIMITES_LIBRES = { comunas: 10, familiares: 5, zumiDia: 300 }

export async function configPlanes() {
  if (!API_URL) return { cobroActivo: false }
  const r = await fetch(`${API_URL}/api/planes`)
  if (!r.ok) throw new Error('planes')
  const d = await r.json()
  fijarCobro(d?.cobroActivo)
  return d
}

export async function miPlan() {
  if (!API_URL || !sesionActual()?.token) return null
  const r = await fetch(`${API_URL}/api/planes/yo`, { headers: conSesion(), cache: 'no-store' })
  if (!r.ok) return null
  return r.json()
}

async function enviar(ruta, cuerpo) {
  const r = await fetch(`${API_URL}/api/planes${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json', ...conSesion() }, body: JSON.stringify(cuerpo ?? {}) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'No se pudo completar. Inténtalo de nuevo.')
  return d
}

/** Web: abre la página de Flow para registrar la tarjeta; al volver, la suscripción queda creada. */
export async function pagarEnWeb(plan, periodo, correo) {
  const { url } = await enviar('/web', { plan, periodo, correo })
  window.location.href = url
}

export const cancelarWeb = () => enviar('/cancelar')

/** Después de comprar o restaurar en la tienda: el servidor confirma con RevenueCat al tiro. */
export const sincronizarTienda = () => enviar('/sincronizar-tienda')

/** Prueba gratis sin tarjeta (una sola vez): al terminar vuelve sola al plan Gratis. */
export const empezarPruebaGratis = (plan) => enviar('/prueba', { plan })

// ---------- Plan Familia compartido (hasta 5 personas) ----------
export async function planCompartido() {
  const r = await fetch(`${API_URL}/api/planes/compartido`, { headers: conSesion(), cache: 'no-store' })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error ?? 'No se pudo cargar.')
  return d
}
export const sacarDelPlan = (id) => enviar('/compartido/sacar', { id })
export const salirDelPlan = () => enviar('/compartido/salir')
export const unirseAlPlan = (codigo) => enviar('/compartido/unirse', { codigo })

const K_CODIGO = 'ac:plan-codigo'
/** ¿Abrió la app con el enlace de invitación al plan (?codigo=…)? Se guarda hasta que tenga cuenta. */
export function codigoPendiente() {
  try {
    const q = new URLSearchParams(location.search).get('codigo')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    if (q?.length === 8) localStorage.setItem(K_CODIGO, q)
    return localStorage.getItem(K_CODIGO)
  } catch {
    return null
  }
}
export const olvidarCodigo = () => {
  try {
    localStorage.removeItem(K_CODIGO)
  } catch {
    /* sin almacenamiento */
  }
}

// ---------- App de tiendas (RevenueCat) ----------
// La de Android es la clave pública del SDK de RevenueCat: va dentro de la app, no es secreta.
const CLAVES_RC = {
  ios: import.meta.env.VITE_RC_IOS,
  android: import.meta.env.VITE_RC_ANDROID || 'goog_KxCEdUhYXyAPMmzhVZTCixFZANu',
}
export const compraEnApp = () => esNativa() && Boolean(CLAVES_RC[plataforma()])

let rcListo = null
async function revenueCat(usuarioId) {
  const { Purchases } = await import('@revenuecat/purchases-capacitor')
  if (!rcListo) rcListo = Purchases.configure({ apiKey: CLAVES_RC[plataforma()], appUserID: usuarioId ? `u:${usuarioId}` : undefined })
  await rcListo
  if (usuarioId) await Purchases.logIn({ appUserID: `u:${usuarioId}` }).catch(() => {})
  return Purchases
}

/**
 * Precios de la tienda (en la moneda del teléfono) para mostrarlos tal cual.
 * En RevenueCat: oferta «zumi» (ZUMI+) y oferta «familia» (o la oferta actual), cada una con paquete
 * mensual y anual; derechos (entitlements) «zumi» y «familia».
 */
export async function ofertasTienda(usuarioId) {
  const P = await revenueCat(usuarioId)
  const { current, all = {} } = await P.getOfferings()
  const de = (oferta) => {
    const paquetes = oferta?.availablePackages ?? []
    const buscar = (tipo) => paquetes.find((p) => p.packageType === tipo) ?? null
    return { mensual: buscar('MONTHLY'), anual: buscar('ANNUAL') }
  }
  return { zumi: de(all.zumi), familia: de(all.familia ?? current) }
}

const tienePlan = (info) => Boolean(info?.entitlements?.active?.familia || info?.entitlements?.active?.zumi)

export async function comprarEnTienda(usuarioId, paquete) {
  const P = await revenueCat(usuarioId)
  try {
    const { customerInfo } = await P.purchasePackage({ aPackage: paquete })
    return tienePlan(customerInfo)
  } catch (e) {
    if (e?.userCancelled || e?.code === '1') return false
    throw new Error('La tienda no pudo completar la compra. Inténtalo de nuevo.')
  }
}

/** Apple y Google exigen un botón para recuperar compras hechas antes. */
export async function restaurarCompras(usuarioId) {
  const P = await revenueCat(usuarioId)
  const { customerInfo } = await P.restorePurchases()
  return tienePlan(customerInfo)
}

/** Para cambiar o cancelar una suscripción de tienda se abre la página de la tienda. */
export const gestionarEnTienda = () =>
  window.open(plataforma() === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions', '_blank')

/** Abre la pantalla de planes desde cualquier parte (con el motivo que la gatilló). */
export const abrirPlanes = (motivo = 'general') => window.dispatchEvent(new CustomEvent('ac:abrir-planes', { detail: motivo }))
