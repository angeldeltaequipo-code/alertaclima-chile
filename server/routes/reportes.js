import express, { Router } from 'express'
import { avisarComunaReporte } from '../services/avisos-vecinos.js'
import { pool, sinConexion } from '../db/pool.js'
import { hashReportante, hashVotante } from '../services/privacidad.js'
import { crearReporte, ErrorValidacion, listarReportes, reportePorId, votar } from '../services/reportes.js'
import { exigirCuentaSiActiva } from '../services/cuentas.js'
import { REGLAS_FOTOS, agregarFoto, denunciarFoto, hashClave, leerFoto, nuevaClaveEdicion } from '../services/fotos.js'

const dispositivoValido = (d) => typeof d === 'string' && /^[\w-]{16,64}$/.test(d)

// Rutas HTTP de los reportes. `emitir(evento, reporte)` avisa en tiempo real a la sala de la comuna.
export function reportesRouter({ emitir = () => {} } = {}) {
  const r = Router()
  // Ver reportes es libre; crear y votar exige cuenta (cuando el inicio de sesión está activado).
  const conCuenta = exigirCuentaSiActiva(pool)

  r.get('/', async (req, res, next) => {
    try {
      const reportes = await listarReportes(pool, req.query.comuna)
      res.set('Cache-Control', 'no-store').json({ reportes, hora: new Date().toISOString() })
    } catch (e) {
      // Sin base (p. ej. Neon sin cuota) la lista queda vacía en vez de un error: la app sigue normal.
      if (sinConexion(e)) return res.set('Cache-Control', 'no-store').json({ reportes: [], sinBase: true, hora: new Date().toISOString() })
      next(e)
    }
  })

  r.post('/', conCuenta, async (req, res, next) => {
    try {
      // La clave de edición se entrega una sola vez a quien creó el reporte (para subir la foto).
      const clave = nuevaClaveEdicion()
      const reporte = await crearReporte(pool, req.body, hashReportante(req.ip), hashClave(clave), req.usuario?.id ?? null)
      emitir('reporte:nuevo', reporte)
      res.status(201).json({ reporte, clave_edicion: clave })
    } catch (e) {
      next(e)
    }
  })

  r.post(
    '/:id/foto',
    express.raw({ type: ['image/jpeg', 'image/webp'], limit: REGLAS_FOTOS.maxBytes }),
    async (req, res, next) => {
      try {
        await agregarFoto(pool, req.params.id, req.get('x-clave-edicion'), req.body)
        const reporte = await reportePorId(pool, req.params.id)
        emitir('reporte:actualizado', reporte)
        res.status(201).json({ reporte })
      } catch (e) {
        next(e)
      }
    },
  )

  r.post('/:id/votos', conCuenta, async (req, res, next) => {
    try {
      const { voto, dispositivo } = req.body ?? {}
      if (!dispositivoValido(dispositivo)) throw new ErrorValidacion('Falta el identificador del dispositivo')
      const { avisarVecinos, ...reporte } = await votar(pool, req.params.id, Number(voto), hashVotante(dispositivo))
      emitir(reporte.estado === 'activo' ? 'reporte:actualizado' : 'reporte:retirado', reporte)
      res.json({ reporte })
      // 3 vecinos lo confirman: ZUMI avisa a quienes siguen esa comuna (después de responder, sin demorar el voto)
      if (avisarVecinos) avisarComunaReporte(pool, reporte).catch((e) => console.error('Aviso vecinal:', e.message))
    } catch (e) {
      next(e)
    }
  })

  return r
}

/** Fotos: lectura pública (solo las visibles) y denuncias. */
export function fotosRouter({ emitir = () => {} } = {}) {
  const r = Router()

  r.get('/:id', async (req, res, next) => {
    try {
      const f = await leerFoto(pool, req.params.id)
      res.set({ 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=3600' }).send(f.datos)
    } catch (e) {
      next(e)
    }
  })

  r.post('/:id/denuncias', async (req, res, next) => {
    try {
      const { dispositivo } = req.body ?? {}
      if (!dispositivoValido(dispositivo)) throw new ErrorValidacion('Falta el identificador del dispositivo')
      const resultado = await denunciarFoto(pool, req.params.id, hashVotante(dispositivo))
      if (resultado.estado !== 'visible') {
        const reporte = await reportePorId(pool, resultado.report_id)
        if (reporte) emitir('reporte:actualizado', reporte)
      }
      res.json({ oculta: resultado.estado !== 'visible' })
    } catch (e) {
      next(e)
    }
  })

  return r
}
