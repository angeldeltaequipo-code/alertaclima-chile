// Programa de aliados.
//   POST /api/aliados/visita { codigo }      → cuenta un escaneo del QR; responde { nombre } del aliado (o null)
//   POST /api/aliados/mio    { codigo }      → (con cuenta) asigna a la persona el aliado que la trajo
//   GET  /api/admin/aliados                  → (admin) lista con escaneos, cuentas, pagando y comisión del mes
//   POST /api/admin/aliados  { nombre, tipo, comuna, contacto, comision?, codigo? } → (admin) crea uno
//   PATCH /api/admin/aliados/:id { activo?, contacto?, comision? }              → (admin) cambia uno
import { Router } from 'express'
import { pool } from '../db/pool.js'
import { exigirCuenta } from '../services/cuentas.js'
import { exigirAdmin } from '../services/autorizacion.js'
import { asignarAliado, cambiarAliado, crearAliado, listarAliados, registrarVisita } from '../services/aliados.js'

// cupo simple por IP para los escaneos: 120 por hora (un almacén con wifi compartido no se bloquea)
const cupos = new Map()
function dentroDeCupo(ip, ahora = Date.now()) {
  const c = cupos.get(ip)
  if (!c || ahora - c.t > 3600e3) {
    cupos.set(ip, { t: ahora, n: 1 })
    if (cupos.size > 5000) cupos.clear()
    return true
  }
  c.n += 1
  return c.n <= 120
}

const responder = (fn) => async (req, res, next) => {
  try {
    await fn(req, res)
  } catch (e) {
    if (e.estado) return res.status(e.estado).json({ error: e.message })
    next(e)
  }
}

export function aliadosRouter({ db = pool } = {}) {
  const r = Router()
  r.post(
    '/visita',
    responder(async (req, res) => {
      if (!dentroDeCupo(req.ip)) return res.status(429).json({ error: 'Demasiadas visitas' })
      res.json({ nombre: await registrarVisita(db, req.body?.codigo) })
    }),
  )
  r.post(
    '/mio',
    exigirCuenta(db),
    responder(async (req, res) => {
      res.json({ aliado: await asignarAliado(db, req.usuario.id, req.body?.codigo) })
    }),
  )
  return r
}

export function adminAliadosRouter({ db = pool } = {}) {
  const r = Router()
  r.use(exigirAdmin)
  r.get('/', responder(async (req, res) => res.json({ aliados: await listarAliados(db) })))
  r.post('/', responder(async (req, res) => res.status(201).json({ aliado: await crearAliado(db, req.body ?? {}) })))
  r.patch('/:id', responder(async (req, res) => res.json({ aliado: await cambiarAliado(db, req.params.id, req.body ?? {}) })))
  return r
}
