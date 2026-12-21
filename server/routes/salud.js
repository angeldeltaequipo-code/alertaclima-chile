import { createHash, timingSafeEqual } from 'node:crypto'
import { Router } from 'express'
import { dbDisponible, urlBase } from '../db/pool.js'

// Estado del servicio. Lo usa Docker para saber si el contenedor está sano
// y, más adelante, la página pública de estado.
export const saludRouter = Router()

// El estado de la base se revisa como mucho cada 30 minutos. Render llama a esta ruta muy seguido (chequeo de
// salud) y el «Despertar servidor» cada 10 minutos: con una consulta en cada llamada, la base de Neon nunca se
// dormía y gastó las 100 horas gratis del mes en 18 días (y quedó apagada). Con la clave de administración se
// revisa en el momento.
const CADA_MS = 30 * 60e3
let ultima = null
export async function estadoBase({ fresco = false, ahora = Date.now(), revisar = dbDisponible } = {}) {
  if (!fresco && ultima && ahora - ultima.en < CADA_MS) return ultima.db
  ultima = { en: ahora, db: await revisar() }
  return ultima.db
}
export const _olvidarEstado = () => (ultima = null)

saludRouter.get('/', async (req, res) => {
  const admin = esAdmin(req)
  const db = await estadoBase({ fresco: admin })
  // 200 aunque la base no responda: el servidor está vivo y atiende clima, alertas y ZUMI.
  // (Render usa esta ruta para decidir si el despliegue funciona.)
  res.status(200).json({
    servicio: 'alertaclima',
    estado: db.ok ? 'ok' : 'degradado',
    // Los detalles de diagnóstico (servidor de la base, saltos de proxy, PostGIS) solo con la clave de administración:
    // a cualquiera le basta saber que estamos vivos.
    ...(admin ? { baseDeDatos: db, hostBase: hostBase(), red: diagnosticoRed(req) } : {}),
    hora: new Date().toISOString(),
  })
})

function diagnosticoRed(req) {
  return {
    huella: createHash('sha256').update(`${process.env.HASH_SECRET ?? ''}|${req.ip}`).digest('hex').slice(0, 6),
    saltos: String(req.get('x-forwarded-for') ?? '').split(',').filter((x) => x.trim()).length,
    cf: Boolean(req.get('cf-connecting-ip')),
    trueClient: Boolean(req.get('true-client-ip')),
    trust: req.app.get('trust proxy'),
  }
}

function esAdmin(req) {
  const t = process.env.ADMIN_TOKEN
  const enviado = (req.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!t || t.length < 32 || !enviado) return false
  const a = createHash('sha256').update(enviado).digest()
  const b = createHash('sha256').update(t).digest()
  return timingSafeEqual(a, b)
}
function hostBase() {
  try {
    return new URL(urlBase() ?? '').hostname.replace(/^[^.]+/, (x) => x.slice(0, 6) + '…') || null
  } catch {
    const v = String(process.env.DATABASE_URL ?? '').trim()
    if (!v) return 'sin configurar'
    const pista = ['psql', 'postgres', 'http', 'DATABASE_URL', 'export', 'neon', '"', "'", '<', '{'].find((x) => v.startsWith(x))
    return `formato no reconocido (largo ${v.length}${pista ? `, empieza con «${pista}»` : ''}${/\*{4,}/.test(v) ? ', trae ****: se copió con la contraseña oculta' : ''})`
  }
}
