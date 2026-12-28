import express, { Router } from 'express'
import { pool } from '../db/pool.js'
import { exigirCuenta } from '../services/cuentas.js'
import { miPlanCompartido, sacarDelPlan, salirDelPlan, unirseAlPlan } from '../services/plan-compartido.js'
import { exigirAdmin } from '../services/autorizacion.js'
import {
  LIMITES,
  autorizacionRevenueCat,
  avisoFlow,
  avisoMp,
  firmaMpValida,
  proveedorWeb,
  sincronizarMp,
  vueltaMp,
  cancelarWeb,
  cobroActivo,
  empezarPrueba,
  eventoRevenueCat,
  pruebaDisponible,
  limitesDe,
  metricas,
  planDe,
  precios,
  regalarPlan,
  sincronizarFlow,
  sincronizarRevenueCat,
  suscribirWeb,
  tarjetaRegistrada,
} from '../services/planes.js'

/** GET /api/planes (público), /yo, /web, /cancelar. */
export function planesRouter() {
  const r = Router()
  r.get('/', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json({
      cobroActivo: cobroActivo(),
      precios: precios(),
      limites: LIMITES,
      pagos: { web: cobroActivo() && Boolean(proveedorWeb()), proveedorWeb: proveedorWeb(), app: cobroActivo() },
    })
  })
  r.get('/yo', exigirCuenta(pool), async (req, res, next) => {
    try {
      // Si pagó en la web, se confirma con Flow de vez en cuando (por si se perdió un aviso).
      await sincronizarFlow(pool, req.usuario.id, { soloViejas: true }).catch((e) => console.error('Sincronizar Flow:', e.message))
      await sincronizarMp(pool, req.usuario.id, { soloViejas: true }).catch((e) => console.error('Sincronizar Mercado Pago:', e.message))
      const p = await planDe(pool, req.usuario.id)
      const prueba = await pruebaDisponible(pool, req.usuario.id, req.get('x-zumi-instalacion')).catch(() => false)
      res.set('Cache-Control', 'no-store').json({ ...p, limites: limitesDe(p.plan), cobroActivo: cobroActivo(), pruebaDisponible: prueba })
    } catch (e) {
      next(e)
    }
  })
  // Después de comprar o restaurar en la tienda: confirma con RevenueCat sin esperar el webhook
  r.post('/sincronizar-tienda', exigirCuenta(pool), async (req, res, next) => {
    try {
      await sincronizarRevenueCat(pool, req.usuario.id).catch((e) => console.error('Sincronizar RevenueCat:', e.message))
      const p = await planDe(pool, req.usuario.id)
      res.set('Cache-Control', 'no-store').json({ ...p, limites: limitesDe(p.plan), cobroActivo: cobroActivo(), pruebaDisponible: false })
    } catch (e) {
      next(e)
    }
  })
  // Plan Familia compartido: el código de quien paga, unirse, sacar a alguien o salirse
  const estado = async (id) => {
    const p = await planDe(pool, id)
    return { ...p, limites: limitesDe(p.plan), cobroActivo: cobroActivo(), pruebaDisponible: false }
  }
  const intentos = new Map() // adivinar códigos: 10 intentos por hora y cuenta
  r.get('/compartido', exigirCuenta(pool), (req, res, next) => miPlanCompartido(pool, req.usuario.id).then((d) => res.set('Cache-Control', 'no-store').json(d)).catch(next))
  r.post('/compartido/renovar', exigirCuenta(pool), (req, res, next) => miPlanCompartido(pool, req.usuario.id, { renovar: true }).then((d) => res.json(d)).catch(next))
  r.post('/compartido/unirse', exigirCuenta(pool), async (req, res, next) => {
    try {
      const k = String(req.usuario.id)
      const i = intentos.get(k)
      if (i && Date.now() - i.t < 3600e3 && i.n >= 10) return res.status(429).json({ error: 'Muchos intentos. Prueba en una hora.' })
      if (intentos.size > 5000) intentos.clear()
      intentos.set(k, i && Date.now() - i.t < 3600e3 ? { t: i.t, n: i.n + 1 } : { t: Date.now(), n: 1 })
      await unirseAlPlan(pool, req.usuario.id, req.body?.codigo)
      res.json(await estado(req.usuario.id))
    } catch (e) {
      next(e)
    }
  })
  r.post('/compartido/salir', exigirCuenta(pool), (req, res, next) => salirDelPlan(pool, req.usuario.id).then(() => estado(req.usuario.id)).then((d) => res.json(d)).catch(next))
  r.post('/compartido/sacar', exigirCuenta(pool), async (req, res, next) => {
    try {
      if (!/^\d{1,18}$/.test(String(req.body?.id ?? ''))) return res.status(400).json({ error: 'Persona inválida' })
      await sacarDelPlan(pool, req.usuario.id, req.body.id)
      res.json(await miPlanCompartido(pool, req.usuario.id))
    } catch (e) {
      next(e)
    }
  })
  // Prueba gratis sin tarjeta (una vez por cuenta y por teléfono)
  r.post('/prueba', exigirCuenta(pool), async (req, res, next) => {
    try {
      const p = await empezarPrueba(pool, req.usuario.id, { plan: req.body?.plan, instalacion: req.get('x-zumi-instalacion') })
      res.json({ ...p, limites: limitesDe(p.plan), cobroActivo: cobroActivo(), pruebaDisponible: false })
    } catch (e) {
      next(e)
    }
  })
  r.post('/web', exigirCuenta(pool), async (req, res, next) => {
    try {
      res.json(await suscribirWeb(pool, req.usuario, { plan: req.body?.plan, periodo: req.body?.periodo, correo: req.body?.correo }))
    } catch (e) {
      next(e)
    }
  })
  r.post('/cancelar', exigirCuenta(pool), async (req, res, next) => {
    try {
      res.json(await cancelarWeb(pool, req.usuario))
    } catch (e) {
      next(e)
    }
  })
  return r
}

