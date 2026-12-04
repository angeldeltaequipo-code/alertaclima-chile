import { Router } from 'express'
import { pool } from '../db/pool.js'
import { parteDiario } from '../services/parte.js'

/** El parte diario de ZUMI (público, para radios, municipios y colegios). */
export function parteRouter() {
  const r = Router()
  r.get('/:cut', async (req, res, next) => {
    try {
      const p = await parteDiario(pool, req.params.cut)
      res.set('Cache-Control', 'public, max-age=600')
      if (req.query.formato === 'texto') return res.type('text/plain; charset=utf-8').send(p.texto)
      res.json(p)
    } catch (e) {
      next(e)
    }
  })
  return r
}
