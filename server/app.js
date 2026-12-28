import { lugarRouter } from './routes/lugar.js'
import { calleRouter } from './routes/calle.js'
import { soporteRouter } from './routes/soporte.js'
import { luzRouter } from './routes/luz.js'
import { metricasRouter } from './routes/metricas.js'
import { panelRouter } from './routes/panel.js'
import { creaPanel } from './services/panel.js'
import { metricasMemoria, metricasPg } from './services/metricas.js'
import { almacenMemoria, almacenPg } from './services/soporte.js'
import { pool } from './db/pool.js'
import { familiaRouter } from './routes/familia.js'
import { zumiRouter } from './routes/zumi.js'
import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { saludRouter } from './routes/salud.js'
import { fotosRouter, reportesRouter } from './routes/reportes.js'
import { adminRouter, alertasRouter } from './routes/alertas.js'
import { camarasRouter, evacuacionRouter, observacionRouter } from './routes/observacion.js'
import { pushRouter } from './routes/push.js'
import { heladasRouter } from './routes/heladas.js'
import { parteRouter } from './routes/parte.js'
import { sentidosRouter } from './routes/sentidos.js'
import { cuentaRouter } from './routes/cuenta.js'
import { correosRouter } from './routes/correos.js'
import { chatRouter } from './routes/chat.js'
import { riesgosRouter } from './routes/riesgos.js'
import { focosRouter } from './routes/focos.js'
import { cercanosRouter } from './routes/cercanos.js'
import { creaFocos } from './services/focos.js'
import { comunidadRouter } from './routes/comunidad.js'
import { vozRouter } from './routes/voz.js'
import { adminPlanesRouter, pagosRouter, planesRouter } from './routes/planes.js'
import { adminAliadosRouter, aliadosRouter } from './routes/aliados.js'
import { ErrorValidacion } from './services/reportes.js'
import { confianzaProxy, limitePorIp } from './services/limites.js'

// Además de la web, la app de tiendas: Android carga desde https://localhost e iPhone desde alertaclima://localhost.
export const ORIGENES_APP = ['https://zumichile.com', 'https://www.zumichile.com', 'https://localhost', 'alertaclima://localhost', 'capacitor://localhost']
export const origenesPermitidos = () => [...(process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()), ...ORIGENES_APP]

