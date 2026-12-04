// El parte diario de ZUMI para radios y municipios: un texto corto, en chileno, listo para leer al aire.
// Se arma con datos (Open-Meteo + alertas oficiales de la base), sin inteligencia artificial, para que
// sea confiable y salga igual aunque la IA esté ocupada. Se guarda 20 minutos por comuna.
import { alertasDeComuna } from './alertas.js'
import { ErrorValidacion } from './reportes.js'

const ZONA = 'America/Santiago'
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const NIVEL = { preventiva: 'alerta temprana preventiva', amarilla: 'alerta amarilla', roja: 'alerta roja', evacuacion: 'orden de evacuación' }

export function describirCielo(codigo) {
  if (codigo === 0) return 'despejado'
  if (codigo <= 2) return 'parcialmente nublado'
  if (codigo === 3) return 'nublado'
  if (codigo <= 48) return 'con neblina'
  if (codigo <= 57) return 'con llovizna'
  if (codigo <= 67) return 'con lluvia'
  if (codigo <= 77) return 'con nieve'
  if (codigo <= 82) return 'con chubascos'
  if (codigo <= 86) return 'con chubascos de nieve'
  return 'con tormenta eléctrica'
}

const cache = new Map()

// Centro de cada comuna: del mapa de la base si lo tiene; si no, del listado de la app (mismo repositorio).
let centros = null
async function centrosDeLaApp() {
  if (centros) return centros
  centros = new Map()
  try {
    const { readFile } = await import('node:fs/promises')
    const ruta = new URL('../../client/src/data/comunas.json', import.meta.url)
    const regiones = JSON.parse(await readFile(ruta, 'utf8'))
    for (const r of regiones) for (const c of r.comunas ?? []) if (c.centro) centros.set(c.cut, { nombre: c.nombre, region_nombre: r.nombre, lat: c.centro[0], lng: c.centro[1] })
  } catch {
    /* sin el listado: solo la base */
  }
  return centros
}

export async function centroComuna(db, cut) {
  let fila = null
  try {
    const { rows } = await db.query('SELECT nombre, region_nombre, ST_Y(ST_PointOnSurface(geom)) AS lat, ST_X(ST_PointOnSurface(geom)) AS lng FROM comunas WHERE cut = $1', [cut])
    fila = rows[0] ?? null
  } catch {
    fila = null
  }
  if (fila?.lat != null && fila?.lng != null) return fila
  const c = (await centrosDeLaApp()).get(cut)
  if (!c) return fila
  return { nombre: fila?.nombre ?? c.nombre, region_nombre: fila?.region_nombre ?? c.region_nombre, lat: c.lat, lng: c.lng }
}

/** Arma el parte a partir de los datos ya obtenidos (puro, para probarlo). */
export function redactarParte({ comuna, fecha = new Date(), hoy, manana, alertas = [] }) {
  const f = new Date(fecha.toLocaleString('en-US', { timeZone: ZONA }))
  const dia = `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}`
  const partes = []
  partes.push(`Buenos días, les habla ZUMI. Este es el parte para ${comuna} de este ${dia}.`)
  if (hoy) {
    const lluvia = hoy.lluvia >= 60 ? ` Hay ${hoy.lluvia} por ciento de probabilidad de lluvia, así que paraguas a mano.` : hoy.lluvia >= 30 ? ` Podría caer algo de lluvia: ${hoy.lluvia} por ciento de probabilidad.` : ''
    partes.push(`Hoy el día estará ${describirCielo(hoy.codigo)}, con una máxima de ${Math.round(hoy.max)} grados y una mínima de ${Math.round(hoy.min)}.${lluvia}`)
    if (hoy.max >= 32) partes.push('Con este calor, tomen agua seguido y eviten el sol entre las once y las cinco de la tarde. Ojo con los niños y los abuelos.')
    if (hoy.min <= 1) partes.push('Atención los del campo: la madrugada viene con riesgo de helada.')
    if (hoy.viento >= 40) partes.push(`Viento fuerte, con ráfagas de hasta ${Math.round(hoy.viento)} kilómetros por hora: cuidado con ramas y techos sueltos.`)
    if (hoy.uv >= 8) partes.push('El índice de radiación es muy alto: bloqueador y sombrero.')
  }
  const graves = alertas.filter((a) => !a.sin_confirmar)
  if (graves.length) {
    const a = graves[0]
    partes.push(`Importante: hay ${NIVEL[a.nivel] ?? 'alerta'} de SENAPRED por ${String(a.amenaza ?? a.titulo ?? '').toLowerCase()} para la comuna.${a.instrucciones ? ` ${a.instrucciones}` : ''}`)
  } else {
    partes.push('No hay alertas oficiales vigentes para la comuna.')
  }
  if (manana) partes.push(`Para mañana se espera un día ${describirCielo(manana.codigo)}, entre ${Math.round(manana.min)} y ${Math.round(manana.max)} grados.`)
  partes.push('Si quieren recibir estos avisos en su teléfono, busquen ZUMI en zumichile punto com. Que tengan un buen día.')
  return partes.join(' ')
}

export async function parteDiario(db, cut, { fetchFn = fetch, ahora = () => Date.now() } = {}) {
  if (!/^\d{5}$/.test(cut ?? '')) throw new ErrorValidacion('Comuna inválida')
  const c = cache.get(cut)
  if (c && ahora() - c.t < 20 * 60e3) return c.v
  const comuna = await centroComuna(db, cut)
  if (!comuna) throw new ErrorValidacion('Comuna no encontrada', 404)
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${comuna.lat.toFixed(3)}&longitude=${comuna.lng.toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max,uv_index_max&forecast_days=2&timezone=${encodeURIComponent(ZONA)}`
  let j
  try {
    const r = await fetchFn(u, { signal: AbortSignal.timeout(15000) })
    if (!r.ok) throw new Error(`open-meteo ${r.status}`)
    j = await r.json()
  } catch (e) {
    console.error('Parte: pronóstico', e.message)
    throw new ErrorValidacion(`No pude leer el pronóstico ahora (${e.message}). Intenta en un minuto.`, 502)
  }
  const d = j.daily
  const dia = (i) => (d?.time?.[i] ? { codigo: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], lluvia: d.precipitation_probability_max?.[i] ?? 0, viento: d.wind_gusts_10m_max?.[i] ?? 0, uv: d.uv_index_max?.[i] ?? 0 } : null)
  const alertas = await alertasDeComuna(db, cut).catch(() => [])
  const texto = redactarParte({ comuna: comuna.nombre, hoy: dia(0), manana: dia(1), alertas })
  const v = { comuna: comuna.nombre, region: comuna.region_nombre, cut, fecha: new Date().toISOString(), texto, hoy: dia(0), manana: dia(1), alertas: alertas.length }
  cache.set(cut, { t: ahora(), v })
  return v
}
