import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { autorizacionRevenueCat, estadoFlow, eventoRevenueCat, firmaFlow, limitesDe, suscribirWeb, tarjetaRegistrada } from '../services/planes.js'
import { revisarCupo } from '../services/zumi.js'

// Base de datos falsa: anota las consultas y responde lo mínimo.
function dbFalsa() {
  const q = []
  return {
    q,
    query: async (sql, p) => {
      q.push({ sql, p })
      if (/INSERT INTO suscripciones/.test(sql)) return { rows: [{ id: 7, nueva: true }] }
      return { rows: [], rowCount: 1 }
    },
  }
}

test('sin cobro activo todos tienen los límites del plan Familia', () => {
  delete process.env.COBRO_ACTIVO
  assert.equal(limitesDe('gratis').comunas, 10)
  process.env.COBRO_ACTIVO = 'true'
  assert.equal(limitesDe('gratis').comunas, 1)
  assert.equal(limitesDe('familia').familiares, 5)
})

test('firma de Flow: parámetros ordenados, nombre+valor, HMAC-SHA256', () => {
  const esperada = createHmac('sha256', 'sec').update('amount1990apiKeyKplanIdp1').digest('hex')
  assert.equal(firmaFlow({ planId: 'p1', apiKey: 'K', amount: '1990' }, 'sec'), esperada)
})

// Flow falso: responde según la ruta y anota lo que se le pidió.
function flowFalso(respuestas) {
  const llamadas = []
  const f = async (url, o = {}) => {
    const u = new URL(url)
    const ruta = u.pathname.replace(/^\/api/, '')
    const params = Object.fromEntries(o.body ? new URLSearchParams(o.body) : u.searchParams)
    llamadas.push({ ruta, params })
    const r = respuestas[ruta]
    if (r === undefined) return { ok: false, status: 400, json: async () => ({ code: 1, message: 'no existe' }) }
    return { ok: true, json: async () => (typeof r === 'function' ? r(params) : r) }
  }
  return { f, llamadas }
}

test('suscripción web con Flow: crea cliente y devuelve el enlace para registrar la tarjeta', async () => {
  process.env.COBRO_ACTIVO = 'true'
  process.env.FLOW_API_KEY = 'K'
  process.env.FLOW_SECRET_KEY = 'S'
  const { f, llamadas } = flowFalso({
    '/plans/get': { planId: 'x' },
    '/customer/create': { customerId: 'cus_1' },
    '/customer/register': { url: 'https://flow/registrar', token: 'tok1' },
  })
  const db = dbFalsa()
  const r = await suscribirWeb(db, { id: 5, nombre: 'Rosa M.' }, { periodo: 'anual', correo: 'ana@correo.cl' }, { fetchFn: f })
  assert.equal(r.url, 'https://flow/registrar?token=tok1')
  const crear = llamadas.find((l) => l.ruta === '/customer/create')
  assert.equal(crear.params.externalId, 'u:5')
  assert.equal(crear.params.s, firmaFlow(Object.fromEntries(Object.entries(crear.params).filter(([k]) => k !== 's')), 'S'))
  assert.match(llamadas.find((l) => l.ruta === '/customer/register').params.url_return, /\/api\/pagos\/flow\/tarjeta\?p=anual&plan=familia$/)
  await assert.rejects(suscribirWeb(db, { id: 5 }, { periodo: 'anual', correo: 'malo' }, { fetchFn: f }), /correo/)
})

test('al volver de Flow con la tarjeta registrada se crea la suscripción', async () => {
  const { f, llamadas } = flowFalso({
    '/customer/getRegisterStatus': { status: '1', customerId: 'cus_1' },
    '/subscription/create': (p) => ({ subscriptionId: 'sus_1', planId: p.planId, status: 2, trial_end: '2026-11-06 10:00:00' }),
  })
  const db = {
    q: [],
    query: async (sql, p) => {
      db.q.push({ sql, p })
      if (/FROM usuarios WHERE flow_cliente/.test(sql)) return { rows: [{ id: 5 }] }
      if (/INSERT INTO suscripciones/.test(sql)) return { rows: [{ id: 7, nueva: true }] }
      return { rows: [] }
    },
  }
  const destino = await tarjetaRegistrada(db, { token: 't', periodo: 'mensual' }, { fetchFn: f })
  assert.match(destino, /\?plan=gracias$/)
  assert.equal(llamadas.find((l) => l.ruta === '/subscription/create').params.planId, 'alertaclima_familia_mensual')
  const ins = db.q.find((x) => /INSERT INTO suscripciones/.test(x.sql))
  assert.deepEqual([ins.p[1], ins.p[2], ins.p[4]], ['flow', 'sus_1', 'prueba'])
  const { f: f2 } = flowFalso({ '/customer/getRegisterStatus': { status: '0' } })
  assert.match(await tarjetaRegistrada(db, { token: 't' }, { fetchFn: f2 }), /plan=cancelado/)
})

