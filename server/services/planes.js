// Planes de pago (SaaS con ingreso mensual recurrente).
//
// - Gratis para siempre: alertas oficiales, SOS, evacuación, clima, mapa (lo que protege la vida),
//   y ZUMI con su reporte y unas preguntas al día.
// - «ZUMI+» (individual, barato): conversar con ZUMI por voz cuando quieras y avisos de 5 comunas ($3.990 al mes).
// - «ZUMI Familia»: todo lo de ZUMI+ para hasta 5 familiares y avisos de 5 comunas.
//
// Cobro:
// - Web: suscripción de Mercado Pago a nombre de Ecobrick Chile (MP_ACCESS_TOKEN), o de Flow.cl si no hay
//   Mercado Pago (FLOW_API_KEY y FLOW_SECRET_KEY). Pesos chilenos, tarjetas, cobro automático.
// - App de iPhone / Android: compras dentro de la app, unificadas por RevenueCat (webhook).
// - Cortesía: el equipo regala el plan (pruebas, prensa).
// - Bienvenida (apagada por defecto): con BIENVENIDA_DIAS > 0, cada persona tiene ZUMI Familia gratis esos
//   días desde que crea su cuenta (para una promoción). Después pasa a Gratis, salvo que elija un plan.
// - Prueba gratis (como las apps de Shopify): PRUEBA_DIAS días de ZUMI+ o Familia, sin tarjeta, una sola
//   vez por cuenta y por teléfono. Al terminar vuelve sola al plan Gratis: nunca se cobra nada sin que la
//   persona elija un plan. La app avisa los días que quedan.
//
// Todo queda apagado mientras COBRO_ACTIVO no sea "true": nadie ve límites ni precios.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { planCompartido } from './plan-compartido.js'
import { ErrorValidacion } from './reportes.js'

export const cobroActivo = () => process.env.COBRO_ACTIVO === 'true'
export const PLANES = ['gratis', 'zumi', 'familia']
export const LIMITES = {
  gratis: { comunas: 1, familiares: 1, zumiDia: 15 },
  zumi: { comunas: 5, familiares: 1, zumiDia: 150 },
  familia: { comunas: 10, familiares: 5, zumiDia: 300 },
}
const entero = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d)
/** Precios en pesos chilenos (se pueden cambiar con variables de entorno sin tocar código). */
export const precios = () => {
  const zumi = { mensual: entero(process.env.PRECIO_ZUMI_MENSUAL_CLP, 3990), anual: entero(process.env.PRECIO_ZUMI_ANUAL_CLP, 34990) }
  const familia = { mensual: entero(process.env.PRECIO_MENSUAL_CLP, 5990), anual: entero(process.env.PRECIO_ANUAL_CLP, 49990) }
  // mensual/anual sueltos = plan Familia (compatibilidad con versiones anteriores de la app)
  return { ...familia, planes: { zumi, familia }, pruebaDias: entero(process.env.PRUEBA_DIAS, 7), bienvenidaDias: bienvenidaDias(), moneda: 'CLP' }
}
/** Plan de un producto o identificador («zumi_plus_mensual», «alertaclima_familia_anual»…). */
export const planDeProducto = (id) => (/zumi/i.test(String(id ?? '')) ? 'zumi' : 'familia')
/** Límites que aplican de verdad: sin cobro activo, todos tienen los del plan Familia. */
export const limitesDe = (plan) => (cobroActivo() ? LIMITES[plan] ?? LIMITES.gratis : LIMITES.familia)

const VIGENTES = ['prueba', 'activa', 'cancelada', 'problema_pago']
/** Días de ZUMI Familia de regalo desde que se crea la cuenta (0 = sin regalo). */
export const bienvenidaDias = () => entero(process.env.BIENVENIDA_DIAS, 0)

