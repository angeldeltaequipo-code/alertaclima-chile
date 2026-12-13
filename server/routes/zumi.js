import { Router } from 'express'
import { pool } from '../db/pool.js'
import { cuentaOpcional } from '../services/cuentas.js'
import { iaActiva, modeloIA, proveedorIA, preguntarIA, preguntarIAEnVivo, revisarCupo, separarRecuerdos } from '../services/zumi.js'
import { limitesDe, planDe } from '../services/planes.js'

/** Conversación con ZUMI. Con IA solo si hay clave; la app tiene su respaldo sin IA. */
export function zumiRouter({
  preguntar = preguntarIA,
  preguntarEnVivo = preguntarIAEnVivo,
  guardarReporte = (r) =>
    pool.query('INSERT INTO zumi_reportes (pregunta, respuesta, motivo, huella) VALUES ($1, $2, $3, $4)', [r.pregunta, r.respuesta, r.motivo, r.huella]),
} = {}) {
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
      const { pregunta, contexto, historial, memoria, enVivo, enLlamada } = req.body ?? {}
      const entrada = { pregunta, contexto, historial, memoria, enLlamada: enLlamada === true || enVivo === true, nombre: req.usuario?.nombre?.split(' ')[0] }
      // En la llamada: manda la primera frase apenas Claude la escribe (una línea JSON por evento).
      if (enVivo === true) {
        let abierto = false
        const abrir = () => {
          if (abierto) return
          abierto = true
          res.status(200).set({ 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' })
          res.flushHeaders?.()
        }
        try {
          const { texto: bruto, primera } = await preguntarEnVivo(entrada, {
            alPrimera: (f) => {
              abrir()
              res.write(`${JSON.stringify({ primera: f })}\n`)
            },
          })
          const { texto, recuerdos } = separarRecuerdos(bruto)
          const final = texto || bruto
          const resto = primera && final.startsWith(primera) ? final.slice(primera.length).trim() : null
          abrir()
          res.end(`${JSON.stringify({ respuesta: final, resto, recuerdos, fuente: 'ia' })}\n`)
        } catch (e) {
          if (!abierto) return next(e)
          res.end(`${JSON.stringify({ error: e.message || 'ZUMI no pudo pensar la respuesta ahora.' })}\n`)
        }
        return
      }
      const bruto = await preguntar(entrada)
      const { texto, recuerdos } = separarRecuerdos(bruto)
      res.json({ respuesta: texto || bruto, recuerdos, fuente: 'ia' })
    } catch (e) {
      next(e)
    }
  })
  // «Reportar respuesta» (Google Play pide que se pueda marcar dentro de la app una respuesta de IA ofensiva).
  r.post('/reportar', async (req, res, next) => {
    try {
      const { pregunta, respuesta, motivo = 'ofensiva' } = req.body ?? {}
      const p = typeof pregunta === 'string' ? pregunta.trim().slice(0, 600) : ''
      const t = typeof respuesta === 'string' ? respuesta.trim().slice(0, 2000) : ''
      if (!p || !t || !['ofensiva', 'equivocada', 'otra'].includes(motivo)) return res.status(400).json({ error: 'Reporte incompleto' })
      const clave = `${req.ip}`
      const ahora = Date.now()
      const previos = (reportesRecientes.get(clave) ?? []).filter((x) => ahora - x < 3600e3)
      if (previos.length >= 20) return res.status(429).json({ error: 'Demasiados reportes, prueba más tarde' })
      reportesRecientes.set(clave, [...previos, ahora])
      const inst = String(req.get('x-zumi-instalacion') ?? '')
      const huella = /^[\w-]{8,64}$/.test(inst) ? inst : null
      await guardarReporte({ pregunta: p, respuesta: t, motivo, huella })
      res.status(201).json({ ok: true })
    } catch (e) {
      next(e)
    }
  })
  return r
}

const reportesRecientes = new Map()
