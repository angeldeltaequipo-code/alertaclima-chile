// Pronóstico por punto para el servidor, con dos fuentes: Open-Meteo primero y, si está saturado (429)
// o caído, el Instituto Meteorológico de Noruega (api.met.no, gratuito, exige identificarse con User-Agent).
// Devuelve horas normalizadas en hora de Chile: { t: 'YYYY-MM-DDTHH:MM', temp, codigo (WMO), lluvia (%), viento (km/h) }.
const ZONA = 'America/Santiago'
const UA = 'ZUMI/1.0 (zumichile.com; contacto@zumichile.com)'

// Símbolos de met.no → código WMO aproximado (los que usa describirCielo)
const SIMBOLO = [
  [/^clearsky/, 0],
  [/^fair/, 1],
  [/^partlycloudy/, 2],
  [/^cloudy/, 3],
  [/^fog/, 45],
  [/lightrain|lightsleet|drizzle/, 51],
  [/heavyrain/, 65],
  [/rainshowers|sleetshowers/, 80],
  [/^rain|^sleet/, 61],
  [/lightsnow/, 71],
  [/heavysnow/, 75],
  [/snowshowers/, 85],
  [/^snow/, 73],
  [/thunder/, 95],
]
export const codigoMetNo = (s = '') => (SIMBOLO.find(([re]) => re.test(s)) ?? [null, 2])[1]

const horaLocal = (iso) => {
  const d = new Date(iso)
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const g = (t) => p.find((x) => x.type === t)?.value
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:00`
}

async function openMeteo(lat, lng, fetchFn) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&hourly=temperature_2m,weather_code,precipitation_probability,wind_gusts_10m&current=temperature_2m&forecast_days=3&timezone=${encodeURIComponent(ZONA)}`
  const r = await fetchFn(u, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`open-meteo ${r.status}`)
  const j = await r.json()
  const h = j.hourly
  return {
    fuente: 'open-meteo',
    actual: j.current?.temperature_2m ?? null,
    horas: h.time.map((t, i) => ({
      t,
      temp: h.temperature_2m?.[i] ?? null,
      codigo: h.weather_code?.[i] ?? null,
      lluvia: h.precipitation_probability?.[i] ?? null,
      viento: h.wind_gusts_10m?.[i] ?? null,
    })),
  }
}

async function metNo(lat, lng, fetchFn) {
  const u = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(3)}&lon=${lng.toFixed(3)}`
  const r = await fetchFn(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`met.no ${r.status}`)
  const j = await r.json()
  const horas = (j.properties?.timeseries ?? []).slice(0, 72).map((x) => {
    const d = x.data?.instant?.details ?? {}
    const p1 = x.data?.next_1_hours ?? x.data?.next_6_hours
    const mm = p1?.details?.precipitation_amount ?? 0
    return {
      t: horaLocal(x.time),
      temp: d.air_temperature ?? null,
      codigo: codigoMetNo(p1?.summary?.symbol_code),
      lluvia: mm >= 1 ? 80 : mm >= 0.2 ? 55 : mm > 0 ? 30 : 0,
      viento:
        d.wind_speed_of_gust != null
          ? Math.round(d.wind_speed_of_gust * 3.6)
          : d.wind_speed != null
            ? Math.round(d.wind_speed * 3.6 * 1.5)
            : null,
    }
  })
  return { fuente: 'met.no', actual: horas[0]?.temp ?? null, horas }
}

/** Horas normalizadas; intenta Open-Meteo y después met.no. Lanza si las dos fallan. */
export async function pronosticoPunto(lat, lng, fetchFn = fetch) {
  const errores = []
  for (const f of [openMeteo, metNo]) {
    try {
      return await f(lat, lng, fetchFn)
    } catch (e) {
      errores.push(e.message)
    }
  }
  throw new Error(errores.join(' · '))
}

/** Resume un día (YYYY-MM-DD) a partir de las horas: máx, mín, código del mediodía, lluvia máx, viento máx. */
export function resumirDia(horas, dia) {
  const h = horas.filter((x) => x.t.startsWith(dia) && x.temp != null)
  if (!h.length) return null
  const medio = h.find((x) => x.t.slice(11, 13) === '14') ?? h[Math.floor(h.length / 2)]
  return {
    // «tormenta» o «lluvia» sin probabilidad real de agua se dice nublado (igual que en la app)
    codigo: (medio.codigo ?? 2) >= 51 && Math.max(0, ...h.map((x) => x.lluvia ?? 0)) < 30 ? 3 : (medio.codigo ?? 2),
    max: Math.max(...h.map((x) => x.temp)),
    min: Math.min(...h.map((x) => x.temp)),
    lluvia: Math.max(0, ...h.map((x) => x.lluvia ?? 0)),
    viento: Math.max(0, ...h.map((x) => x.viento ?? 0)),
    uv: null,
  }
}