/** Plan vigente de una persona: { plan, estado, origen, periodo, venceEn } (gratis si no hay). */
export async function planDe(db, usuarioId) {
  if (!usuarioId) return { plan: 'gratis', estado: null }
  const { rows } = await db.query(
    `SELECT * FROM suscripciones
     WHERE usuario_id = $1 AND estado = ANY($2) AND (vence_en IS NULL OR vence_en > now())
     ORDER BY (plan = 'familia') DESC, (estado = 'activa') DESC, vence_en DESC NULLS FIRST LIMIT 1`,
    [usuarioId, VIGENTES],
  )
  const s = rows[0]
  // el plan Familia que le comparte otra persona vale más que un ZUMI+ propio
  const ajeno = s?.plan === 'familia' ? null : await planCompartido(db, usuarioId)
  if (ajeno) return ajeno
  if (s) return { plan: s.plan, estado: s.estado, origen: s.origen, periodo: s.periodo, venceEn: s.vence_en, id: String(s.id) }
  // prueba gratis sin tarjeta, vigente
  const { rows: pr } = await db.query('SELECT plan, vence_en FROM pruebas_gratis WHERE usuario_id = $1 AND vence_en > now()', [usuarioId]).catch(() => ({ rows: [] }))
  if (pr[0]) return { plan: pr[0].plan, estado: 'prueba', origen: 'prueba', periodo: null, venceEn: pr[0].vence_en, diasRestantes: Math.max(1, Math.ceil((new Date(pr[0].vence_en) - Date.now()) / 864e5)) }
  // sin suscripción: los primeros meses desde que creó su cuenta, ZUMI Familia de regalo
  const dias = bienvenidaDias()
  if (dias > 0) {
    const { rows: u } = await db.query('SELECT creado_en FROM usuarios WHERE id = $1', [usuarioId])
    const desde = u[0]?.creado_en ? new Date(u[0].creado_en) : null
    const vence = desde ? new Date(desde.getTime() + dias * 864e5) : null
    if (vence && vence > new Date()) return { plan: 'familia', estado: 'bienvenida', origen: 'bienvenida', periodo: null, venceEn: vence }
  }
  return { plan: 'gratis', estado: null }
}

/** Crea o actualiza una suscripción por (origen, externo_id) y anota el evento si cambió de estado. */
export async function guardarSuscripcion(db, { usuarioId, origen, externoId, plan = 'familia', periodo = 'mensual', estado, montoClp = null, venceEn = null, detalle = null }) {
  const { rows } = await db.query(
    `INSERT INTO suscripciones (usuario_id, origen, externo_id, periodo, estado, monto_clp, vence_en, plan)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (origen, externo_id) DO UPDATE SET
       usuario_id = EXCLUDED.usuario_id, periodo = EXCLUDED.periodo, estado = EXCLUDED.estado, plan = EXCLUDED.plan,
       monto_clp = COALESCE(EXCLUDED.monto_clp, suscripciones.monto_clp), vence_en = EXCLUDED.vence_en, actualizada_en = now()
     RETURNING id, (xmax = 0) AS nueva`,
    [usuarioId, origen, externoId, periodo, estado, montoClp, venceEn, PLANES.includes(plan) && plan !== 'gratis' ? plan : 'familia'],
  )
  await db.query('INSERT INTO suscripcion_eventos (suscripcion_id, tipo, detalle) VALUES ($1, $2, $3)', [rows[0].id, estado, detalle])
  return { id: String(rows[0].id), nueva: rows[0].nueva }
}

// ---------------- Flow (web, Chile) ----------------
// Flujo: cliente en Flow → la persona registra su tarjeta en Flow → se crea la suscripción al plan.
// Flow cobra solo cada mes o año y avisa a /api/pagos/flow; además se resincroniza al consultar el plan.
// Credenciales: FLOW_API_KEY y FLOW_SECRET_KEY (flow.cl → Mis datos → Integración). FLOW_SANDBOX=true para pruebas.
export const flowActivo = () => Boolean(process.env.FLOW_API_KEY && process.env.FLOW_SECRET_KEY)
const flowBase = () => (process.env.FLOW_SANDBOX === 'true' ? 'https://sandbox.flow.cl/api' : 'https://www.flow.cl/api')
const appUrl = () => process.env.APP_URL ?? 'https://zumichile.com/app/'
const apiUrl = () => (process.env.API_PUBLICA ?? process.env.RENDER_EXTERNAL_URL ?? 'https://alertaclima-api.onrender.com').replace(/\/$/, '')
export const PLANES_FLOW = {
  familia: { mensual: () => process.env.FLOW_PLAN_MENSUAL ?? 'alertaclima_familia_mensual', anual: () => process.env.FLOW_PLAN_ANUAL ?? 'alertaclima_familia_anual' },
  zumi: { mensual: () => process.env.FLOW_PLAN_ZUMI_MENSUAL ?? 'alertaclima_zumi_mensual', anual: () => process.env.FLOW_PLAN_ZUMI_ANUAL ?? 'alertaclima_zumi_anual' },
}
const NOMBRE_PLAN = { zumi: 'ZUMI+', familia: 'ZUMI Familia' }
const planValido = (p) => (p === 'zumi' ? 'zumi' : 'familia')

/** Firma de Flow: parámetros ordenados por nombre, «nombre+valor» concatenados, HMAC-SHA256 con la clave secreta. */
export function firmaFlow(params, secreto = process.env.FLOW_SECRET_KEY) {
  const texto = Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('')
  return createHmac('sha256', secreto).update(texto).digest('hex')
}

