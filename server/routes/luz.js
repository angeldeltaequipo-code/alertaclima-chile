import { Router } from 'express'
import { cortesLuz, luzDeComuna } from '../services/sec.js'

/** Cortes de luz (SEC): GET /api/luz?cut=07401 → la comuna, su región, el país y las comunas más afectadas. */
export function luzRouter({ fuente = cortesLuz } = {}) {
  const r = Router()
  r.get('/', async (req, res) => {
    const cut = String(req.query.cut ?? '').trim()
    if (cut && !/^\d{5}$/.test(cut)) return res.status(400).json({ error: 'Código de comuna inválido.' })
    try {
      const datos = await fuente()
      res.set('Cache-Control', 'public, max-age=300').json(luzDeComuna(datos, cut))
    } catch (e) {
      console.warn('Cortes de luz: la SEC falló:', e.message, e.cause?.code ?? '', e.cause?.message ?? '')
      res.status(503).set('Cache-Control', 'no-store').json({ error: 'La SEC no respondió. Intenta en unos minutos.' })
    }
  })
  return r
}
