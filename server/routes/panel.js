// Panel del dueño (zumichile.com/panel). Todo con la clave de administración.
//   GET /resumen?dias=30     KPIs, series, embudo, ingresos, comportamiento
//   GET /clientes?q=&orden=&filtro=&pagina=
//   GET /cliente/:id         una cuenta con su línea de tiempo
//   GET /eventos?tipo=clic&dias=30
//   GET /anonimos            instalaciones sin cuenta
//   GET /correos             consejos por correo: suscritos y enviados (sin direcciones)
//   GET /configuracion       lista de verificación comercial (sí/no)
import { Router } from 'express'
import { exigirAdmin } from '../services/autorizacion.js'

export function panelRouter({ panel }) {
  const r = Router()
  r.use(exigirAdmin)
  const manda = (fn) => async (req, res, next) => {
    try {
      const d = await fn(req)
      if (d == null) return res.status(404).json({ error: 'No existe' })
      res.set('Cache-Control', 'no-store').json(d)
    } catch (e) {
      next(e)
    }
  }
  r.get('/resumen', manda((req) => panel.resumen(req.query.dias)))
  r.get('/clientes', manda((req) => panel.clientes({ q: req.query.q, orden: req.query.orden, filtro: req.query.filtro, pagina: req.query.pagina })))
  r.get('/cliente/:id', manda((req) => (/^\d{1,12}$/.test(req.params.id) ? panel.cliente(Number(req.params.id)) : null)))
  r.get('/eventos', manda((req) => panel.eventos({ tipo: req.query.tipo, dias: req.query.dias })))
  r.get('/anonimos', manda(() => panel.anonimos()))
  r.get('/correos', manda(() => panel.correos()))
  r.get('/configuracion', manda(() => panel.configuracion()))
  return r
}