test('estados de Flow: prueba, activa, morosa y cancelada al final del periodo', () => {
  assert.equal(estadoFlow({ status: 2 }).estado, 'prueba')
  assert.equal(estadoFlow({ status: 1, morose: 0, period_end: '2026-12-01 00:00:00' }).estado, 'activa')
  assert.equal(estadoFlow({ status: 1, morose: 1 }).estado, 'problema_pago')
  const c = estadoFlow({ status: 1, cancel_at_period_end: 1, period_end: '2026-12-01 00:00:00' })
  assert.equal(c.estado, 'cancelada')
  assert.equal(c.venceEn.toISOString(), '2026-12-01T03:00:00.000Z')
  assert.equal(estadoFlow({ status: 4 }).estado, 'cancelada')
})

test('eventos de RevenueCat: compra, prueba, vencimiento y autorización', async () => {
  const db = dbFalsa()
  const base = { app_user_id: 'u:9', store: 'PLAY_STORE', original_transaction_id: 'GPA.1', product_id: 'familia_anual', expiration_at_ms: Date.now() + 1e9, currency: 'CLP', price_in_purchased_currency: 14990 }
  assert.equal((await eventoRevenueCat(db, { event: { ...base, type: 'INITIAL_PURCHASE', period_type: 'TRIAL' } })).estado, 'prueba')
  assert.equal((await eventoRevenueCat(db, { event: { ...base, type: 'RENEWAL', period_type: 'NORMAL' } })).estado, 'activa')
  assert.equal((await eventoRevenueCat(db, { event: { ...base, type: 'EXPIRATION' } })).estado, 'vencida')
  assert.equal((await eventoRevenueCat(db, { event: { ...base, app_user_id: '$RCAnonymousID:x', type: 'RENEWAL' } })).ignorado, true)
  const ins = db.q.find((x) => /INSERT INTO suscripciones/.test(x.sql))
  assert.equal(ins.p[1], 'google')
  assert.equal(ins.p[3], 'anual')
  process.env.REVENUECAT_WEBHOOK_SECRET = 'clave-secreta'
  assert.equal(autorizacionRevenueCat('Bearer clave-secreta'), true)
  assert.equal(autorizacionRevenueCat('Bearer otra'), false)
})

test('cupo diario de ZUMI según el plan', () => {
  for (let i = 0; i < 5; i++) revisarCupo('plan-test', 1000 + i * 4000e3, { porDia: 5 })
  assert.throws(() => revisarCupo('plan-test', 1000 + 5 * 4000e3, { porDia: 5 }), (e) => e.motivo === 'limite-plan')
})

test('3 niveles: precios por plan, límites y plan según el producto de la tienda', async () => {
  const { precios, LIMITES, planDeProducto, eventoRevenueCat } = await import('../services/planes.js')
  const p = precios()
  assert.equal(p.planes.zumi.mensual, 3990)
  assert.equal(p.planes.zumi.anual, 34990)
  assert.equal(p.planes.familia.mensual, 5990)
  assert.equal(p.mensual, p.planes.familia.mensual) // compatibilidad
  assert.ok(LIMITES.zumi.zumiDia > LIMITES.gratis.zumiDia && LIMITES.familia.familiares > LIMITES.zumi.familiares)
  assert.equal(planDeProducto('zumi_plus_mensual'), 'zumi')
  assert.equal(planDeProducto('alertaclima_familia_anual'), 'familia')
  const guardadas = []
  const db = { query: async (sql, args) => (sql.startsWith('INSERT INTO suscripciones') ? (guardadas.push(args), { rows: [{ id: 1, nueva: true }] }) : { rows: [] }) }
  await eventoRevenueCat(db, { event: { type: 'INITIAL_PURCHASE', app_user_id: 'u:7', product_id: 'zumi_plus_anual', store: 'PLAY_STORE', id: 'x' } })
  assert.equal(guardadas[0][7], 'zumi')
  assert.equal(guardadas[0][3], 'anual')
})

