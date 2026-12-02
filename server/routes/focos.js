import { Router } from 'express'

/** GET /api/focos → focos de calor de las últimas 24 h en Chile (NASA FIRMS), con su comuna. */
export function focosRouter({ focos }) {
  const r = Router()
  r.get('/', async (req, res) => {
    try {
      const d = await focos.obtener()
      res.set('Cache-Control', 'public, max-age=600').json({ fuente: 'NASA FIRMS (VIIRS)', ...d })
    } catch (e) {
      console.error('Focos:', e.message)
      res.status(503).json({ error: 'Los datos de focos de calor no están disponibles ahora.' })
    }
  })
  return r
}
