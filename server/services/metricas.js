// Métricas de uso sin datos personales (panel de zumichile.com/panel).
// Un latido por apertura: { id al azar de la instalación, comuna, plataforma, avisos activos }.
// Se guarda solo la huella del id (SHA-256 con sal), nunca el id, ni IP, ni nombre, ni ubicación exacta.
import { createHash } from 'node:crypto'

export const EVENTOS = new Set(['pregunta', 'llamada', 'paseo', 'viaje', 'sos', 'reporte', 'alerta_abierta', 'familia', 'compartir'])
const PLATAFORMAS = new Set(['web', 'pwa', 'android', 'ios'])
const sal = () => process.env.METRICAS_SAL ?? 'zumi-metricas'
export const huellaDe = (id) => createHash('sha256').update(`${sal()}:${id}`).digest('hex').slice(0, 32)

const corto = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
/** Un error técnico de la app, limpio: sin direcciones web con datos, sin correos, sin números largos. */
export function validarError(b) {
  const limpiar = (t) =>
    corto(t, 300)
      .replace(/https?:\/\/[^\s)]+/g, (u) => u.split(/[?#]/)[0])
      .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]')
      .replace(/[A-Za-z0-9_-]{16,}/g, '[id]')
      .replace(/\d{6,}/g, '[n]')
  const mensaje = limpiar(b?.mensaje)
  if (!mensaje) return null
  const lugar = limpiar(b?.lugar).slice(0, 160) || null
  const plataforma = /^(android|ios|pwa|web)$/.test(b?.plataforma) ? b.plataforma : 'web'
  const version = /^[\w.\-]{1,30}$/.test(b?.version ?? '') ? b.version : null
  return { mensaje, lugar, plataforma, version }
}

// ---- Comportamiento (rastro): lotes de eventos que manda la app cada pocos segundos ----
export const TIPOS_RASTRO = new Set(['sesion', 'pantalla', 'clic', 'zumi', 'voz', 'plan', 'sos', 'familia', 'mapa', 'alerta', 'compartir', 'instalar', 'cuenta', 'chat', 'viaje', 'pelicula'])
const limpiarDetalle = (t) =>
  corto(t, 80)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]')
    .replace(/\d{7,}/g, '[n]')
    .replace(/[^\p{L}\p{N} _:./+¿?¡!,'«»°%\[\]-]/gu, '')
/** Un lote { id, plataforma, version, comuna, eventos:[{t,d,v}] } → { huella, plataforma, version, comuna, eventos } o null. */
export function validarRastro(b = {}, usuarioId = null) {
  const id = String(b.id ?? '')
  if (!/^[a-zA-Z0-9-]{16,64}$/.test(id) || !Array.isArray(b.eventos)) return null
  const eventos = b.eventos
    .slice(0, 60)
    .map((e) => {
      const tipo = String(e?.t ?? '')
      if (!TIPOS_RASTRO.has(tipo)) return null
      const detalle = limpiarDetalle(e.d) || null
      const valor = Number.isFinite(Number(e.v)) ? Math.max(0, Math.min(10_000_000, Math.round(Number(e.v)))) : null
      return { tipo, detalle, valor }
    })
    .filter(Boolean)
  if (!eventos.length) return null
  return {
    huella: huellaDe(id),
    usuarioId: usuarioId ?? null,
    plataforma: PLATAFORMAS.has(b.plataforma) ? b.plataforma : 'web',
    version: /^[\w.\-]{1,30}$/.test(b.version ?? '') ? b.version : null,
    comuna: /^\d{5}$/.test(String(b.comuna ?? '')) ? String(b.comuna) : null,
    eventos,
  }
}

export function validarLatido(b = {}, usuarioId = null) {
  const id = String(b.id ?? '')
  if (!/^[a-zA-Z0-9-]{16,64}$/.test(id)) return null
  return {
    huella: huellaDe(id),
    usuarioId: usuarioId ?? null,
    plataforma: PLATAFORMAS.has(b.plataforma) ? b.plataforma : 'web',
    version: /^[\w.\-]{1,30}$/.test(b.version ?? '') ? b.version : null,
    comuna: /^\d{5}$/.test(String(b.comuna ?? '')) ? String(b.comuna) : null,
    avisos: b.avisos === true,
  }
}

export function metricasPg(pool) {
  return {
    async latido(l) {
      await pool.query(
        `INSERT INTO metricas_instalaciones (huella, plataforma, comuna_cut, avisos, usuario_id, version, ultima_vez, aperturas) VALUES ($1, $2, $3, $4, $5, $6, now(), 1)
         ON CONFLICT (huella) DO UPDATE SET plataforma = EXCLUDED.plataforma, comuna_cut = COALESCE(EXCLUDED.comuna_cut, metricas_instalaciones.comuna_cut), avisos = EXCLUDED.avisos,
           usuario_id = COALESCE(EXCLUDED.usuario_id, metricas_instalaciones.usuario_id), version = COALESCE(EXCLUDED.version, metricas_instalaciones.version),
           ultima_vez = now(), aperturas = metricas_instalaciones.aperturas + 1`,
        [l.huella, l.plataforma, l.comuna, l.avisos, l.usuarioId, l.version],
      )
      await pool.query('INSERT INTO metricas_dias (huella) VALUES ($1) ON CONFLICT DO NOTHING', [l.huella])
    },
    async error(e) {
      const firma = createHash('sha1').update(`${e.mensaje}|${e.lugar ?? ''}`).digest('hex').slice(0, 20)
      await pool.query(
        `INSERT INTO errores_app (firma, mensaje, lugar, plataforma, version) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (firma) DO UPDATE SET veces = errores_app.veces + 1, ultima = now(), plataforma = EXCLUDED.plataforma, version = EXCLUDED.version`,
        [firma, e.mensaje, e.lugar, e.plataforma, e.version],
      )
    },
    async evento(tipo) {
      await pool.query('INSERT INTO metricas_eventos (tipo, n) VALUES ($1, 1) ON CONFLICT (dia, tipo) DO UPDATE SET n = metricas_eventos.n + 1', [tipo])
    },
    async rastro(r) {
      const n = r.eventos.length
      const cols = r.eventos.map((_, i) => `($1, $2, $3, $4, $5, $${6 + i * 3}, $${7 + i * 3}, $${8 + i * 3})`).join(',')
      await pool.query(`INSERT INTO eventos_uso (huella, usuario_id, plataforma, version, comuna_cut, tipo, detalle, valor) VALUES ${cols}`, [
        r.huella,
        r.usuarioId,
        r.plataforma,
        r.version,
        r.comuna,
        ...r.eventos.flatMap((e) => [e.tipo, e.detalle, e.valor]),
      ])
      // la instalación se enlaza a la cuenta en cuanto se sabe (y se anota la última actividad)
      await pool.query(
        `INSERT INTO metricas_instalaciones (huella, plataforma, comuna_cut, usuario_id, version, ultima_vez) VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (huella) DO UPDATE SET usuario_id = COALESCE(EXCLUDED.usuario_id, metricas_instalaciones.usuario_id), ultima_vez = now(), version = COALESCE(EXCLUDED.version, metricas_instalaciones.version)`,
        [r.huella, r.plataforma, r.comuna, r.usuarioId, r.version],
      )
      await pool.query('INSERT INTO metricas_dias (huella) VALUES ($1) ON CONFLICT DO NOTHING', [r.huella])
      return n
    },
    /** Limpieza: los eventos detallados se guardan 180 días (las cifras agregadas quedan en el resumen). */
    async podar() {
      await pool.query("DELETE FROM eventos_uso WHERE creado_en < now() - interval '180 days'")
    },
    async resumen() {
      const uno = async (sql, p = []) => (await pool.query(sql, p)).rows
      const [act] = await uno(`SELECT
          COUNT(DISTINCT huella) FILTER (WHERE dia = CURRENT_DATE)::int AS hoy,
          COUNT(DISTINCT huella) FILTER (WHERE dia > CURRENT_DATE - 7)::int AS semana,
          COUNT(DISTINCT huella) FILTER (WHERE dia > CURRENT_DATE - 30)::int AS mes
        FROM metricas_dias WHERE dia > CURRENT_DATE - 30`)
      const [tot] = await uno(`SELECT COUNT(*)::int AS instalaciones, COUNT(*) FILTER (WHERE avisos)::int AS con_avisos FROM metricas_instalaciones`)
      const dias = await uno(`SELECT d::date AS dia,
          (SELECT COUNT(*) FROM metricas_dias m WHERE m.dia = d::date)::int AS activos,
          (SELECT COUNT(*) FROM metricas_instalaciones i WHERE i.primera_vez = d::date)::int AS nuevos
        FROM generate_series(CURRENT_DATE - 29, CURRENT_DATE, interval '1 day') d ORDER BY 1`)
      const comunas = await uno(`SELECT i.comuna_cut AS cut, c.nombre, COUNT(*)::int AS n FROM metricas_instalaciones i
          LEFT JOIN comunas c ON c.cut = i.comuna_cut WHERE i.comuna_cut IS NOT NULL GROUP BY 1, 2 ORDER BY n DESC LIMIT 12`)
      const plataformas = await uno(`SELECT plataforma, COUNT(*)::int AS n FROM metricas_instalaciones GROUP BY 1 ORDER BY n DESC`)
      const eventos = await uno(`SELECT tipo, SUM(n)::int AS n FROM metricas_eventos WHERE dia > CURRENT_DATE - 30 GROUP BY 1 ORDER BY n DESC`)
      const subs = await uno(`SELECT plan, COUNT(*)::int AS n, COALESCE(SUM(CASE WHEN periodo = 'anual' THEN monto_clp / 12 ELSE monto_clp END), 0)::int AS mensual_clp
          FROM suscripciones WHERE estado IN ('activa', 'prueba') GROUP BY 1`).catch(() => [])
      const [push] = await uno('SELECT COUNT(*)::int AS n FROM push_subscriptions').catch(() => [{ n: 0 }])
      // Retención: de quienes llegaron, cuántos volvieron al día siguiente (D1) y en su segunda semana (D7)
      const [ret] = await uno(`SELECT
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 8 AND CURRENT_DATE - 1)::int AS d1_base,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 8 AND CURRENT_DATE - 1
            AND EXISTS (SELECT 1 FROM metricas_dias m WHERE m.huella = i.huella AND m.dia = i.primera_vez + 1))::int AS d1,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 37 AND CURRENT_DATE - 14)::int AS d7_base,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 37 AND CURRENT_DATE - 14
            AND EXISTS (SELECT 1 FROM metricas_dias m WHERE m.huella = i.huella AND m.dia BETWEEN i.primera_vez + 7 AND i.primera_vez + 13))::int AS d7
        FROM metricas_instalaciones i`).catch(() => [{}])
      const avisosSenapred = await uno(`SELECT amenaza, nivel, enviadas, latencia_s, avisada FROM senapred_avisados ORDER BY avisada DESC LIMIT 8`).catch(() => [])
      const avisosSismos = await uno(`SELECT 'Sismo ' || magnitud || COALESCE(' ' || lugar, '') AS amenaza, 'sismo' AS nivel, enviadas, latencia_s, avisada FROM sismos_avisados ORDER BY avisada DESC LIMIT 8`).catch(() => [])
      const avisos = [...avisosSenapred, ...avisosSismos].sort((a, b) => new Date(b.avisada) - new Date(a.avisada)).slice(0, 10)
      const erroresApp = await uno(`SELECT mensaje, lugar, plataforma, version, veces, ultima FROM errores_app WHERE ultima > now() - interval '14 days' ORDER BY veces DESC, ultima DESC LIMIT 15`).catch(() => [])
      return { activos: act, ...tot, dias, comunas, plataformas, eventos, suscripciones: subs, notificaciones: push?.n ?? 0, retencion: ret, avisos, errores: erroresApp, generado: new Date().toISOString() }
    },
  }
}

export function metricasMemoria() {
  const inst = new Map()
  const dias = new Set()
  const ev = new Map()
  const errores = []
  const hoy = () => new Date().toISOString().slice(0, 10)
  return {
    async latido(l) {
      inst.set(l.huella, { ...(inst.get(l.huella) ?? { primera: hoy() }), ...l })
      dias.add(`${hoy()}|${l.huella}`)
    },
    async evento(t) {
      ev.set(t, (ev.get(t) ?? 0) + 1)
    },
    async rastro(r) {
      for (const e of r.eventos) ev.set(`${e.tipo}:${e.detalle ?? ''}`, (ev.get(`${e.tipo}:${e.detalle ?? ''}`) ?? 0) + 1)
      return r.eventos.length
    },
    async podar() {},
    async error(e) {
      errores.push(e)
    },
    async resumen() {
      const h = [...dias].filter((d) => d.startsWith(hoy())).length
      return {
        activos: { hoy: h, semana: inst.size, mes: inst.size },
        instalaciones: inst.size,
        con_avisos: [...inst.values()].filter((i) => i.avisos).length,
        dias: [],
        comunas: [],
        plataformas: [],
        eventos: [...ev].map(([tipo, n]) => ({ tipo, n })),
        suscripciones: [],
        notificaciones: 0,
        generado: new Date().toISOString(),
      }
    },
  }
}
