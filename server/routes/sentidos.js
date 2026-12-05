import express, { Router } from 'express'
import { pool } from '../db/pool.js'
import { resumen, votar } from '../services/sentidos.js'

/** «¿Lo sentiste?»: GET /api/sismos/:id/sentido?comuna=…  ·  POST /api/sismos/:id/sentido { intensidad, comuna } */
export function sentidosRouter() {
  const r = Router()
  r.use(express.json({ limit: '4kb' }))
  r.get('/:id/sentido', async (req, res, next) => {
    try {
      res.set('Cache-Control', 'no-store').json(await resumen(pool, req.params.id, req.query.comuna, req.get('x-zumi-instalacion') ? (await import('../services/metricas.js')).huellaDe(req.get('x-zumi-instalacion')) : null))
    } catch (e) {
      next(e)
    }
  })
  r.post('/:id/sentido', async (req, res, next) => {
    try {
      res.json(await votar(pool, req.body ?? {}, req.params.id, req.get('x-zumi-instalacion')))
    } catch (e) {
      next(e)
    }
  })
  return r
}