test('bienvenida (promoción, apagada por defecto): ZUMI Familia gratis N días desde que se crea la cuenta', async () => {
  const { planDe } = await import('../services/planes.js')
  process.env.BIENVENIDA_DIAS = '90'
  const db = (creado) => ({ query: async (sql) => (/FROM (suscripciones|pruebas_gratis|plan_invitados)/.test(sql) ? { rows: [] } : { rows: [{ creado_en: creado }] }) })
  const hace = (d) => new Date(Date.now() - d * 864e5)
  const nuevo = await planDe(db(hace(10)), 5)
  assert.equal(nuevo.plan, 'familia')
  assert.equal(nuevo.estado, 'bienvenida')
  assert.ok(nuevo.venceEn > new Date())
  assert.equal((await planDe(db(hace(91)), 5)).plan, 'gratis')
  assert.equal((await planDe(db(hace(1)), null)).plan, 'gratis')
  delete process.env.BIENVENIDA_DIAS
  assert.equal((await planDe(db(hace(1)), 5)).plan, 'gratis')
})

test('prueba gratis sin tarjeta: una vez por cuenta y por teléfono, y después vuelve a Gratis', async () => {
  const { empezarPrueba, pruebaDisponible, planDe } = await import('../services/planes.js')
  const antes = process.env.COBRO_ACTIVO
  process.env.COBRO_ACTIVO = 'true'
  const pruebas = []
  const db = {
    query: async (sql, p) => {
      if (/FROM suscripciones/.test(sql)) return { rows: [] }
      if (/SELECT creado_en/.test(sql)) return { rows: [] }
      if (/SELECT plan, vence_en FROM pruebas_gratis/.test(sql)) return { rows: pruebas.filter((x) => x.usuario_id === p[0] && x.vence_en > new Date()) }
      if (/SELECT 1 FROM pruebas_gratis/.test(sql)) return { rows: pruebas.filter((x) => x.usuario_id === p[0] || (p[1] && x.instalacion === p[1])) }
      if (/INSERT INTO pruebas_gratis/.test(sql)) {
        pruebas.push({ usuario_id: p[0], instalacion: p[1], plan: p[2], vence_en: new Date(Date.now() + p[3] * 864e5) })
        return { rows: [] }
      }
      throw new Error('sql inesperado: ' + sql)
    },
  }
  assert.equal(await pruebaDisponible(db, 1, 'telefono-ana-1'), true)
  const p = await empezarPrueba(db, 1, { plan: 'zumi', instalacion: 'telefono-ana-1' })
  assert.equal(p.plan, 'zumi')
  assert.equal(p.estado, 'prueba')
  assert.equal(p.diasRestantes, 7)
  // misma cuenta, o cuenta nueva en el mismo teléfono: no se repite
  await assert.rejects(empezarPrueba(db, 1, { plan: 'familia' }), /ya se usó/)
  await assert.rejects(empezarPrueba(db, 2, { plan: 'zumi', instalacion: 'telefono-ana-1' }), /ya se usó/)
  assert.equal(await pruebaDisponible(db, 3, 'otro-telefono-9'), true)
  // terminada: vuelve sola a Gratis y no se ofrece de nuevo
  pruebas[0].vence_en = new Date(Date.now() - 1000)
  assert.equal((await planDe(db, 1)).plan, 'gratis')
  assert.equal(await pruebaDisponible(db, 1, 'telefono-ana-1'), false)
  // sin cobro activo no hay prueba (todos tienen todo)
  process.env.COBRO_ACTIVO = 'false'
  assert.equal(await pruebaDisponible(db, 5, 'x-telefono-5'), false)
  if (antes === undefined) delete process.env.COBRO_ACTIVO
  else process.env.COBRO_ACTIVO = antes
})

