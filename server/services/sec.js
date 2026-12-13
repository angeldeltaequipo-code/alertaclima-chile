// Cortes de luz de la SEC (Superintendencia de Electricidad y Combustibles), por comuna y casi en vivo.
// Usa el mismo servicio público que alimenta su página «Interrupciones en Línea»
// (https://apps.sec.cl/INTONLINEv1/index.aspx):
//   POST ClientesAfectados/Get          -> [{anho, mes, dia, hora, clientes_afectados}]  (total país, hora a hora)
//   POST ClientesAfectados/GetPorFecha  -> [{NOMBRE_REGION, NOMBRE_COMUNA, CLIENTES_AFECTADOS}] (esa hora)
// «Clientes» son medidores (casas, locales): es la unidad que usa la SEC.
import { cutDeComuna } from './intensidades.js'
import { COMUNAS } from './senapred.js'

const NOMBRE_OFICIAL = new Map(COMUNAS.map((c) => [c.cut, c.nombre]))

const BASE = 'https://apps.sec.cl/INTONLINEv1/'
export const URL_SEC = `${BASE}index.aspx`
const CACHE_MS = 10 * 60e3
const TIEMPO_MAX_MS = 12e3

const estado = { datos: null, en: 0, error: null, falloEn: 0, pidiendo: null }
const ESPERA_TRAS_FALLO_MS = 5 * 60e3 // la SEC bloquea al servidor (fuera de Chile): no se reintenta en cada pregunta

async function pedir(fetchFn, ruta, cuerpo = {}) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), TIEMPO_MAX_MS)
  try {
    const r = await fetchFn(`${BASE}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: ctl.signal,
    })
    if (!r.ok) throw new Error(`SEC ${ruta} respondió ${r.status}`)
    return await r.json()
  } finally {
    clearTimeout(t)
  }
}

/** La hora de la SEC (Chile) como instante. Sus horas vienen en hora local de Chile. */
export function horaSec({ anho, mes, dia, hora }) {
  // Chile continental: UTC-3 en verano (sept-abr) y UTC-4 en invierno. Se calcula con la zona real.
  const aprox = Date.UTC(anho, mes - 1, dia, hora)
  const enChile = new Date(new Date(aprox).toLocaleString('en-US', { timeZone: 'America/Santiago' }))
  const enUtc = new Date(new Date(aprox).toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(aprox + (enUtc - enChile)).toISOString()
}

/** Ordena la respuesta de la SEC: comunas con su código oficial, de más a menos afectadas. */
export function interpretarSec(serie, porComuna) {
  const ultima = Array.isArray(serie) && serie.length ? serie[serie.length - 1] : null
  const comunas = (Array.isArray(porComuna) ? porComuna : [])
    .map((c) => {
      const cut = cutDeComuna(c.NOMBRE_COMUNA)
      // la SEC escribe sin tildes («Longavi»): se usa el nombre oficial («Longaví»)
      return {
        cut,
        nombre: NOMBRE_OFICIAL.get(cut) ?? c.NOMBRE_COMUNA,
        region: c.NOMBRE_REGION,
        clientes: Number(c.CLIENTES_AFECTADOS) || 0,
      }
    })
    .filter((c) => c.clientes > 0)
    .sort((a, b) => b.clientes - a.clientes)
  // las últimas 24 horas del total nacional (para saber si va subiendo o bajando)
  const tendencia = (Array.isArray(serie) ? serie.slice(-24) : []).map((h) => ({
    hora: horaSec(h),
    clientes: Number(h.clientes_afectados) || 0,
  }))
  return {
    hora: ultima ? horaSec(ultima) : null,
    total: ultima ? Number(ultima.clientes_afectados) || 0 : comunas.reduce((s, c) => s + c.clientes, 0),
    comunas,
    tendencia,
    fuente: 'SEC',
    url: URL_SEC,
  }
}

/** Cortes de luz ahora (cache de 10 minutos; si la SEC falla, se devuelve lo último que se tuvo). */
export async function cortesLuz({ fetchFn = fetch, ahora = Date.now() } = {}) {
  if (estado.datos && ahora - estado.en < CACHE_MS) return estado.datos
  if (estado.pidiendo) return estado.pidiendo
  if (estado.error && ahora - estado.falloEn < ESPERA_TRAS_FALLO_MS) {
    if (estado.datos) return { ...estado.datos, viejo: true }
    throw new Error(`SEC no disponible (${estado.error})`)
  }
  estado.pidiendo = (async () => {
    try {
      const serie = await pedir(fetchFn, 'ClientesAfectados/Get')
      const u = serie?.[serie.length - 1]
      if (!u) throw new Error('SEC sin datos')
      const porComuna = await pedir(fetchFn, 'ClientesAfectados/GetPorFecha', {
        anho: u.anho,
        mes: u.mes,
        dia: u.dia,
        hora: u.hora,
      })
      estado.datos = interpretarSec(serie, porComuna)
      estado.en = ahora
      estado.error = null
      return estado.datos
    } catch (e) {
      estado.error = e.message
      estado.falloEn = ahora
      if (estado.datos) return { ...estado.datos, viejo: true }
      throw e
    } finally {
      estado.pidiendo = null
    }
  })()
  return estado.pidiendo
}

/** Resumen para una comuna: cuántos clientes sin luz hay ahí, en su región y en el país. */
export function luzDeComuna(datos, cut) {
  const c = datos.comunas.find((x) => x.cut === cut) ?? null
  const region = c ? datos.comunas.filter((x) => x.region === c.region).reduce((s, x) => s + x.clientes, 0) : null
  return {
    hora: datos.hora,
    total: datos.total,
    comuna: c ? { nombre: c.nombre, clientes: c.clientes } : null,
    region: c ? { nombre: c.region, clientes: region } : null,
    top: datos.comunas.slice(0, 5).map(({ cut: k, nombre, clientes }) => ({ cut: k, nombre, clientes })),
    tendencia: datos.tendencia,
    fuente: datos.fuente,
    url: datos.url,
    viejo: datos.viejo ?? false,
  }
}

export const estadoSec = () => ({ error: estado.error, hora: estado.datos?.hora ?? null })
/** Solo para pruebas. */
export const _reiniciarSec = () => Object.assign(estado, { datos: null, en: 0, error: null, falloEn: 0, pidiendo: null })
