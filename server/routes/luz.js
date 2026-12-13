import { Router } from 'express'
import { cortesLuz, interpretarSec, luzDeComuna } from '../services/sec.js'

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
  // La SEC bloquea las conexiones desde fuera de Chile (el servidor está en EE.UU.). La app de Android
  // la consulta desde el teléfono (en Chile) y manda aquí lo que recibió solo para interpretarlo:
  // la respuesta vuelve a ese mismo teléfono y no se guarda ni se comparte con nadie.
  r.post('/interpretar', (req, res) => {
    const cut = String(req.query.cut ?? '').trim()
    if (cut && !/^\d{5}$/.test(cut)) return res.status(400).json({ error: 'Código de comuna inválido.' })
    const { serie, porComuna } = req.body ?? {}
    const filaOk = (h) => h && typeof h === 'object' && [h.anho, h.mes, h.dia, h.hora].every((x) => Number.isInteger(Number(x)))
    if (!Array.isArray(serie) || !serie.length || serie.length > 2000 || !serie.every(filaOk))
      return res.status(400).json({ error: 'Datos de la SEC no reconocidos.' })
    if (!Array.isArray(porComuna) || porComuna.length > 600 || !porComuna.every((c) => c && typeof c.NOMBRE_COMUNA === 'string'))
      return res.status(400).json({ error: 'Datos de la SEC no reconocidos.' })
    res.set('Cache-Control', 'no-store').json(luzDeComuna(interpretarSec(serie, porComuna), cut))
  })
  return r
}
