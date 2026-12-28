// Panel del dueño: clientes, comportamiento (pantallas, clics, preguntas), embudo e ingresos.
// Todo sale de la base; nunca se exponen tokens ni claves (la configuración solo dice «está / falta»).
import { cobroActivo, precios, planDe } from './planes.js'
import { vozActiva, vozSinCupo, ultimoFalloVoz, proveedorVoz } from './voz/index.js'

const NOMBRE_ORIGEN = { google: 'Google Play', apple: 'App Store', flow: 'Web (Flow)', mercadopago: 'Mercado Pago', cortesia: 'Regalo', prueba: 'Prueba gratis' }

export function creaPanel(pool) {
  const filas = async (sql, p = []) => (await pool.query(sql, p)).rows
  const una = async (sql, p = []) => (await filas(sql, p))[0] ?? {}
  const seguro = (p, porDefecto) => p.catch((e) => (console.error('Panel:', e.message), porDefecto))

  /** Resumen general: KPIs, series por día, embudo, ingresos, comportamiento. `dias` = ventana (7, 30 o 90). */
  async function resumen(dias = 30) {
    const d = [7, 30, 90].includes(Number(dias)) ? Number(dias) : 30
    const [activos, totales, cuentas, serie, embudo, ingresos, pantallas, clics, zumi, sesion, plataformas, versiones, comunas, voz, retencion, eventosDia, planesVistos] = await Promise.all([
      seguro(una(`SELECT
          COUNT(DISTINCT huella) FILTER (WHERE dia = CURRENT_DATE)::int AS hoy,
          COUNT(DISTINCT huella) FILTER (WHERE dia > CURRENT_DATE - 7)::int AS semana,
          COUNT(DISTINCT huella) FILTER (WHERE dia > CURRENT_DATE - 30)::int AS mes
        FROM metricas_dias WHERE dia > CURRENT_DATE - 30`), {}),
      seguro(una(`SELECT COUNT(*)::int AS instalaciones, COUNT(*) FILTER (WHERE avisos)::int AS con_avisos,
          COUNT(*) FILTER (WHERE primera_vez > CURRENT_DATE - $1::int)::int AS nuevas,
          COUNT(*) FILTER (WHERE usuario_id IS NOT NULL)::int AS con_cuenta,
          (SELECT COUNT(*) FROM push_subscriptions WHERE fallos < 5)::int AS telefonos_con_avisos,
          (SELECT COUNT(*) FROM push_subscriptions WHERE manana AND fallos < 5)::int AS buenos_dias,
          (SELECT COUNT(*) FROM predios_helada)::int AS predios_helada
        FROM metricas_instalaciones`, [d]), {}),
      seguro(una(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE creado_en > now() - make_interval(days => $1))::int AS nuevas,
          COUNT(*) FILTER (WHERE ultimo_ingreso > now() - interval '7 days')::int AS activas_semana FROM usuarios`, [d]), {}),
      seguro(filas(`SELECT g::date AS dia,
          (SELECT COUNT(*) FROM metricas_dias m WHERE m.dia = g::date)::int AS activos,
          (SELECT COUNT(*) FROM metricas_instalaciones i WHERE i.primera_vez = g::date)::int AS nuevos,
          (SELECT COUNT(*) FROM eventos_uso e WHERE e.creado_en::date = g::date AND e.tipo = 'sesion' AND e.detalle = 'inicio')::int AS sesiones,
          (SELECT COUNT(*) FROM eventos_uso e WHERE e.creado_en::date = g::date AND e.tipo = 'zumi')::int AS preguntas,
          (SELECT COUNT(*) FROM usuarios u WHERE u.creado_en::date = g::date)::int AS cuentas
        FROM generate_series(CURRENT_DATE - ($1::int - 1), CURRENT_DATE, interval '1 day') g ORDER BY 1`, [d]), []),
      seguro(una(`SELECT
          (SELECT COUNT(*) FROM metricas_instalaciones)::int AS instalaciones,
          (SELECT COUNT(*) FROM usuarios)::int AS cuentas,
          (SELECT COUNT(DISTINCT huella) FROM eventos_uso WHERE tipo = 'plan' AND detalle LIKE 'abierto%')::int AS vieron_planes,
          (SELECT COUNT(*) FROM pruebas_gratis)::int AS pruebas,
          (SELECT COUNT(DISTINCT usuario_id) FROM suscripciones WHERE origen <> 'cortesia' AND estado IN ('activa','problema_pago','cancelada') )::int AS pagaron,
          (SELECT COUNT(DISTINCT usuario_id) FROM suscripciones WHERE origen <> 'cortesia' AND estado IN ('activa','problema_pago') AND (vence_en IS NULL OR vence_en > now()))::int AS pagando`), {}),
      seguro(ingresosDe(), {}),
      seguro(filas(`SELECT detalle, COUNT(*)::int AS n, COUNT(DISTINCT huella)::int AS personas FROM eventos_uso
          WHERE tipo = 'pantalla' AND creado_en > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC LIMIT 12`, [d]), []),
      seguro(filas(`SELECT detalle, COUNT(*)::int AS n, COUNT(DISTINCT huella)::int AS personas FROM eventos_uso
          WHERE tipo IN ('clic','sos','familia','mapa','alerta','compartir','viaje','pelicula','chat','instalar') AND creado_en > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC LIMIT 40`, [d]), []),
      seguro(filas(`SELECT detalle, COUNT(*)::int AS n FROM eventos_uso WHERE tipo = 'zumi' AND creado_en > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC`, [d]), []),
      seguro(una(`SELECT COUNT(*) FILTER (WHERE detalle = 'inicio')::int AS n,
          CASE WHEN COUNT(*) FILTER (WHERE detalle = 'inicio') > 0 THEN ROUND(COALESCE(SUM(valor) FILTER (WHERE detalle = 'activo' AND valor BETWEEN 1 AND 7200), 0) / COUNT(*) FILTER (WHERE detalle = 'inicio'))::int ELSE 0 END AS segundos,
          COUNT(DISTINCT huella)::int AS personas
          FROM eventos_uso WHERE tipo = 'sesion' AND creado_en > now() - make_interval(days => $1)`, [d]), {}),
      seguro(filas(`SELECT plataforma, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE ultima_vez > now() - interval '7 days')::int AS activas FROM metricas_instalaciones GROUP BY 1 ORDER BY n DESC`), []),
      seguro(filas(`SELECT COALESCE(version, '—') AS version, COUNT(*)::int AS n FROM metricas_instalaciones WHERE ultima_vez > now() - interval '30 days' GROUP BY 1 ORDER BY n DESC LIMIT 8`), []),
      seguro(filas(`SELECT i.comuna_cut AS cut, c.nombre, COUNT(*)::int AS n, COUNT(*) FILTER (WHERE i.ultima_vez > now() - interval '7 days')::int AS activas
          FROM metricas_instalaciones i LEFT JOIN comunas c ON c.cut = i.comuna_cut WHERE i.comuna_cut IS NOT NULL GROUP BY 1, 2 ORDER BY n DESC LIMIT 15`), []),
      seguro(una(`SELECT COUNT(*)::int AS frases_guardadas, COUNT(*) FILTER (WHERE formato = 'mp3')::int AS mp3,
          COALESCE(SUM(usos), 0)::int AS reproducciones FROM voz_cache`), {}),
      seguro(una(`SELECT
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 8 AND CURRENT_DATE - 1)::int AS d1_base,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 8 AND CURRENT_DATE - 1
            AND EXISTS (SELECT 1 FROM metricas_dias m WHERE m.huella = i.huella AND m.dia = i.primera_vez + 1))::int AS d1,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 37 AND CURRENT_DATE - 14)::int AS d7_base,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 37 AND CURRENT_DATE - 14
            AND EXISTS (SELECT 1 FROM metricas_dias m WHERE m.huella = i.huella AND m.dia BETWEEN i.primera_vez + 7 AND i.primera_vez + 13))::int AS d7,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 60 AND CURRENT_DATE - 30)::int AS d30_base,
          COUNT(*) FILTER (WHERE i.primera_vez BETWEEN CURRENT_DATE - 60 AND CURRENT_DATE - 30
            AND EXISTS (SELECT 1 FROM metricas_dias m WHERE m.huella = i.huella AND m.dia >= i.primera_vez + 30))::int AS d30
        FROM metricas_instalaciones i`), {}),
      seguro(filas(`SELECT tipo, COUNT(*)::int AS n FROM eventos_uso WHERE creado_en > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC`, [d]), []),
      seguro(filas(`SELECT detalle, COUNT(*)::int AS n, COUNT(DISTINCT huella)::int AS personas FROM eventos_uso WHERE tipo = 'plan' AND creado_en > now() - make_interval(days => $1) GROUP BY 1 ORDER BY n DESC`, [d]), []),
    ])
    // De dónde llega la gente: instalaciones (evento instalar origen:…) y cuentas creadas (cuenta creada:proveedor:origen)
    const origenes = await seguro(filas(`WITH inst AS (
          SELECT COALESCE(NULLIF(substr(detalle, 8), ''), 'directo') AS origen, COUNT(DISTINCT huella)::int AS instalaciones
          FROM eventos_uso WHERE tipo = 'instalar' AND detalle LIKE 'origen:%' AND creado_en > now() - make_interval(days => $1) GROUP BY 1),
        cta AS (
          SELECT COALESCE(NULLIF(regexp_replace(detalle, '^[^:]*:[^:]*:?', ''), ''), 'directo') AS origen, COUNT(*)::int AS cuentas
          FROM eventos_uso WHERE tipo = 'cuenta' AND detalle LIKE 'creada:%' AND creado_en > now() - make_interval(days => $1) GROUP BY 1)
        SELECT COALESCE(i.origen, c.origen) AS origen, COALESCE(i.instalaciones, 0) AS instalaciones, COALESCE(c.cuentas, 0) AS cuentas
        FROM inst i FULL JOIN cta c ON c.origen = i.origen ORDER BY 2 DESC, 3 DESC LIMIT 20`, [d]), [])
    const [avisosSenapred, avisosSismos, errores, cuota] = await Promise.all([
      seguro(filas(`SELECT amenaza, nivel, enviadas, latencia_s, avisada FROM senapred_avisados ORDER BY avisada DESC LIMIT 8`), []),
      seguro(filas(`SELECT 'Sismo ' || magnitud || COALESCE(' ' || lugar, '') AS amenaza, 'sismo' AS nivel, enviadas, latencia_s, avisada FROM sismos_avisados ORDER BY avisada DESC LIMIT 8`), []),
      seguro(filas(`SELECT mensaje, lugar, plataforma, version, veces, ultima FROM errores_app WHERE ultima > now() - interval '14 days' ORDER BY veces DESC, ultima DESC LIMIT 15`), []),
      seguro(una(`SELECT COUNT(*)::int AS preguntas_hoy, COUNT(DISTINCT huella)::int AS personas_hoy FROM eventos_uso WHERE tipo = 'zumi' AND detalle LIKE 'ia%' AND creado_en::date = CURRENT_DATE`), {}),
    ])
    return {
      ventanaDias: d,
      generado: new Date().toISOString(),
      activos,
      instalaciones: totales,
      cuentas,
      serie,
      embudo,
      ingresos,
      retencion,
      comportamiento: { pantallas, clics, zumi, sesion, eventosPorTipo: eventosDia, planes: planesVistos },
      origenes,
      plataformas,
      versiones,
      comunas,
      voz: { activa: vozActiva(), proveedor: proveedorVoz(), descansa: vozSinCupo(), ultimoFallo: ultimoFalloVoz(), ...voz },
      ia: cuota,
      avisos: [...avisosSenapred, ...avisosSismos].sort((a, b) => new Date(b.avisada) - new Date(a.avisada)).slice(0, 10),
      errores,
    }
  }

  async function ingresosDe() {
    const activas = await filas(`SELECT origen, estado, periodo, plan, monto_clp, creada_en FROM suscripciones
      WHERE estado IN ('prueba','activa','cancelada','problema_pago') AND (vence_en IS NULL OR vence_en > now())`)
    const pagando = activas.filter((s) => s.origen !== 'cortesia' && (s.estado === 'activa' || s.estado === 'problema_pago'))
    const mrr = Math.round(pagando.reduce((a, s) => a + (s.monto_clp ?? 0) / (s.periodo === 'anual' ? 12 : 1), 0))
    const porPlan = {}
    const porOrigen = {}
    for (const s of pagando) {
      porPlan[s.plan] = (porPlan[s.plan] ?? 0) + 1
      porOrigen[NOMBRE_ORIGEN[s.origen] ?? s.origen] = (porOrigen[NOMBRE_ORIGEN[s.origen] ?? s.origen] ?? 0) + 1
    }
    const ev = await filas(`SELECT e.tipo, count(DISTINCT e.suscripcion_id)::int AS n FROM suscripcion_eventos e JOIN suscripciones s ON s.id = e.suscripcion_id
      WHERE e.creado_en > now() - interval '30 days' AND s.origen <> 'cortesia' GROUP BY e.tipo`)
    const e30 = Object.fromEntries(ev.map((r) => [r.tipo, r.n]))
    const pruebas = await una(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE vence_en > now())::int AS vigentes,
      COUNT(*) FILTER (WHERE empieza_en > now() - interval '30 days')::int AS ultimos30 FROM pruebas_gratis`).catch(() => ({}))
    const mes = await filas(`SELECT to_char(date_trunc('month', creado_en), 'YYYY-MM') AS mes,
        COUNT(*) FILTER (WHERE tipo IN ('activa'))::int AS altas, COUNT(*) FILTER (WHERE tipo = 'cancelada')::int AS bajas
      FROM suscripcion_eventos WHERE creado_en > now() - interval '6 months' GROUP BY 1 ORDER BY 1`).catch(() => [])
    return {
      cobroActivo: cobroActivo(),
      precios: precios(),
      mrrClp: mrr,
      arrClp: mrr * 12,
      pagando: pagando.length,
      enPrueba: activas.filter((s) => s.estado === 'prueba').length,
      canceladasVigentes: activas.filter((s) => s.estado === 'cancelada').length,
      problemaPago: activas.filter((s) => s.estado === 'problema_pago').length,
      cortesia: activas.filter((s) => s.origen === 'cortesia').length,
      porPlan,
      porOrigen,
      ultimos30: { altas: e30.activa ?? 0, pruebas: e30.prueba ?? 0, cancelaciones: e30.cancelada ?? 0, vencidas: e30.vencida ?? 0 },
      pruebasGratis: pruebas,
      porMes: mes,
    }
  }

  /** Lista de clientes (cuentas) con su plan, actividad y comportamiento. */
  async function clientes({ q = '', orden = 'reciente', pagina = 1, filtro = 'todos' } = {}) {
    const porPagina = 50
    const p = Math.max(1, Number(pagina) || 1)
    const texto = String(q ?? '').trim().slice(0, 60)
    const ordenSql = { reciente: 'u.creado_en DESC', activo: 'u.ultimo_ingreso DESC', nombre: 'u.nombre ASC', preguntas: 'preguntas_30 DESC', valor: 'monto DESC NULLS LAST' }[orden] ?? 'u.creado_en DESC'
    const filtroSql = { pagando: `s.estado IN ('activa','problema_pago') AND s.origen <> 'cortesia'`, prueba: `pg.usuario_id IS NOT NULL AND pg.vence_en > now()`, gratis: `s.id IS NULL AND (pg.usuario_id IS NULL OR pg.vence_en <= now())`, inactivos: `u.ultimo_ingreso < now() - interval '30 days'`, bloqueados: 'u.bloqueado' }[filtro]
    const where = [`($1 = '' OR u.nombre ILIKE '%' || $1 || '%' OR u.id::text = $1)`, filtroSql].filter(Boolean).join(' AND ')
    const sql = `
      WITH sus AS (
        SELECT DISTINCT ON (usuario_id) usuario_id, id, plan, estado, origen, periodo, monto_clp, vence_en FROM suscripciones
        WHERE estado IN ('prueba','activa','cancelada','problema_pago') AND (vence_en IS NULL OR vence_en > now())
        ORDER BY usuario_id, (estado IN ('activa','problema_pago')) DESC, creada_en DESC)
      SELECT u.id, u.nombre, u.foto_url, u.creado_en, u.ultimo_ingreso, u.bloqueado,
        s.plan, s.estado, s.origen, s.periodo, s.monto_clp AS monto, s.vence_en,
        pg.plan AS prueba_plan, pg.vence_en AS prueba_vence,
        (SELECT COUNT(*) FROM metricas_instalaciones i WHERE i.usuario_id = u.id)::int AS instalaciones,
        (SELECT string_agg(DISTINCT i.plataforma, ', ') FROM metricas_instalaciones i WHERE i.usuario_id = u.id) AS plataformas,
        (SELECT c.nombre FROM metricas_instalaciones i LEFT JOIN comunas c ON c.cut = i.comuna_cut WHERE i.usuario_id = u.id ORDER BY i.ultima_vez DESC LIMIT 1) AS comuna,
        (SELECT MAX(i.ultima_vez) FROM metricas_instalaciones i WHERE i.usuario_id = u.id) AS ultima_actividad,
        (SELECT COUNT(*) FROM eventos_uso e WHERE e.usuario_id = u.id AND e.tipo = 'zumi' AND e.creado_en > now() - interval '30 days')::int AS preguntas_30,
        (SELECT COUNT(*) FROM eventos_uso e WHERE e.usuario_id = u.id AND e.tipo = 'sesion' AND e.detalle = 'inicio' AND e.creado_en > now() - interval '30 days')::int AS sesiones_30,
        (SELECT NULLIF(regexp_replace(e.detalle, '^[^:]*:[^:]*:?', ''), '') FROM eventos_uso e WHERE e.usuario_id = u.id AND e.tipo = 'cuenta' AND e.detalle LIKE 'creada:%' ORDER BY e.creado_en LIMIT 1) AS llego_de,
        COUNT(*) OVER()::int AS total
      FROM usuarios u
      LEFT JOIN sus s ON s.usuario_id = u.id
      LEFT JOIN pruebas_gratis pg ON pg.usuario_id = u.id
      WHERE ${where}
      ORDER BY ${ordenSql}, u.id DESC
      LIMIT ${porPagina} OFFSET ${(p - 1) * porPagina}`
    const lista = await filas(sql, [texto])
    return { total: lista[0]?.total ?? 0, pagina: p, porPagina, clientes: lista.map(({ total: _t, ...c }) => ({ ...c, origenNombre: NOMBRE_ORIGEN[c.origen] ?? c.origen })) }
  }

  /** Una cuenta en detalle: plan, instalaciones, suscripciones, prueba y su línea de tiempo. */
  async function cliente(id) {
    const u = await una('SELECT id, nombre, foto_url, creado_en, ultimo_ingreso, bloqueado, motivo_bloqueo, correo_cobro IS NOT NULL AS tiene_correo_cobro FROM usuarios WHERE id = $1', [id])
    if (!u.id) return null
    const [plan, suscripciones, prueba, instalaciones, eventos, porTipo, preguntasDia] = await Promise.all([
      planDe(pool, id).catch(() => null),
      filas('SELECT id, plan, estado, origen, periodo, monto_clp, vence_en, creada_en, actualizada_en FROM suscripciones WHERE usuario_id = $1 ORDER BY creada_en DESC', [id]),
      una('SELECT plan, empieza_en, vence_en FROM pruebas_gratis WHERE usuario_id = $1', [id]).catch(() => ({})),
      filas(`SELECT i.plataforma, i.version, i.avisos, i.aperturas, i.primera_vez, i.ultima_vez, c.nombre AS comuna FROM metricas_instalaciones i LEFT JOIN comunas c ON c.cut = i.comuna_cut WHERE i.usuario_id = $1 ORDER BY i.ultima_vez DESC`, [id]),
      filas('SELECT tipo, detalle, valor, plataforma, creado_en FROM eventos_uso WHERE usuario_id = $1 ORDER BY creado_en DESC LIMIT 300', [id]),
      filas(`SELECT tipo, COUNT(*)::int AS n FROM eventos_uso WHERE usuario_id = $1 GROUP BY 1 ORDER BY n DESC`, [id]),
      filas(`SELECT creado_en::date AS dia, COUNT(*)::int AS n FROM eventos_uso WHERE usuario_id = $1 AND creado_en > now() - interval '30 days' GROUP BY 1 ORDER BY 1`, [id]),
    ])
    const clics = await filas(`SELECT detalle, COUNT(*)::int AS n FROM eventos_uso WHERE usuario_id = $1 AND tipo IN ('clic','pantalla') GROUP BY 1 ORDER BY n DESC LIMIT 20`, [id])
    return { usuario: u, plan, suscripciones: suscripciones.map((s) => ({ ...s, origenNombre: NOMBRE_ORIGEN[s.origen] ?? s.origen })), prueba: prueba.plan ? prueba : null, instalaciones, eventos, porTipo, actividadDia: preguntasDia, masUsado: clics }
  }

  /** Un tipo de evento en detalle (por ejemplo «clic»): qué detalles, por día. */
  async function eventos({ tipo = 'clic', dias = 30 } = {}) {
    const d = Math.min(90, Math.max(1, Number(dias) || 30))
    const t = String(tipo).slice(0, 20)
    const [porDetalle, porDia] = await Promise.all([
      filas(`SELECT COALESCE(detalle, '—') AS detalle, COUNT(*)::int AS n, COUNT(DISTINCT huella)::int AS personas, ROUND(AVG(valor))::int AS valor_medio
        FROM eventos_uso WHERE tipo = $1 AND creado_en > now() - make_interval(days => $2) GROUP BY 1 ORDER BY n DESC LIMIT 60`, [t, d]),
      filas(`SELECT creado_en::date AS dia, COUNT(*)::int AS n, COUNT(DISTINCT huella)::int AS personas FROM eventos_uso WHERE tipo = $1 AND creado_en > now() - make_interval(days => $2) GROUP BY 1 ORDER BY 1`, [t, d]),
    ])
    return { tipo: t, dias: d, porDetalle, porDia }
  }

  /** Instalaciones sin cuenta (anónimas): cuántas, qué hacen, desde cuándo. */
  async function anonimos() {
    const [tot, recientes] = await Promise.all([
      una(`SELECT COUNT(*) FILTER (WHERE usuario_id IS NULL)::int AS sin_cuenta, COUNT(*) FILTER (WHERE usuario_id IS NULL AND ultima_vez > now() - interval '7 days')::int AS activos_semana FROM metricas_instalaciones`),
      filas(`SELECT i.huella, i.plataforma, i.version, i.avisos, i.aperturas, i.primera_vez, i.ultima_vez, c.nombre AS comuna,
          (SELECT COUNT(*) FROM eventos_uso e WHERE e.huella = i.huella AND e.tipo = 'zumi')::int AS preguntas,
          (SELECT COUNT(*) FROM eventos_uso e WHERE e.huella = i.huella AND e.tipo = 'plan')::int AS vio_planes
        FROM metricas_instalaciones i LEFT JOIN comunas c ON c.cut = i.comuna_cut WHERE i.usuario_id IS NULL ORDER BY i.ultima_vez DESC LIMIT 100`),
    ])
    return { ...tot, instalaciones: recientes.map((r) => ({ ...r, huella: r.huella.slice(0, 8) })) }
  }

  /** Lista de verificación comercial: qué está configurado y qué falta (solo sí/no, nunca valores). */
  /** Correos: cuántas personas reciben los consejos y cuántos salieron en 30 días (sin direcciones). */
  async function correos() {
    const [t, lista] = await Promise.all([
      una('SELECT COUNT(*)::int AS suscritos, COUNT(*) FILTER (WHERE fallos > 0)::int AS con_fallos, MIN(proximo_en) AS proximo_en FROM correos_consejos'),
      filas("SELECT clave, SUM(n)::int AS n FROM correos_conteo WHERE dia > current_date - 30 GROUP BY 1 ORDER BY 2 DESC"),
    ])
    return { ...t, enviados30: lista }
  }

  function configuracion() {
    const hay = (k) => Boolean(process.env[k])
    const p = precios()
    return {
      cobroActivo: cobroActivo(),
      pruebaDias: p.pruebaDias,
      precios: p.planes,
      pasos: [
        { clave: 'db', nombre: 'Base de datos (Neon)', ok: hay('DATABASE_URL'), nota: 'Donde viven clientes, suscripciones y métricas.' },
        { clave: 'admin', nombre: 'Clave del panel (ADMIN_TOKEN)', ok: (process.env.ADMIN_TOKEN ?? '').length >= 32, nota: 'Mínimo 32 caracteres.' },
        { clave: 'google', nombre: 'Inicio de sesión con Google', ok: hay('GOOGLE_CLIENT_ID'), nota: 'Para crear cuentas.' },
        { clave: 'apple', nombre: 'Inicio de sesión con Apple', ok: hay('APPLE_BUNDLE_ID'), nota: 'Obligatorio en iPhone si hay login con Google.' },
        { clave: 'revenuecat', nombre: 'RevenueCat (webhook)', ok: hay('REVENUECAT_WEBHOOK_SECRET'), nota: 'Cobros de Google Play y App Store. Sin esto, las compras no se registran.' },
        { clave: 'revenuecat_api', nombre: 'RevenueCat (clave secreta de la API)', ok: hay('REVENUECAT_API_KEY'), nota: 'Respaldo: confirma cada compra directo con RevenueCat aunque el webhook falle.' },
        { clave: 'cobro', nombre: 'Cobro activo (COBRO_ACTIVO=true)', ok: cobroActivo(), nota: 'Mientras esté apagado, nadie ve precios ni límites.' },
        { clave: 'ia', nombre: 'IA de ZUMI (Gemini o Claude)', ok: hay('GEMINI_API_KEY') || hay('ANTHROPIC_API_KEY'), nota: 'Respuestas libres de ZUMI.' },
        { clave: 'voz', nombre: 'Voz de ZUMI', ok: vozActiva(), nota: vozSinCupo() ? 'Sin cupo diario ahora (se renueva cada día).' : 'Gemini TTS.' },
        { clave: 'push', nombre: 'Notificaciones (FCM / Web Push)', ok: hay('FCM_CREDENCIALES') || hay('VAPID_PRIVATE_KEY'), nota: 'Alertas con la app cerrada.' },
        { clave: 'correo', nombre: 'Correo (bienvenida y soporte)', ok: hay('RESEND_API_KEY'), nota: 'Correos a clientes.' },
        { clave: 'firms', nombre: 'Incendios (NASA FIRMS)', ok: hay('FIRMS_MAP_KEY'), nota: 'Focos de calor en el mapa.' },
        { clave: 'metricas_sal', nombre: 'Sal de métricas (METRICAS_SAL)', ok: hay('METRICAS_SAL'), nota: 'Hace irreversibles las huellas de instalación.' },
      ],
    }
  }

  return { resumen, clientes, cliente, eventos, anonimos, correos, configuracion }
}
