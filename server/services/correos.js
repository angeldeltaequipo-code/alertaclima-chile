// Los consejos de ZUMI por correo: permiso, baja y envíos programados.
//
// 1. La bienvenida (o Ajustes) lleva un enlace firmado y cifrado con el correo de la persona.
// 2. Ella lo abre y confirma. Recién ahí se guarda el correo, cifrado, y empieza la serie.
// 3. Cinco correos en tres semanas y después uno al mes, según la época del año.
// 4. Darse de baja borra la fila completa.
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { correoBienvenida, correoConfirmar, correoConsejo, correosActivos, enviarCorreo, SITIO } from './correo.js'
import { MESES, SERIE } from './correos-contenido.js'
import { fechaChile, horaChile } from './heladas.js'
import { ErrorValidacion } from './reportes.js'

const DIA = 24 * 3600e3
const VIGENCIA = 30 * DIA
const MAX_FALLOS = 5
const API = () => process.env.API_PUBLICA ?? 'https://alertaclima-api.onrender.com'
// La cuenta gratuita de Resend manda 100 al día en total: aquí se deja espacio para bienvenidas y soporte.
const topeDiario = () => Number(process.env.CORREOS_CONSEJOS_DIA ?? 50)

function secreto() {
  const s = process.env.SESSION_SECRET ?? process.env.HASH_SECRET
  if (!s && process.env.NODE_ENV === 'production') throw new Error('Falta SESSION_SECRET')
  return s ?? 'solo-desarrollo-no-usar-en-produccion'
}
const llave = () => Buffer.from(hkdfSync('sha256', secreto(), '', 'zumi-correos', 32))

