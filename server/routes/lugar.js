import { Router } from 'express'
import { datosDeComuna } from '../services/lugar.js'

/** GET /api/lugar/datos?cut=07408&nombre=Yerbas%20Buenas&region=Maule → { datos: [...], fuente } */
export function lugarRouter({ fetchFn } = {}) {
  const r = Router()
  r.get('/datos', async (req, res) => {
    const nombre = String(req.query.nombre ?? '').trim().slice(0, 60)
    if (!nombre) return res.status(400).json({ error: 'Falta el nombre de la comuna' })
    try {
      const d = await datosDeComuna({ cut: String(req.query.cut ?? '').slice(0, 8), nombre, region: String(req.query.region ?? '').slice(0, 40) }, fetchFn ? { fetchFn } : {})
      res.set('Cache-Control', 'public, max-age=86400').json({ datos: d.datos, fuente: d.fuente })
    } catch {
      res.status(502).json({ datos: [], fuente: null })
    }
  })
  return r
}
