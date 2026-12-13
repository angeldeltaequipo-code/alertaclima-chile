// Cortes de luz por comuna (datos de la SEC).
// La SEC bloquea las conexiones desde fuera de Chile y el servidor de ZUMI está en EE.UU., así que:
//   1. se pregunta al servidor (sirve si algún día tiene acceso);
//   2. en la app de Android, el teléfono (que está en Chile) consulta la SEC directo por el canal
//      nativo (sin las restricciones del navegador) y el servidor solo lo ordena y se lo devuelve.
import { API_URL } from './reportes'
import { esNativa } from './nativo'

export { formatoClientes, rumbo, fraseLuz } from './luzFrases.js'

export const URL_SEC = 'https://apps.sec.cl/INTONLINEv1/index.aspx'
const BASE_SEC = 'https://apps.sec.cl/INTONLINEv1/'
const VIGENCIA_MS = 10 * 60e3

let crudo = null // { en, serie, porComuna }: lo último que trajo el teléfono
let servidorFalloEn = 0

async function pedirSec(ruta, data = {}) {
  const { CapacitorHttp } = await import('@capacitor/core')
  const r = await CapacitorHttp.request({
    url: `${BASE_SEC}${ruta}`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
    data,
    connectTimeout: 12000,
    readTimeout: 12000,
  })
  if (r.status !== 200) throw new Error(`SEC ${ruta} respondió ${r.status}`)
  return typeof r.data === 'string' ? JSON.parse(r.data) : r.data
}

/** Trae de la SEC, desde el teléfono, la serie del país y las comunas con corte en la última hora. */
async function secDesdeTelefono() {
  if (crudo && Date.now() - crudo.en < VIGENCIA_MS) return crudo
  const serie = await pedirSec('ClientesAfectados/Get')
  const u = Array.isArray(serie) ? serie[serie.length - 1] : null
  if (!u) throw new Error('SEC sin datos')
  const porComuna = await pedirSec('ClientesAfectados/GetPorFecha', { anho: u.anho, mes: u.mes, dia: u.dia, hora: u.hora })
  // solo lo necesario (pesa menos al mandarlo a ordenar)
  crudo = {
    en: Date.now(),
    serie: serie.slice(-30).map(({ anho, mes, dia, hora, clientes_afectados }) => ({ anho, mes, dia, hora, clientes_afectados })),
    porComuna: (Array.isArray(porComuna) ? porComuna : [])
      .filter((c) => Number(c?.CLIENTES_AFECTADOS) > 0)
      .map(({ NOMBRE_REGION, NOMBRE_COMUNA, CLIENTES_AFECTADOS }) => ({ NOMBRE_REGION, NOMBRE_COMUNA, CLIENTES_AFECTADOS })),
  }
  return crudo
}

/** { hora, total, comuna: {nombre, clientes}|null, region, top, tendencia, fuente, url, viejo } */
export async function cortesDeComuna(cut, { signal } = {}) {
  const q = cut ? `?cut=${encodeURIComponent(cut)}` : ''
  const nativa = esNativa()
  // si el servidor ya falló hace poco, el teléfono va directo a la SEC
  if (!nativa || Date.now() - servidorFalloEn > VIGENCIA_MS) {
    try {
      const r = await fetch(`${API_URL}/api/luz${q}`, {
        signal: nativa ? AbortSignal.any([signal, AbortSignal.timeout(4000)].filter(Boolean)) : signal,
      })
      if (r.ok) return await r.json()
      if (!nativa) throw new Error('No pude revisar la SEC ahora.')
    } catch (e) {
      if (!nativa || signal?.aborted) throw e
    }
    servidorFalloEn = Date.now()
  }
  const { serie, porComuna } = await secDesdeTelefono()
  const r = await fetch(`${API_URL}/api/luz/interpretar${q}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ serie, porComuna }),
    signal,
  })
  if (!r.ok) throw new Error('No pude revisar la SEC ahora.')
  return r.json()
}