/** Avisos de los proveedores de pago (webhooks). Responden rápido y nunca filtran detalles. */
export function pagosRouter() {
  const r = Router()
  // Flow envía formularios (application/x-www-form-urlencoded) con un token; todo se verifica consultando a Flow.
  r.use(express.urlencoded({ extended: false, limit: '10kb' }))
  r.post('/flow/tarjeta', async (req, res) => {
    let destino
    try {
      destino = await tarjetaRegistrada(pool, { token: req.body?.token, periodo: req.query.p, plan: req.query.plan })
    } catch (e) {
      console.error('Registro de tarjeta Flow:', e.message)
      destino = `${process.env.APP_URL ?? 'https://zumichile.com/app/'}?plan=error`
    }
    res.redirect(303, destino)
  })
  r.post('/flow', async (req, res) => {
    try {
      await avisoFlow(pool, { token: req.body?.token })
    } catch (e) {
      console.error('Aviso Flow:', e.message)
      return res.status(500).json({ ok: false }) // Flow reintenta
    }
    res.json({ ok: true })
  })
  // Mercado Pago: la persona vuelve con ?preapproval_id=… y los avisos llegan como JSON o por la URL
  r.get('/mp/vuelta', async (req, res) => {
    let destino
    try {
      destino = await vueltaMp(pool, { preapprovalId: req.query.preapproval_id })
    } catch (e) {
      console.error('Vuelta Mercado Pago:', e.message)
      destino = `${process.env.APP_URL ?? 'https://zumichile.com/app/'}?plan=error`
    }
    res.redirect(303, destino)
  })
  r.post('/mp', express.json({ limit: '20kb' }), async (req, res) => {
    const tipo = req.body?.type ?? req.query.type ?? req.query.topic
    const id = req.body?.data?.id ?? req.query['data.id'] ?? req.query.id
    if (!firmaMpValida({ firma: req.get('x-signature'), idSolicitud: req.get('x-request-id'), idDato: req.query['data.id'] ?? id })) return res.status(401).json({ ok: false })
    try {
      await avisoMp(pool, { tipo, id })
    } catch (e) {
      console.error('Aviso Mercado Pago:', e.message)
      return res.status(500).json({ ok: false }) // Mercado Pago reintenta
    }
    res.json({ ok: true })
  })
  r.post('/revenuecat', async (req, res) => {
    if (!autorizacionRevenueCat(req.get('authorization'))) return res.status(401).json({ ok: false })
    try {
      await eventoRevenueCat(pool, req.body)
    } catch (e) {
      console.error('Evento RevenueCat:', e.message)
      return res.status(500).json({ ok: false })
    }
    res.json({ ok: true })
  })
  return r
}

/** Administración: métricas de ingresos y regalar el plan. */
export function adminPlanesRouter() {
  const r = Router()
  r.use(exigirAdmin)
  r.get('/metricas', async (req, res, next) => {
    try {
      res.json(await metricas(pool))
    } catch (e) {
      next(e)
    }
  })
  r.post('/cortesia', async (req, res, next) => {
    try {
      res.json(await regalarPlan(pool, req.body?.usuarioId, req.body?.dias))
    } catch (e) {
      next(e)
    }
  })
  return r
}
