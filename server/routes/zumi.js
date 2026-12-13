import { Router } from 'express'
import { pool } from '../db/pool.js'
import { cuentaOpcional } from '../services/cuentas.js'
import { iaActiva, modeloIA, proveedorIA, preguntarIA, revisarCupo, separarRecuerdos } from '../services/zumi.js'
import { limitesDe, planDe } from '../services/planes.js'

/** Conversación con ZUMI. Con IA solo si hay clave; la app tiene su respaldo sin IA. */
export function zumiRouter({ preguntar = preguntarIA } = {}) {
  const r = Router()
  r.get('/config', (req, res) => res.json({ ia: iaActiva(), proveedor: proveedorIA(), modelo: modeloIA() }))
  // Con o sin cuenta: sin cuenta, el cupo diario es por instalación de la app (un número al azar que
  // inventa la app, no identifica a la persona); si no viene, por IP.
  r.post('/preguntar', cuentaOpcional(pool), async (req, res, next) => {
    try {
      if (!iaActiva()) return res.status(503).json({ error: 'La conversación con IA no está activa', codigo: 'sin-ia' })
      const { plan } = req.usuario ? await planDe(pool, req.usuario.id) : { plan: 'gratis' }
      const inst = String(req.get('x-zumi-instalacion') ?? '')
      const clave = req.usuario ? `u${req.usuario.id}` : /^[\w-]{8,64}$/.test(inst) ? `i${inst}` : `ip${req.ip}`
      revisarCupo(clave, Date.now(), { porDia: limitesDe(plan).zumiDia })
      const { pregunta, contexto, historial, memoria } = req.body ?? {}
      const bruto = await preguntar({
        pregunta,
        contexto,
        historial,
        memoria,
        nombre: req.usuario?.nombre?.split(' ')[0],
      })
      const { texto, recuerdos } = separarRecuerdos(bruto)
      res.json({ respuesta: texto || bruto, recuerdos, fuente: 'ia' })
    } catch (e) {
      next(e)
    }
  })
  return r
}
