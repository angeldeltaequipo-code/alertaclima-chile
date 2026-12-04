import { Router } from 'express'
import { pool } from '../db/pool.js'
import { borrarPredio, guardarPredio, predioDe, pronosticoNoche } from '../services/heladas.js'

/** Alerta de heladas: un predio por teléfono, ligado a su suscripción de avisos. */
export function heladasRouter() {
  const r = Router()
  r.get('/', async (req, res, next) => {
    try {
      const p = await predioDe(pool, req.query.endpoint)
      res.set('Cache-Control', 'no-store').json({ predio: p })
    } catch (e) {
      next(e)
    }
  })
  r.post('/', async (req, res, next) => {
    try {
      const p = await guardarPredio(pool, req.body ?? {})
      const pr = await pronosticoNoche(p.lat, p.lng).catch(() => null)
      res.status(201).json({ ok: true, predio: p, pronostico: pr })
    } catch (e) {
      next(e)
    }
  })
  r.delete('/', async (req, res, next) => {
    try {
      await borrarPredio(pool, req.body?.endpoint ?? req.query.endpoint)
      res.json({ ok: true })
    } catch (e) {
      next(e)
    }
  })
  return r
}
