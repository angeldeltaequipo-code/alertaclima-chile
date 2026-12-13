import { Router } from 'express'
import {
  MATICES,
  MAX_TEXTO,
  MODELO_VOZ,
  proveedorVoz,
  sintetizar,
  sintetizarMp3,
  ultimoFalloVoz,
  ultimoModelo,
  vozActiva,
  vozSinCupo,
} from '../services/voz/index.js'

// Límite por IP: frases por minuto (un reporte completo son ~8 frases).
const VENTANA = 60_000
const MAXIMO = 60
const usos = new Map()
function permitido(ip) {
  const ahora = Date.now()
  const lista = (usos.get(ip) ?? []).filter((t) => ahora - t < VENTANA)
  if (lista.length >= MAXIMO) return false
  lista.push(ahora)
  usos.set(ip, lista)
  if (usos.size > 5000) usos.clear()
  return true
}

/**
 * GET /api/voz/estado → { activa }
 * GET /api/voz?t=texto → audio/wav con la voz de ZUMI (se guarda en caché del navegador un día).
 */
export function vozRouter() {
  const r = Router()
  r.get('/estado', (req, res) =>
    res
      .set('Cache-Control', 'public, max-age=60')
      .json({
        activa: vozActiva(),
        proveedor: proveedorVoz(),
        descansa: vozSinCupo(),
        modelo: MODELO_VOZ(),
        ultimoFallo: ultimoFalloVoz(),
      }),
  )
  r.get('/', async (req, res, next) => {
    try {
      if (!vozActiva()) return res.status(503).json({ error: 'La voz de ZUMI no está disponible' })
      const t = String(req.query.t ?? '').trim()
      if (!t || t.length > MAX_TEXTO) return res.status(400).json({ error: `Texto entre 1 y ${MAX_TEXTO} caracteres` })
      if (!permitido(req.ip)) return res.status(429).json({ error: 'Demasiadas frases seguidas; espera un momento' })
      const opciones = {
        matiz: Object.hasOwn(MATICES, String(req.query.matiz)) ? String(req.query.matiz) : undefined,
        voz: typeof req.query.voz === 'string' ? req.query.voz : undefined,
      }
      if (req.query.f === 'mp3') {
        // MP3 (unas 10 veces más liviano) + la envolvente para mover la boca, en una cabecera
        const { mp3, env } = await sintetizarMp3(t, opciones)
        return res
          .set({
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'public, max-age=604800',
            'Content-Length': mp3.length,
            'X-Voz-Env': env ? env.toString('base64') : '',
            'Access-Control-Expose-Headers': 'X-Voz-Env, X-Voz-Modelo',
          })
          .send(mp3)
      }
      const wav = await sintetizar(t, opciones)
      res
        .set({
          'Content-Type': 'audio/wav',
          'Cache-Control': 'public, max-age=86400',
          'Content-Length': wav.length,
          'X-Voz-Modelo': ultimoModelo ?? 'cache',
          'Access-Control-Expose-Headers': 'X-Voz-Modelo',
        })
        .send(wav)
    } catch (e) {
      if (e?.status === 503)
        return res
          .status(503)
          .set('Retry-After', '600')
          .json({ error: 'La voz de ZUMI descansa un rato; vuelve pronto' })
      next(e)
    }
  })
  return r
}
