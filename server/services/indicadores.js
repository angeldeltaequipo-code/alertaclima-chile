// Indicadores económicos del día (dólar, euro, UF, UTM) para que ZUMI responda con el valor oficial
// y no «de memoria». Fuente: mindicador.cl, API pública y gratuita que publica los valores del
// Banco Central de Chile. Se guarda una hora en memoria; si no responde, ZUMI sigue sin el dato.

const URL_INDICADORES = 'https://mindicador.cl/api'
const VIGENCIA_MS = 60 * 60 * 1000

export const INDICADOR = /\b(d[oó]lar(es)?|euro(s)?|uf|unidad de fomento|utm)\b/i
export const esIndicador = (p) => INDICADOR.test(String(p ?? ''))

let guardado = null // { en, datos }

const pesos = (n, dec = 2) =>
  `$${Number(n).toLocaleString('es-CL', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`

/** Texto corto con los valores de hoy, listo para ir en los datos de la pregunta. */
export function textoIndicadores(d) {
  if (!d) return null
  const partes = []
  if (d.dolar?.valor) partes.push(`dólar observado ${pesos(d.dolar.valor)}`)
  if (d.euro?.valor) partes.push(`euro ${pesos(d.euro.valor)}`)
  if (d.uf?.valor) partes.push(`UF ${pesos(d.uf.valor)}`)
  if (d.utm?.valor) partes.push(`UTM ${pesos(d.utm.valor, 0)}`)
  if (!partes.length) return null
  const fecha = d.dolar?.fecha ?? d.uf?.fecha ?? d.fecha
  const dia = fecha
    ? new Date(fecha).toLocaleDateString('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'long' })
    : null
  return `Valores oficiales del Banco Central${dia ? ` (al ${dia})` : ''}: ${partes.join('; ')}.`
}

/** Valores del día (con una hora de memoria). Devuelve null si la fuente no responde. */
export async function indicadoresHoy({ fetchFn = fetch, ahora = Date.now() } = {}) {
  if (guardado && ahora - guardado.en < VIGENCIA_MS) return guardado.datos
  try {
    const r = await fetchFn(URL_INDICADORES, { signal: AbortSignal.timeout(3500) })
    if (!r.ok) throw new Error(`mindicador respondió ${r.status}`)
    const datos = await r.json()
    if (!datos?.dolar?.valor && !datos?.uf?.valor) throw new Error('mindicador sin valores')
    guardado = { en: ahora, datos }
    return datos
  } catch (e) {
    console.warn('Indicadores: no se pudieron leer', e.message)
    // si hay un valor de hace poco (menos de un día), sirve igual
    return guardado && ahora - guardado.en < 24 * VIGENCIA_MS ? guardado.datos : null
  }
}

export function _olvidarIndicadores() {
  guardado = null
}