/** AES-256-GCM. `uso` ata el texto a su propósito: un enlace no sirve como dato guardado ni al revés. */
export function cifrar(texto, uso) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', llave(), iv).setAAD(Buffer.from(uso))
  const datos = Buffer.concat([c.update(String(texto), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), datos]).toString('base64url')
}
export function descifrar(sellado, uso) {
  try {
    const b = Buffer.from(String(sellado), 'base64url')
    if (b.length < 29) return null
    const d = createDecipheriv('aes-256-gcm', llave(), b.subarray(0, 12)).setAAD(Buffer.from(uso))
    d.setAuthTag(b.subarray(12, 28))
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

const CORREO = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/
export const correoValido = (c) => typeof c === 'string' && c.length <= 200 && CORREO.test(c)

// El secreto va después del «#»: así no queda en los registros de ningún servidor.
export const enlaceAlta = (usuarioId, correo, ahora = Date.now()) =>
  `${SITIO}/correos/#alta=${cifrar(JSON.stringify({ u: String(usuarioId), c: correo, e: ahora + VIGENCIA }), 'alta')}`

const firmaBaja = (id) => createHmac('sha256', secreto()).update(`correos-baja|${id}`).digest('base64url')
export const fichaBaja = (id) => `${id}.${firmaBaja(id)}`
export const enlaceBaja = (id) => `${SITIO}/correos/#baja=${fichaBaja(id)}`
const bajaDirecta = (id) => `${API()}/api/correos/baja?t=${fichaBaja(id)}`
export function leerBaja(ficha) {
  const [id, f] = String(ficha ?? '').split('.')
  if (!/^\d{1,19}$/.test(id) || !f) return null
  const a = Buffer.from(firmaBaja(id))
  const b = Buffer.from(f)
  return a.length === b.length && timingSafeEqual(a, b) ? id : null
}

const contar = (db, clave, ahora = new Date()) =>
  db.query('INSERT INTO correos_conteo (dia, clave, n) VALUES ($1, $2, 1) ON CONFLICT (dia, clave) DO UPDATE SET n = correos_conteo.n + 1', [fechaChile(ahora), clave])

/** Bienvenida al crear la cuenta. Nunca lanza: no puede frenar el ingreso. */
export async function darBienvenida(db, usuario, correo, { enviar = enviarCorreo } = {}) {
  try {
    if (!correosActivos() || !correoValido(correo)) return { enviado: false }
    const r = await enviar({ para: correo, unico: `zumi-bienvenida-${usuario.id}`, ...correoBienvenida(usuario.nombre, { alta: enlaceAlta(usuario.id, correo) }) })
    if (r.enviado) await contar(db, 'bienvenida')
    return r
  } catch (e) {
    console.error('Bienvenida:', e.message)
    return { enviado: false }
  }
}

/** Desde Ajustes: manda un correo para confirmar. Tres por persona al día. */
const pedidos = new Map()
export async function pedirConsejos(db, usuario, correo, { enviar = enviarCorreo, ahora = Date.now() } = {}) {
  const c = String(correo ?? '').trim()
  if (!correoValido(c)) throw new ErrorValidacion('Revisa tu correo: parece incompleto.')
  const p = pedidos.get(String(usuario.id))
  const cuenta = p && ahora - p.desde < DIA ? p : { desde: ahora, n: 0 }
  if (cuenta.n >= 3) throw new ErrorValidacion('Ya te mandamos varios correos hoy. Revisa también la carpeta de spam.', 429)
  if (pedidos.size > 5000) pedidos.clear()
  pedidos.set(String(usuario.id), { ...cuenta, n: cuenta.n + 1 })
  const r = await enviar({ para: c, ...correoConfirmar(usuario.nombre, { alta: enlaceAlta(usuario.id, c, ahora) }) })
  if (!r.enviado) throw new ErrorValidacion('No pude enviar el correo. Intenta más tarde.', 503)
  await contar(db, 'confirmar')
}

/** La persona confirmó desde su correo: se guarda cifrado y empieza la serie. Repetir el toque no la reinicia. */
export async function confirmarAlta(db, sellado, { ahora = Date.now() } = {}) {
  const t = descifrar(sellado, 'alta')
  const d = t && JSON.parse(t)
  if (!d) throw new ErrorValidacion('Este enlace no es válido.')
  if (d.e < ahora) throw new ErrorValidacion('Este enlace venció. Pide los consejos de nuevo en Ajustes, dentro de ZUMI.', 410)
  const { rowCount } = await db.query(
    `INSERT INTO correos_consejos (usuario_id, correo_cifrado, proximo_en)
     SELECT id, $2, $3 FROM usuarios WHERE id = $1 AND NOT bloqueado
     ON CONFLICT (usuario_id) DO UPDATE SET correo_cifrado = EXCLUDED.correo_cifrado, fallos = 0`,
    [d.u, cifrar(d.c, 'guardado'), new Date(ahora + SERIE[0].espera * DIA)],
  )
  if (!rowCount) throw new ErrorValidacion('No encontré tu cuenta de ZUMI.', 404)
}

export async function darDeBaja(db, usuarioId) {
  await db.query('DELETE FROM correos_consejos WHERE usuario_id = $1', [usuarioId])
}

/** «a•••@gmail.com», para mostrar en Ajustes a qué correo llegan. */
export async function estadoConsejos(db, usuarioId) {
  const { rows } = await db.query('SELECT correo_cifrado FROM correos_consejos WHERE usuario_id = $1', [usuarioId])
  const c = rows[0] && descifrar(rows[0].correo_cifrado, 'guardado')
  return { disponible: correosActivos(), activo: Boolean(rows[0]), correo: c ? c.replace(/^(.)[^@]*/, '$1•••') : null }
}

/** Qué correo toca en este paso y cuándo viene el siguiente (puro, para probarlo). */
export function planificar({ usuarioId, paso, ahora }) {
  const mes = Number(fechaChile(ahora).slice(5, 7)) - 1
  const contenido = SERIE[paso] ?? MESES[mes]
  if (paso < SERIE.length - 1) return { contenido, proximo: new Date(ahora.getTime() + SERIE[paso + 1].espera * DIA) }
  // Uno al mes, repartidos entre el 3 y el 14, y nunca antes de 12 días del anterior.
  const anio = Number(fechaChile(ahora).slice(0, 4))
  const fijo = Date.UTC(anio, mes + 1, 3 + Number(BigInt(usuarioId) % 12n), 14)
  return { contenido, proximo: new Date(Math.max(fijo, ahora.getTime() + 12 * DIA)) }
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))
let enCurso = false

/** Manda los consejos que tocan. Se llama cada 15 minutos; solo escribe entre las 10 y las 20 h de Chile. */
export async function enviarConsejos(db, { enviar = enviarCorreo, ahora = new Date(), pausa = 600 } = {}) {
  const r = { enviados: 0, fallidos: 0 }
  const h = horaChile(ahora)
  if (enCurso || !correosActivos() || h < 10 || h >= 20) return r
  enCurso = true
  try {
    const { rows: hoy } = await db.query("SELECT COALESCE(SUM(n), 0)::int AS n FROM correos_conteo WHERE dia = $1 AND clave NOT IN ('bienvenida', 'confirmar')", [fechaChile(ahora)])
    const cupo = topeDiario() - hoy[0].n
    if (cupo <= 0) return r
    // Se apartan dos horas: si el servidor se reinicia a medio camino, otro proceso no los repite enseguida.
    const { rows } = await db.query(
      `UPDATE correos_consejos k SET proximo_en = $1::timestamptz + interval '2 hours'
       FROM usuarios u
       WHERE u.id = k.usuario_id AND k.usuario_id IN (
         SELECT c.usuario_id FROM correos_consejos c JOIN usuarios x ON x.id = c.usuario_id
         WHERE c.proximo_en <= $1 AND NOT x.bloqueado ORDER BY c.proximo_en LIMIT $2 FOR UPDATE OF c SKIP LOCKED)
       RETURNING k.usuario_id, k.correo_cifrado, k.paso, k.fallos, u.nombre`,
      [ahora, Math.min(cupo, 25)],
    )
    for (const f of rows) {
      const para = descifrar(f.correo_cifrado, 'guardado')
      const { contenido, proximo } = planificar({ usuarioId: f.usuario_id, paso: f.paso, ahora })
      const e = para
        ? await enviar({ para, baja: bajaDirecta(f.usuario_id), unico: `zumi-${f.usuario_id}-${f.paso}-${contenido.clave}`, ...correoConsejo(f.nombre, contenido, { baja: enlaceBaja(f.usuario_id) }) })
        : { enviado: false }
      if (e.enviado) {
        r.enviados++
        await db.query('UPDATE correos_consejos SET paso = paso + 1, proximo_en = $2, ultimo_en = $3, fallos = 0 WHERE usuario_id = $1', [f.usuario_id, proximo, ahora])
        await contar(db, contenido.clave, ahora)
      } else {
        r.fallidos++
        if (e.estado === 429) break // sin cupo en Resend: se reintenta en dos horas, no es culpa del correo
        if (f.fallos + 1 >= MAX_FALLOS) await darDeBaja(db, f.usuario_id)
        else await db.query('UPDATE correos_consejos SET fallos = fallos + 1, proximo_en = $2 WHERE usuario_id = $1', [f.usuario_id, new Date(ahora.getTime() + (f.fallos + 1) * DIA)])
      }
      if (pausa) await esperar(pausa)
    }
    return r
  } finally {
    enCurso = false
  }
}