export function crearApp({ emitir, avisarComunas, enviarPush, emitirChat, verificarGoogle, soporte } = {}) {
  const emitirReporte = emitir
  const app = express()
  app.disable('x-powered-by')
  // Detrás del proxy del hosting, la IP real viene en X-Forwarded-For.
  // TRUST_PROXY: número de saltos de proxy (por defecto 3, lo que hay en Render) o "0" para no confiar.
  app.set('trust proxy', confianzaProxy())
  // Las fotos se muestran desde la app publicada en otro dominio: se permite cargarlas entre sitios.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(cors({ origin: origenesPermitidos() }))
  // los cortes de luz que trae el teléfono desde la SEC pesan más (todas las comunas con corte)
  app.use('/api/luz/interpretar', express.json({ limit: '300kb' }))
  app.use(express.json({ limit: '20kb' }))
  if (process.env.NODE_ENV !== 'test') {
    // Límites por IP: uno general holgado y otros más firmes donde hay costo o claves en juego
    app.use('/api', limitePorIp({ ventanaMs: 5 * 60e3, max: 1500 }))
    app.use(['/api/cuenta/google', '/api/cuenta/apple'], limitePorIp({ ventanaMs: 10 * 60e3, max: 30, mensaje: 'Muchos intentos de inicio de sesión. Espera unos minutos.' }))
    app.use('/api/correos', limitePorIp({ ventanaMs: 10 * 60e3, max: 60 }))
    app.use('/api/push', limitePorIp({ ventanaMs: 10 * 60e3, max: 60 }))
    app.use('/api/heladas', limitePorIp({ ventanaMs: 10 * 60e3, max: 40 }))
    app.use('/api/luz/interpretar', limitePorIp({ ventanaMs: 10 * 60e3, max: 60 }))
    // el parte consulta dos fuentes de pronóstico por comuna: cupo firme por IP (la respuesta se cachea 10 min)
    app.use('/api/parte', limitePorIp({ ventanaMs: 10 * 60e3, max: 60 }))
    app.use(['/api/familia', '/api/reportes'], limitePorIp({ ventanaMs: 10 * 60e3, max: 1200 })) // alcanza para una casa con varios teléfonos y una oficina siguiendo un recorrido
    // la IA de ZUMI cuesta: tope por IP además del cupo por persona (alcanza para una casa o un CGNAT)
    app.use('/api/zumi/preguntar', limitePorIp({ ventanaMs: 10 * 60e3, max: 150 }))
    app.use('/api/metricas/error', limitePorIp({ ventanaMs: 10 * 60e3, max: 20 }))
    app.use('/api/metricas/rastro', limitePorIp({ ventanaMs: 10 * 60e3, max: 120 }))
    app.use(['/api/lugar', '/api/calle', '/api/cercanos', '/api/evacuacion', '/api/observacion', '/api/camaras'], limitePorIp({ ventanaMs: 5 * 60e3, max: 300 }))
    app.use(['/api/admin', '/api/metricas/resumen', '/api/soporte/admin'], limitePorIp({ ventanaMs: 15 * 60e3, max: 300 }))
  }

  app.use('/api/salud', saludRouter)
  app.use('/api/calle', calleRouter())
  app.use('/api/soporte', soporteRouter({ almacen: soporte ?? (process.env.DATABASE_URL ? almacenPg(pool) : almacenMemoria()) }))
  app.use('/api/metricas', metricasRouter({ almacen: process.env.DATABASE_URL ? metricasPg(pool) : metricasMemoria() }))
  app.use('/api/reportes', reportesRouter({ emitir: emitirReporte }))
  app.use('/api/fotos', fotosRouter({ emitir: emitirReporte }))
  app.use('/api/alertas', alertasRouter())
  app.use('/api/observacion', observacionRouter())
  app.use('/api/camaras', camarasRouter())
  app.use('/api/evacuacion', evacuacionRouter())
  app.use('/api/cercanos', cercanosRouter())
  app.use('/api/push', pushRouter({ enviarPush }))
  app.use('/api/heladas', heladasRouter())
  app.use('/api/parte', parteRouter())
  app.use('/api/sismos', limitePorIp({ ventanaMs: 10 * 60e3, max: 120 }), sentidosRouter())
  app.use('/api/cuenta', cuentaRouter({ verificar: verificarGoogle }))
  app.use('/api/correos', correosRouter())
  app.use('/api/chat', chatRouter({ emitirChat }))
  app.use('/api/riesgos', riesgosRouter())
  app.use('/api/luz', luzRouter())
  app.use('/api/focos', focosRouter({ focos: creaFocos({ pool: process.env.DATABASE_URL ? pool : null }) }))
  app.use('/api/zumi', zumiRouter())
  app.use('/api/familia', familiaRouter())
  app.use('/api/comunidad', comunidadRouter())
  app.use('/api/voz', vozRouter())
  app.use('/api/lugar', lugarRouter())
  app.use('/api/planes', planesRouter())
  app.use('/api/pagos', pagosRouter())
  app.use('/api/admin/planes', adminPlanesRouter())
  if (process.env.DATABASE_URL) app.use('/api/admin/panel', panelRouter({ panel: creaPanel(pool) }))
  app.use('/api/admin/aliados', adminAliadosRouter())
  app.use('/api/aliados', aliadosRouter())
  app.use('/api/admin', adminRouter({ avisarComunas, emitir: emitirReporte, enviarPush, emitirChat }))

  app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }))
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ErrorValidacion) return res.status(err.estado).json({ error: err.message, ...(err.motivo ? { motivo: err.motivo } : {}) })
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos mal formados' })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo pesa demasiado' })
    console.error(err)
    res.status(500).json({ error: 'Error interno del servidor' })
  })
  return app
}