test('sincronizar con RevenueCat (respaldo del webhook): guarda lo que la tienda dice', async () => {
  const { sincronizarRevenueCat } = await import('../services/planes.js')
  process.env.REVENUECAT_API_KEY = 'sk_prueba'
  const guardadas = []
  const db = { query: async (sql, p) => (/INSERT INTO suscripciones/.test(sql) ? (guardadas.push(p), { rows: [{ id: 1, nueva: true }] }) : { rows: [] }) }
  const fetchFn = async (u, o) => {
    assert.match(u, /subscribers\/u%3A7$/)
    assert.equal(o.headers.authorization, 'Bearer sk_prueba')
    return { ok: true, status: 200, json: async () => ({ subscriber: { subscriptions: {
      zumi_anual: { expires_date: new Date(Date.now() + 100 * 864e5).toISOString(), store: 'play_store', period_type: 'normal', original_purchase_date: '2026-11-01T00:00:00Z' },
      familia_mensual: { expires_date: new Date(Date.now() - 864e5).toISOString(), store: 'app_store', period_type: 'normal' },
    } } }) }
  }
  const r = await sincronizarRevenueCat(db, 7, { fetchFn })
  assert.equal(r.sincronizadas, 2)
  assert.deepEqual(guardadas.map((g) => [g[1], g[3], g[4], g[7]]), [['google', 'anual', 'activa', 'zumi'], ['apple', 'mensual', 'vencida', 'familia']])
  delete process.env.REVENUECAT_API_KEY
  assert.deepEqual(await sincronizarRevenueCat(db, 7, { fetchFn }), { sincronizadas: 0 })
})

test('una compra de Google avisada por el webhook y por la sincronización queda en una sola fila', async () => {
  const { sincronizarRevenueCat, eventoRevenueCat: evento } = await import('../services/planes.js')
  process.env.REVENUECAT_API_KEY = 'sk_prueba'
  const ids = []
  const db = { query: async (sql, p) => (/INSERT INTO suscripciones/.test(sql) ? (ids.push(p[2]), { rows: [{ id: 1, nueva: true }] }) : { rows: [] }) }
  await evento(db, { event: { type: 'INITIAL_PURCHASE', app_user_id: 'u:7', product_id: 'zumi_plus_mensual:mensual', store: 'PLAY_STORE', original_transaction_id: 'GPA.1' } })
  const fetchFn = async () => ({ ok: true, status: 200, json: async () => ({ subscriber: { subscriptions: { zumi_plus_mensual: { store: 'play_store', period_type: 'normal' } } } }) })
  await sincronizarRevenueCat(db, 7, { fetchFn })
  delete process.env.REVENUECAT_API_KEY
  assert.deepEqual(ids, ['rc:7:zumi_plus_mensual', 'rc:7:zumi_plus_mensual'])
})

// ---------------- Mercado Pago ----------------
import { avisoMp, estadoMp, firmaMpValida, leerReferenciaMp, proveedorWeb, referenciaMp, vueltaMp } from '../services/planes.js'

function mpFalso(respuestas) {
  const llamadas = []
  const f = async (url, o = {}) => {
    const u = new URL(url)
    llamadas.push({ ruta: u.pathname, metodo: o.method ?? 'GET', cuerpo: o.body ? JSON.parse(o.body) : null, auth: o.headers?.authorization })
    const r = respuestas[`${o.method ?? 'GET'} ${u.pathname}`]
    return { ok: Boolean(r), status: r ? 200 : 404, json: async () => r ?? { message: 'no' } }
  }
  f.llamadas = llamadas
  return f
}

test('Mercado Pago va primero en la web si tiene credencial', () => {
  delete process.env.MP_ACCESS_TOKEN
  delete process.env.FLOW_API_KEY
  delete process.env.FLOW_SECRET_KEY
  assert.equal(proveedorWeb(), null)
  process.env.FLOW_API_KEY = 'k'
  process.env.FLOW_SECRET_KEY = 's'
  assert.equal(proveedorWeb(), 'flow')
  process.env.MP_ACCESS_TOKEN = 'APP_USR-x'
  assert.equal(proveedorWeb(), 'mercadopago')
  delete process.env.FLOW_API_KEY
  delete process.env.FLOW_SECRET_KEY
})

test('referencia de Mercado Pago: ida y vuelta, y rechaza basura', () => {
  assert.deepEqual(leerReferenciaMp(referenciaMp(42, 'zumi', 'anual')), { usuarioId: 42, plan: 'zumi', periodo: 'anual' })
  assert.equal(leerReferenciaMp('u:1;DROP'), null)
})

test('estados de Mercado Pago', () => {
  const prox = '2027-01-20T10:00:00.000-03:00'
  assert.equal(estadoMp({ status: 'authorized', next_payment_date: prox }).estado, 'activa')
  assert.ok(estadoMp({ status: 'authorized', next_payment_date: prox }).venceEn > new Date(prox))
  assert.equal(estadoMp({ status: 'pending' }).estado, 'pendiente')
  assert.equal(estadoMp({ status: 'paused', next_payment_date: prox }).estado, 'problema_pago')
  assert.equal(estadoMp({ status: 'cancelled' }).estado, 'cancelada')
})

