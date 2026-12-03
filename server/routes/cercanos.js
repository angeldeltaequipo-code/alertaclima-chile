import { Router } from 'express'
import { lugaresCercanos } from '../services/cercanos.js'

/** GET /api/cercanos?tipo=cajero&lat=..&lng=.. → los lugares de ese tipo más cercanos, con distancia en metros. */
export function cercanosRouter() {
  const r = Router()
  r.get('/', async (req, res) => {
    try {
      const lugares = await lugaresCercanos({ tipo: String(req.query.tipo ?? ''), lat: Number(req.query.lat), lng: Number(req.query.lng) })
      res.set('Cache-Control', 'public, max-age=600').json({ lugares, fuente: '© colaboradores de OpenStreetMap (ODbL)' })
    } catch (e) {
      res.status(e.estado ?? 500).json({ error: e.message })
    }
  })
  return r
}