async function flow(ruta, params = {}, { metodo = 'POST', fetchFn = fetch } = {}) {
  const p = Object.fromEntries(Object.entries({ apiKey: process.env.FLOW_API_KEY, ...params }).filter(([, v]) => v != null).map(([k, v]) => [k, String(v)]))
  const cuerpo = new URLSearchParams({ ...p, s: firmaFlow(p) })
  let r
  try {
    r = metodo === 'GET'
      ? await fetchFn(`${flowBase()}${ruta}?${cuerpo}`, { signal: AbortSignal.timeout(20000) })
      : await fetchFn(`${flowBase()}${ruta}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: cuerpo.toString(), signal: AbortSignal.timeout(20000) })
  } catch (err) {
    console.error('Flow sin respuesta:', err.cause?.code ?? err.message)
    throw new ErrorValidacion('No pudimos conectar con el sistema de pago. Inténtalo en un momento.', 502)
  }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new ErrorValidacion('No pudimos conectar con el sistema de pago. Inténtalo en un momento.', 502)
    e.codigoFlow = d.code
    e.motivo = String(d.message ?? r.status).slice(0, 160)
    console.error('Flow', ruta, r.status, e.motivo)
    throw e
  }
  return d
}

const correoValido = (c) => typeof c === 'string' && c.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)

/** Crea los planes en Flow si aún no existen (una vez por arranque). */
let planesListos = null
export async function asegurarPlanesFlow({ fetchFn = fetch } = {}) {
  planesListos ??= (async () => {
    const p = precios()
    for (const plan of ['zumi', 'familia'])
      for (const periodo of ['mensual', 'anual']) {
        const planId = PLANES_FLOW[plan][periodo]()
        try {
          await flow('/plans/get', { planId }, { metodo: 'GET', fetchFn })
        } catch {
          await flow('/plans/create', {
            planId,
            name: `${NOMBRE_PLAN[plan]} (${periodo})`,
            currency: 'CLP',
            amount: p.planes[plan][periodo],
            interval: periodo === 'anual' ? 4 : 3,
            interval_count: 1,
            trial_period_days: p.pruebaDias,
            urlCallback: `${apiUrl()}/api/pagos/flow`,
          }, { fetchFn })
        }
      }
  })().catch((e) => {
    planesListos = null
    throw e
  })
  return planesListos
}

/** Paso 1: cliente en Flow y enlace para registrar la tarjeta. Devuelve { url } para abrir. */
export async function suscribirWeb(db, usuario, { plan = 'familia', periodo, correo }, { fetchFn = fetch } = {}) {
  plan = planValido(plan)
  if (!cobroActivo() || !proveedorWeb()) throw new ErrorValidacion('Los pagos en la web aún no están disponibles.', 503)
  if (periodo !== 'mensual' && periodo !== 'anual') throw new ErrorValidacion('Elige mensual o anual')
  if (!correoValido(correo)) throw new ErrorValidacion('Escribe un correo válido para el comprobante de pago')
  if (proveedorWeb() === 'mercadopago') return suscribirMp(db, usuario, { plan, periodo, correo }, { fetchFn })
  await asegurarPlanesFlow({ fetchFn })
  const { rows } = await db.query('SELECT flow_cliente FROM usuarios WHERE id = $1', [usuario.id])
  let cliente = rows[0]?.flow_cliente
  if (!cliente) {
    const c = await flow('/customer/create', { name: String(usuario.nombre ?? 'Cliente ZUMI').slice(0, 80), email: correo, externalId: `u:${usuario.id}` }, { fetchFn })
    cliente = c.customerId
  }
  await db.query('UPDATE usuarios SET correo_cobro = $2, flow_cliente = $3 WHERE id = $1', [usuario.id, correo, cliente])
  const reg = await flow('/customer/register', { customerId: cliente, url_return: `${apiUrl()}/api/pagos/flow/tarjeta?p=${periodo}&plan=${plan}` }, { fetchFn })
  return { url: `${reg.url}?token=${encodeURIComponent(reg.token)}` }
}

/** Fecha de Flow («2026-11-30 10:00:00», hora de Chile) a Date. */
const fechaFlow = (t) => (t ? new Date(`${String(t).replace(' ', 'T')}-03:00`) : null)

/** Estado de Flow → estado propio. status: 1 activa, 2 en prueba, 4 cancelada; morose: 1 o 2 = cobro pendiente. */
export function estadoFlow(s) {
  const st = Number(s.status)
  let estado = st === 2 ? 'prueba' : st === 1 ? 'activa' : st === 4 ? 'cancelada' : 'pendiente'
  if (estado === 'activa' && Number(s.morose) > 0) estado = 'problema_pago'
  if ((estado === 'activa' || estado === 'prueba') && Number(s.cancel_at_period_end) === 1) estado = 'cancelada'
  const fin = fechaFlow(s.period_end ?? s.trial_end ?? s.next_invoice_date)
  const venceEn = fin ? new Date(fin.getTime() + (estado === 'cancelada' ? 0 : 3 * 86400e3)) : estado === 'cancelada' ? new Date() : null
  return { estado, venceEn }
}

/** Guarda una suscripción de Flow con su estado actual. */
async function guardarFlow(db, usuarioId, s) {
  const { estado, venceEn } = estadoFlow(s)
  const plan = s.planId === PLANES_FLOW.zumi.mensual() || s.planId === PLANES_FLOW.zumi.anual() ? 'zumi' : 'familia'
  const anual = s.planId === PLANES_FLOW[plan].anual()
  const p = precios().planes[plan]
  await guardarSuscripcion(db, {
    usuarioId,
    origen: 'flow',
    externoId: String(s.subscriptionId),
    plan,
    periodo: anual ? 'anual' : 'mensual',
    estado,
    montoClp: anual ? p.anual : p.mensual,
    venceEn,
    detalle: { status: s.status, morose: s.morose ?? null },
  })
  return estado
}

/** Paso 2 (Flow vuelve con el token del registro de tarjeta): crea la suscripción. Devuelve a dónde redirigir. */
export async function tarjetaRegistrada(db, { token, periodo, plan = 'familia' }, { fetchFn = fetch } = {}) {
  if (!token) return `${appUrl()}?plan=error`
  const r = await flow('/customer/getRegisterStatus', { token }, { metodo: 'GET', fetchFn })
  if (String(r.status) !== '1') return `${appUrl()}?plan=cancelado`
  const { rows } = await db.query('SELECT id FROM usuarios WHERE flow_cliente = $1', [r.customerId])
  if (!rows[0]) return `${appUrl()}?plan=error`
  const usuarioId = rows[0].id
  // ¿Ya tiene una vigente en Flow? (por si recarga la página)
  const { rows: ya } = await db.query(`SELECT 1 FROM suscripciones WHERE usuario_id = $1 AND origen = 'flow' AND estado IN ('prueba', 'activa', 'problema_pago')`, [usuarioId])
  if (!ya.length) {
    const s = await flow('/subscription/create', { planId: PLANES_FLOW[planValido(plan)][periodo === 'anual' ? 'anual' : 'mensual'](), customerId: r.customerId }, { fetchFn })
    await guardarFlow(db, usuarioId, s)
  }
  return `${appUrl()}?plan=gracias`
}

/** Resincroniza las suscripciones de Flow de una persona (consulta su estado real en Flow). */
export async function sincronizarFlow(db, usuarioId, { fetchFn = fetch, soloViejas = false } = {}) {
  if (!flowActivo()) return 0
  const { rows } = await db.query(
    `SELECT usuario_id, externo_id FROM suscripciones WHERE usuario_id = $1 AND origen = 'flow' AND estado IN ('prueba', 'activa', 'problema_pago', 'cancelada', 'pendiente')
     ${soloViejas ? "AND actualizada_en < now() - interval '6 hours'" : ''}`,
    [usuarioId],
  )
  for (const r of rows) await guardarFlow(db, r.usuario_id, await flow('/subscription/get', { subscriptionId: r.externo_id }, { metodo: 'GET', fetchFn }))
  return rows.length
}

/** Aviso de Flow por un cobro del plan: se verifica el pago con Flow y se resincroniza a quien pagó. */
export async function avisoFlow(db, { token }, { fetchFn = fetch } = {}) {
  if (!token) return { ignorado: true }
  const pago = await flow('/payment/getStatus', { token }, { metodo: 'GET', fetchFn })
  const correo = pago.payer
  if (!correo) return { ignorado: true }
  const { rows } = await db.query('SELECT id FROM usuarios WHERE lower(correo_cobro) = lower($1)', [correo])
  for (const u of rows) await sincronizarFlow(db, u.id, { fetchFn })
  return { usuarios: rows.length, estadoPago: pago.status }
}

export async function cancelarWeb(db, usuario, { fetchFn = fetch } = {}) {
  let canceladasMp = 0
  if (mpActivo()) {
    const { rows: mps } = await db.query(`SELECT externo_id FROM suscripciones WHERE usuario_id = $1 AND origen = 'mercadopago' AND estado IN ('pendiente', 'activa', 'problema_pago')`, [usuario.id])
    for (const r of mps) {
      // Mercado Pago no cobra más; el plan sigue hasta la fecha del próximo cobro (lo ya pagado)
      await guardarMp(db, await mp(`/preapproval/${encodeURIComponent(r.externo_id)}`, { metodo: 'PUT', cuerpo: { status: 'cancelled' }, fetchFn }))
      canceladasMp++
    }
  }
  if (!flowActivo()) return { canceladas: canceladasMp }
  const { rows } = await db.query(`SELECT externo_id FROM suscripciones WHERE usuario_id = $1 AND origen = 'flow' AND estado IN ('prueba', 'activa', 'problema_pago', 'pendiente')`, [usuario.id])
  for (const r of rows) {
    // Al final del periodo: sigue teniendo el plan hasta la fecha que ya pagó.
    const s = await flow('/subscription/cancel', { subscriptionId: r.externo_id, at_period_end: 1 }, { fetchFn })
    await guardarFlow(db, usuario.id, s)
  }
  return { canceladas: rows.length + canceladasMp }
}

// ---------------- Mercado Pago (web, Chile) ----------------
// Suscripción sin plan asociado («preapproval» pendiente): ZUMI la crea con el monto y la frecuencia, y la persona
// la autoriza en la página de Mercado Pago (init_point). Mercado Pago cobra solo cada mes o año y avisa a
// /api/pagos/mp; todo aviso se verifica consultando la suscripción a Mercado Pago (nunca se cree el cuerpo).
// Credenciales: MP_ACCESS_TOKEN (Mercado Pago → Tus integraciones → Credenciales de producción) y, opcional,
// MP_WEBHOOK_SECRET (la clave secreta de los avisos) para rechazar avisos falsos antes de consultar.
// Ojo: Mercado Pago exige que el correo que la persona escribe sea el mismo de su cuenta de Mercado Pago.
export const mpActivo = () => Boolean(process.env.MP_ACCESS_TOKEN)
/** Proveedor de pagos en la web: Mercado Pago si está configurado, si no Flow, si no ninguno. */
export const proveedorWeb = () => (mpActivo() ? 'mercadopago' : flowActivo() ? 'flow' : null)
const MP_API = 'https://api.mercadopago.com'

async function mp(ruta, { metodo = 'GET', cuerpo, fetchFn = fetch } = {}) {
  let r
  try {
    r = await fetchFn(`${MP_API}${ruta}`, {
      method: metodo,
      headers: { authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json' },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(20000),
    })
  } catch (err) {
    console.error('Mercado Pago sin respuesta:', err.cause?.code ?? err.message)
    throw new ErrorValidacion('No pudimos conectar con el sistema de pago. Inténtalo en un momento.', 502)
  }
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new ErrorValidacion('No pudimos conectar con el sistema de pago. Inténtalo en un momento.', 502)
    e.motivo = String(d.message ?? r.status).slice(0, 160)
    console.error('Mercado Pago', ruta, r.status, e.motivo)
    throw e
  }
  return d
}

/** Referencia que viaja con la suscripción: «u:<usuario>:<plan>:<periodo>». */
export const referenciaMp = (usuarioId, plan, periodo) => `u:${usuarioId}:${planValido(plan)}:${periodo === 'anual' ? 'anual' : 'mensual'}`
export function leerReferenciaMp(ref) {
  const m = /^u:(\d+):(zumi|familia):(mensual|anual)$/.exec(String(ref ?? ''))
  return m ? { usuarioId: Number(m[1]), plan: m[2], periodo: m[3] } : null
}

/** Estado de Mercado Pago → estado propio. authorized = activa; paused = cobro con problema; cancelled = cancelada. */
export function estadoMp(s) {
  const st = String(s.status ?? '')
  const estado = st === 'authorized' ? 'activa' : st === 'paused' ? 'problema_pago' : st === 'cancelled' ? 'cancelada' : 'pendiente'
  const prox = s.next_payment_date ? new Date(s.next_payment_date) : null
  // activa: hasta el próximo cobro + 3 días de margen; cancelada: lo ya pagado (hasta el próximo cobro que no se hará)
  const venceEn = estado === 'activa' || estado === 'problema_pago'
    ? (prox ? new Date(prox.getTime() + 3 * 86400e3) : null)
    : estado === 'cancelada' ? (prox && prox > new Date() ? prox : new Date()) : null
  return { estado, venceEn }
}

async function guardarMp(db, s) {
  const ref = leerReferenciaMp(s.external_reference)
  if (!ref) return null
  const { estado, venceEn } = estadoMp(s)
  const p = precios().planes[ref.plan]
  await guardarSuscripcion(db, {
    usuarioId: ref.usuarioId,
    origen: 'mercadopago',
    externoId: String(s.id),
    plan: ref.plan,
    periodo: ref.periodo,
    estado,
    montoClp: Math.round(Number(s.auto_recurring?.transaction_amount)) || p[ref.periodo],
    venceEn,
    detalle: { status: s.status },
  })
  return { ...ref, estado }
}

/** Crea la suscripción pendiente en Mercado Pago y devuelve { url } de su página para autorizarla. */
async function suscribirMp(db, usuario, { plan, periodo, correo }, { fetchFn = fetch } = {}) {
  const monto = precios().planes[plan][periodo]
  const s = await mp('/preapproval', {
    metodo: 'POST',
    fetchFn,
    cuerpo: {
      reason: `${NOMBRE_PLAN[plan]} (${periodo})`,
      external_reference: referenciaMp(usuario.id, plan, periodo),
      payer_email: correo,
      auto_recurring: { frequency: periodo === 'anual' ? 12 : 1, frequency_type: 'months', transaction_amount: monto, currency_id: 'CLP' },
      back_url: `${apiUrl()}/api/pagos/mp/vuelta`,
      status: 'pending',
    },
  })
  await db.query('UPDATE usuarios SET correo_cobro = $2 WHERE id = $1', [usuario.id, correo])
  await guardarMp(db, s)
  if (!s.init_point) throw new ErrorValidacion('No pudimos abrir el pago. Inténtalo en un momento.', 502)
  return { url: s.init_point }
}

/** Resincroniza con Mercado Pago las suscripciones de una persona. */
export async function sincronizarMp(db, usuarioId, { fetchFn = fetch, soloViejas = false } = {}) {
  if (!mpActivo()) return 0
  const { rows } = await db.query(
    `SELECT externo_id FROM suscripciones WHERE usuario_id = $1 AND origen = 'mercadopago' AND estado IN ('pendiente', 'activa', 'problema_pago', 'cancelada')
     ${soloViejas ? "AND actualizada_en < now() - interval '6 hours'" : ''}`,
    [usuarioId],
  )
  for (const r of rows) await guardarMp(db, await mp(`/preapproval/${encodeURIComponent(r.externo_id)}`, { fetchFn }))
  return rows.length
}

/** Firma de un aviso de Mercado Pago (x-signature «ts=…,v1=…»), si hay MP_WEBHOOK_SECRET. Sin clave: se acepta y se verifica consultando. */
export function firmaMpValida({ firma, idSolicitud, idDato }, secreto = process.env.MP_WEBHOOK_SECRET) {
  if (!secreto) return true
  const partes = Object.fromEntries(String(firma ?? '').split(',').map((x) => x.trim().split('=')))
  if (!partes.ts || !partes.v1) return false
  const manifiesto = `id:${String(idDato ?? '').toLowerCase()};request-id:${idSolicitud ?? ''};ts:${partes.ts};`
  const esperada = createHmac('sha256', secreto).update(manifiesto).digest('hex')
  const a = Buffer.from(esperada)
  const b = Buffer.from(String(partes.v1))
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Aviso de Mercado Pago: se consulta la suscripción (o el cobro y luego su suscripción) y se guarda su estado real. */
export async function avisoMp(db, { tipo, id }, { fetchFn = fetch } = {}) {
  if (!mpActivo() || !id) return { ignorado: true }
  let preapprovalId = null
  if (/preapproval$/.test(String(tipo))) preapprovalId = id
  else if (/authorized_payment/.test(String(tipo))) preapprovalId = (await mp(`/authorized_payments/${encodeURIComponent(id)}`, { fetchFn })).preapproval_id
  if (!preapprovalId) return { ignorado: true }
  const r = await guardarMp(db, await mp(`/preapproval/${encodeURIComponent(preapprovalId)}`, { fetchFn }))
  return r ?? { ignorado: true }
}

/** La persona vuelve de Mercado Pago: se confirma su suscripción y se le muestra el resultado. */
export async function vueltaMp(db, { preapprovalId }, { fetchFn = fetch } = {}) {
  if (!preapprovalId || !mpActivo()) return `${appUrl()}?plan=error`
  const r = await guardarMp(db, await mp(`/preapproval/${encodeURIComponent(preapprovalId)}`, { fetchFn }))
  if (!r) return `${appUrl()}?plan=error`
  return `${appUrl()}?plan=${r.estado === 'activa' ? 'gracias' : r.estado === 'cancelada' ? 'cancelado' : 'pendiente'}`
}

// ---------------- RevenueCat (App Store y Google Play) ----------------
export function autorizacionRevenueCat(cabecera, secreto = process.env.REVENUECAT_WEBHOOK_SECRET) {
  if (!secreto) return false
  const recibido = Buffer.from(String(cabecera ?? '').replace(/^Bearer\s+/i, ''))
  const esperado = Buffer.from(secreto)
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado)
}

const ESTADO_RC = {
  INITIAL_PURCHASE: 'activa',
  RENEWAL: 'activa',
  UNCANCELLATION: 'activa',
  PRODUCT_CHANGE: 'activa',
  SUBSCRIPTION_EXTENDED: 'activa',
  TEMPORARY_ENTITLEMENT_GRANT: 'activa',
  CANCELLATION: 'cancelada',
  EXPIRATION: 'vencida',
  BILLING_ISSUE: 'problema_pago',
}

/**
 * Una sola fila por persona y producto, venga del webhook o de la sincronización: así una compra no se
 * cuenta dos veces. Google manda «producto:plan_base» en el webhook y solo «producto» en la API.
 */
const idTienda = (usuarioId, producto) => `rc:${usuarioId}:${String(producto ?? '').split(':')[0]}`

/** Evento de RevenueCat. El app_user_id de la app es «u:<id de usuario>». */
export async function eventoRevenueCat(db, evento) {
  const e = evento?.event ?? evento
  let estado = ESTADO_RC[e?.type]
  if (!estado) return { ignorado: true }
  const ids = [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])]
  const usuarioId = ids.map((x) => /^u:(\d+)$/.exec(String(x ?? ''))?.[1]).find(Boolean)
  if (!usuarioId) return { ignorado: true }
  if (estado === 'activa' && e.period_type === 'TRIAL') estado = 'prueba'
  const anual = /anual|annual|year/i.test(e.product_id ?? '')
  const plan = planDeProducto(e.product_id ?? e.entitlement_ids?.join(' '))
  const p = precios().planes[plan]
  await guardarSuscripcion(db, {
    usuarioId,
    origen: e.store === 'PLAY_STORE' ? 'google' : 'apple',
    externoId: idTienda(usuarioId, e.product_id),
    plan,
    periodo: anual ? 'anual' : 'mensual',
    estado,
    montoClp: e.currency === 'CLP' && e.price_in_purchased_currency ? Math.round(e.price_in_purchased_currency) : anual ? p.anual : p.mensual,
    venceEn: e.expiration_at_ms ? new Date(e.expiration_at_ms) : null,
    detalle: { tipo: e.type, producto: e.product_id ?? null, entorno: e.environment ?? null },
  })
  return { estado }
}

/**
 * Respaldo del webhook: se consulta a RevenueCat el estado real de la persona (API secreta,
 * REVENUECAT_API_KEY) y se guardan sus suscripciones. Lo llama la app después de comprar o restaurar,
 * y /yo de vez en cuando, por si se perdió un aviso. Sin la clave, no hace nada.
 */
export const revenueCatActivo = () => Boolean(process.env.REVENUECAT_API_KEY)
export async function sincronizarRevenueCat(db, usuarioId, { fetchFn = fetch } = {}) {
  if (!revenueCatActivo()) return { sincronizadas: 0 }
  const r = await fetchFn(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(`u:${usuarioId}`)}`, {
    headers: { authorization: `Bearer ${process.env.REVENUECAT_API_KEY}`, accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (r.status === 404) return { sincronizadas: 0 }
  if (!r.ok) throw new Error(`RevenueCat ${r.status}`)
  const d = await r.json()
  const subs = d?.subscriber?.subscriptions ?? {}
  let n = 0
  for (const [productId, s] of Object.entries(subs)) {
    const vence = s.expires_date ? new Date(s.expires_date) : null
    let estado = 'activa'
    if (s.billing_issues_detected_at) estado = 'problema_pago'
    if (s.unsubscribe_detected_at) estado = 'cancelada'
    if (vence && vence < new Date()) estado = 'vencida'
    else if (s.period_type === 'trial' && estado === 'activa') estado = 'prueba'
    const anual = /anual|annual|year/i.test(productId)
    const plan = planDeProducto(productId)
    const p = precios().planes[plan]
    await guardarSuscripcion(db, {
      usuarioId,
      origen: s.store === 'play_store' ? 'google' : 'apple',
      externoId: idTienda(usuarioId, productId),
      plan,
      periodo: anual ? 'anual' : 'mensual',
      estado,
      montoClp: anual ? p.anual : p.mensual,
      venceEn: vence,
      detalle: { origen: 'sincronizacion', producto: productId },
    })
    n++
  }
  return { sincronizadas: n }
}

// ---------------- Cortesía y métricas ----------------
export async function regalarPlan(db, usuarioId, dias) {
  const d = Number(dias)
  if (!/^\d+$/.test(String(usuarioId)) || !Number.isFinite(d) || d < 1 || d > 3650) throw new ErrorValidacion('Indica el usuario y entre 1 y 3650 días')
  const { rowCount } = await db.query('SELECT 1 FROM usuarios WHERE id = $1', [usuarioId])
  if (!rowCount) throw new ErrorValidacion('Ese usuario no existe', 404)
  return guardarSuscripcion(db, { usuarioId, origen: 'cortesia', externoId: `c:${usuarioId}`, estado: 'activa', montoClp: 0, venceEn: new Date(Date.now() + d * 86400e3) })
}

/** MRR, suscriptores por origen, pruebas, altas y bajas de los últimos 30 días. */
export async function metricas(db) {
  const { rows: activas } = await db.query(
    `SELECT origen, estado, periodo, monto_clp FROM suscripciones
     WHERE estado = ANY($1) AND (vence_en IS NULL OR vence_en > now())`,
    [VIGENTES],
  )
  const pagando = activas.filter((s) => s.origen !== 'cortesia' && (s.estado === 'activa' || s.estado === 'problema_pago'))
  const mrr = Math.round(pagando.reduce((a, s) => a + (s.monto_clp ?? 0) / (s.periodo === 'anual' ? 12 : 1), 0))
  const porOrigen = {}
  for (const s of activas) porOrigen[s.origen] = (porOrigen[s.origen] ?? 0) + 1
  const { rows: ev } = await db.query(
    `SELECT e.tipo, count(DISTINCT e.suscripcion_id)::int AS n FROM suscripcion_eventos e JOIN suscripciones s ON s.id = e.suscripcion_id
     WHERE e.creado_en > now() - interval '30 days' AND s.origen <> 'cortesia' GROUP BY e.tipo`,
  )
  const e30 = Object.fromEntries(ev.map((r) => [r.tipo, r.n]))
  const { rows: u } = await db.query('SELECT count(*)::int AS n FROM usuarios')
  return {
    cobroActivo: cobroActivo(),
    mrrClp: mrr,
    arrClp: mrr * 12,
    pagando: pagando.length,
    enPrueba: activas.filter((s) => s.estado === 'prueba').length,
    cortesia: porOrigen.cortesia ?? 0,
    problemaPago: activas.filter((s) => s.estado === 'problema_pago').length,
    porOrigen,
    ultimos30: { altas: e30.activa ?? 0, pruebas: e30.prueba ?? 0, cancelaciones: e30.cancelada ?? 0, vencidas: e30.vencida ?? 0 },
    usuarios: u[0].n,
    conversion: u[0].n ? Math.round((pagando.length / u[0].n) * 1000) / 10 : 0,
  }
}

// ---------------- Prueba gratis sin tarjeta ----------------
const INSTALACION = /^[\w-]{8,64}$/

/** ¿Puede empezar la prueba? (nunca la usó esta cuenta ni este teléfono, y no tiene un plan pagado) */
export async function pruebaDisponible(db, usuarioId, instalacion) {
  if (!cobroActivo() || precios().pruebaDias <= 0 || !usuarioId) return false
  const inst = INSTALACION.test(instalacion ?? '') ? instalacion : null
  const { rows } = await db.query('SELECT 1 FROM pruebas_gratis WHERE usuario_id = $1 OR ($2::text IS NOT NULL AND instalacion = $2) LIMIT 1', [usuarioId, inst])
  if (rows.length) return false
  const p = await planDe(db, usuarioId)
  return p.plan === 'gratis' || p.estado === 'bienvenida'
}

/** Empieza la prueba gratis de un plan. Devuelve el plan vigente. */
export async function empezarPrueba(db, usuarioId, { plan = 'zumi', instalacion } = {}) {
  if (!['zumi', 'familia'].includes(plan)) throw new ErrorValidacion('Plan desconocido')
  if (!(await pruebaDisponible(db, usuarioId, instalacion))) throw new ErrorValidacion('La prueba gratis ya se usó en esta cuenta o en este teléfono.', 409)
  const inst = INSTALACION.test(instalacion ?? '') ? instalacion : null
  const dias = precios().pruebaDias
  try {
    await db.query(`INSERT INTO pruebas_gratis (usuario_id, instalacion, plan, vence_en) VALUES ($1, $2, $3, now() + make_interval(days => $4))`, [usuarioId, inst, plan, dias])
  } catch (e) {
    if (e.code === '23505') throw new ErrorValidacion('La prueba gratis ya se usó en esta cuenta o en este teléfono.', 409)
    throw e
  }
  return planDe(db, usuarioId)
}