test('suscribirse en la web con Mercado Pago crea la suscripción pendiente y devuelve su página', async () => {
  process.env.COBRO_ACTIVO = 'true'
  process.env.MP_ACCESS_TOKEN = 'APP_USR-x'
  const db = dbFalsa()
  const f = mpFalso({ 'POST /preapproval': { id: 'pre1', status: 'pending', external_reference: 'u:5:zumi:mensual', init_point: 'https://www.mercadopago.cl/subscriptions/checkout?preapproval_id=pre1', auto_recurring: { transaction_amount: 3990 } } })
  const r = await suscribirWeb(db, { id: 5, nombre: 'Ana' }, { plan: 'zumi', periodo: 'mensual', correo: 'ana@correo.cl' }, { fetchFn: f })
  assert.match(r.url, /preapproval_id=pre1/)
  const c = f.llamadas[0].cuerpo
  assert.equal(c.payer_email, 'ana@correo.cl')
  assert.equal(c.external_reference, 'u:5:zumi:mensual')
  assert.deepEqual(c.auto_recurring, { frequency: 1, frequency_type: 'months', transaction_amount: 3990, currency_id: 'CLP' })
  assert.equal(f.llamadas[0].auth, 'Bearer APP_USR-x')
  const ins = db.q.find((x) => /INSERT INTO suscripciones/.test(x.sql))
  assert.deepEqual(ins.p.slice(0, 5), [5, 'mercadopago', 'pre1', 'mensual', 'pendiente'])
})

test('el plan anual de Mercado Pago cobra cada 12 meses', async () => {
  const f = mpFalso({ 'POST /preapproval': { id: 'pre2', status: 'pending', external_reference: 'u:5:familia:anual', init_point: 'https://x' } })
  await suscribirWeb(dbFalsa(), { id: 5 }, { plan: 'familia', periodo: 'anual', correo: 'ana@correo.cl' }, { fetchFn: f })
  assert.equal(f.llamadas[0].cuerpo.auto_recurring.frequency, 12)
  assert.equal(f.llamadas[0].cuerpo.auto_recurring.transaction_amount, 49990)
})

test('un aviso de Mercado Pago se verifica consultando la suscripción', async () => {
  const db = dbFalsa()
  const f = mpFalso({
    'GET /authorized_payments/pay9': { preapproval_id: 'pre1' },
    'GET /preapproval/pre1': { id: 'pre1', status: 'authorized', external_reference: 'u:5:zumi:mensual', next_payment_date: '2027-01-20T10:00:00.000-03:00', auto_recurring: { transaction_amount: 3990 } },
  })
  const r = await avisoMp(db, { tipo: 'subscription_authorized_payment', id: 'pay9' }, { fetchFn: f })
  assert.equal(r.estado, 'activa')
  assert.deepEqual(f.llamadas.map((x) => x.ruta), ['/authorized_payments/pay9', '/preapproval/pre1'])
  assert.equal((await avisoMp(db, { tipo: 'payment', id: 'x' }, { fetchFn: f })).ignorado, true)
})

test('al volver de Mercado Pago se muestra el resultado real', async () => {
  const f = mpFalso({ 'GET /preapproval/pre1': { id: 'pre1', status: 'authorized', external_reference: 'u:5:zumi:mensual' } })
  assert.match(await vueltaMp(dbFalsa(), { preapprovalId: 'pre1' }, { fetchFn: f }), /plan=gracias$/)
  assert.match(await vueltaMp(dbFalsa(), { preapprovalId: null }, { fetchFn: f }), /plan=error$/)
})

test('firma de los avisos de Mercado Pago', () => {
  const secreto = 'sec'
  const v1 = createHmac('sha256', secreto).update('id:abc123;request-id:req-1;ts:1700000000;').digest('hex')
  assert.equal(firmaMpValida({ firma: `ts=1700000000,v1=${v1}`, idSolicitud: 'req-1', idDato: 'ABC123' }, secreto), true)
  assert.equal(firmaMpValida({ firma: `ts=1700000000,v1=${'0'.repeat(64)}`, idSolicitud: 'req-1', idDato: 'abc123' }, secreto), false)
  assert.equal(firmaMpValida({ firma: null }, ''), true) // sin clave: se acepta y se verifica consultando
  delete process.env.MP_ACCESS_TOKEN
  delete process.env.COBRO_ACTIVO
})
