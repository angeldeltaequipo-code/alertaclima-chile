// Chat por comuna: conversación en tiempo real entre vecinos.
//
// Reglas pensadas para una emergencia:
// - Solo personas con cuenta (Google). Se muestra nombre e inicial.
// - Sin enlaces: evita estafas y cadenas falsas.
// - Fotos: solo JPEG o WebP de hasta 600 KB, sin metadatos (EXIF puede traer la ubicación de la casa),
//   máximo 6 por hora por persona, se ocultan con 2 denuncias (no 3) y se borran solas a los 7 días.
// - Groserías tapadas y datos personales (teléfono, RUT, correo) ocultos: ver filtroChat.js.
// - Máximo 1 mensaje cada 4 segundos y 15 cada 5 minutos por persona; sin repetir el mismo texto.
// - Modo lento automático: si una comuna se llena de mensajes (emergencia), el intervalo sube a 10 s.
// - 3 denuncias de personas distintas ocultan el mensaje; el panel de administración puede
//   ocultar mensajes y bloquear cuentas.
import { ErrorValidacion } from './reportes.js'
import { filtrarMensaje } from './filtroChat.js'
import { limpiarJpeg, limpiarWebp, tipoImagen } from './fotos.js'

export const REGLAS_FOTOS_CHAT = { maxBytes: 600 * 1024, porHora: 6, denunciasParaOcultar: 2, dias: 7 }

export const REGLAS_CHAT = { largo: 500, cada: 4000, cadaLento: 10000, lentoDesde: 25, ventana: 5 * 60 * 1000, porVentana: 15, denunciasParaOcultar: 3, pagina: 50 }

const envios = new Map() // usuario -> [horas]
const ultimos = new Map() // usuario -> { texto, hora }
const porComuna = new Map() // cut -> [horas] del último minuto
const ENLACE = /(https?:\/\/|www\.|\b[\w-]+\.(com|cl|net|org|io|ly|me|app|xyz|info)\b)/i

/** Limpia y valida el texto de un mensaje. */
export function limpiarTexto(texto) {
  if (typeof texto !== 'string') throw new ErrorValidacion('Escribe un mensaje')
  const limpio = texto
    .normalize('NFKC') // letras «de fantasía» (𝐡𝐨𝐥𝐚, ｈｏｌａ) pasan a normales: así no se saltan los filtros
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!limpio) throw new ErrorValidacion('Escribe un mensaje')
  if (limpio.length > REGLAS_CHAT.largo) throw new ErrorValidacion(`Máximo ${REGLAS_CHAT.largo} caracteres`)
  if (ENLACE.test(limpio)) throw new ErrorValidacion('Por seguridad, en el chat no se permiten enlaces.')
  return limpio
}

/** Segundos entre mensajes en la comuna ahora: 4 normalmente, 10 si hay mucho movimiento. */
export function modoLento(cut, ahora = Date.now()) {
  const l = (porComuna.get(cut) ?? []).filter((t) => ahora - t < 60000)
  porComuna.set(cut, l)
  return l.length >= REGLAS_CHAT.lentoDesde ? REGLAS_CHAT.cadaLento / 1000 : 0
}

function revisarRitmo(usuarioId, cut, texto, ahora = Date.now()) {
  const lista = (envios.get(usuarioId) ?? []).filter((t) => ahora - t < REGLAS_CHAT.ventana)
  const lento = modoLento(cut, ahora)
  const cada = lento ? REGLAS_CHAT.cadaLento : REGLAS_CHAT.cada
  if (lista.length && ahora - lista[lista.length - 1] < cada)
    throw new ErrorValidacion(lento ? `Modo lento: hay mucha gente escribiendo. Puedes enviar un mensaje cada ${lento} segundos.` : 'Espera unos segundos antes de enviar otro mensaje.', 429)
  const u = ultimos.get(usuarioId)
  if (u && u.texto === texto.toLowerCase() && ahora - u.hora < 10 * 60000) throw new ErrorValidacion('Ya enviaste ese mismo mensaje.', 429)
  if (lista.length >= REGLAS_CHAT.porVentana) throw new ErrorValidacion('Enviaste muchos mensajes seguidos. Espera unos minutos.', 429)
  lista.push(ahora)
  envios.set(usuarioId, lista)
  ultimos.set(usuarioId, { texto: texto.toLowerCase(), hora: ahora })
  porComuna.get(cut).push(ahora)
  for (const m of [envios, ultimos, porComuna]) if (m.size > 20000) m.delete(m.keys().next().value)
}

const SELECT = `SELECT m.id, m.comuna_cut, m.texto, m.creado_en, m.oculto, u.id AS usuario_id, u.nombre, u.foto_url,
  (m.foto IS NOT NULL AND m.creado_en > now() - INTERVAL '7 days') AS con_foto, m.foto_tipo IS NOT NULL AS tuvo_foto
  FROM chat_mensajes m JOIN usuarios u ON u.id = m.usuario_id`

export const aPublico = (m) => ({
  id: String(m.id),
  comuna: m.comuna_cut.trim(),
  texto: m.texto,
  hora: m.creado_en,
  autor: { id: String(m.usuario_id), nombre: m.nombre, foto: m.foto_url },
  // foto: true si se puede ver; «vencida» si ya pasaron los 7 días
  ...(m.con_foto ? { foto: true } : m.tuvo_foto ? { foto: 'vencida' } : {}),
})

/** Valida una foto del chat: tipo real por sus bytes, tamaño y sin metadatos. Devuelve { foto, tipo }. */
export function prepararFotoChat(buf) {
  if (!Buffer.isBuffer(buf) || !buf.length) throw new ErrorValidacion('Falta la foto')
  if (buf.length > REGLAS_FOTOS_CHAT.maxBytes) throw new ErrorValidacion('La foto es muy pesada (máximo 600 KB)', 413)
  const tipo = tipoImagen(buf)
  if (!tipo) throw new ErrorValidacion('Solo se aceptan fotos JPEG o WebP')
  return { foto: tipo === 'image/jpeg' ? limpiarJpeg(buf) : limpiarWebp(buf), tipo }
}

const fotosEnviadas = new Map() // usuario -> [horas]
function revisarRitmoFotos(usuarioId, ahora = Date.now()) {
  const l = (fotosEnviadas.get(usuarioId) ?? []).filter((t) => ahora - t < 3600e3)
  if (l.length >= REGLAS_FOTOS_CHAT.porHora) throw new ErrorValidacion('Enviaste muchas fotos. Espera un rato para mandar otra.', 429)
  l.push(ahora)
  fotosEnviadas.set(usuarioId, l)
  if (fotosEnviadas.size > 20000) fotosEnviadas.delete(fotosEnviadas.keys().next().value)
}

const cutValido = (cut) => {
  if (typeof cut !== 'string' || !/^\d{5}$/.test(cut)) throw new ErrorValidacion('Comuna inválida')
  return cut
}

/** Últimos mensajes visibles de una comuna (los más nuevos al final). `antes`: id para cargar más antiguos. */
export async function listarMensajes(db, cut, antes) {
  cutValido(cut)
  const params = [cut, REGLAS_CHAT.pagina]
  let filtro = ''
  if (antes != null && antes !== '') {
    if (!/^\d+$/.test(String(antes))) throw new ErrorValidacion('Parámetro inválido')
    params.push(antes)
    filtro = 'AND m.id < $3'
  }
  const { rows } = await db.query(
    `${SELECT} WHERE m.comuna_cut = $1 AND NOT m.oculto AND NOT u.bloqueado ${filtro} ORDER BY m.id DESC LIMIT $2`,
    params,
  )
  return rows.reverse().map(aPublico)
}

export async function publicarMensaje(db, cut, usuario, texto, foto = null) {
  cutValido(cut)
  // con foto el texto es opcional (un pie de foto)
  const conTexto = !foto || (typeof texto === 'string' && texto.trim())
  const filtro = conTexto ? filtrarMensaje(limpiarTexto(texto)) : { texto: '', datosOcultos: false, censurado: false }
  const limpio = filtro.texto
  const f = foto ? prepararFotoChat(foto) : null
  revisarRitmo(String(usuario.id), cut, limpio || `foto:${Date.now()}`)
  if (f) revisarRitmoFotos(String(usuario.id))
  const { rows: c } = await db.query('SELECT 1 FROM comunas WHERE cut = $1', [cut])
  if (!c.length) throw new ErrorValidacion('Comuna inválida')
  const { rows } = await db.query(
    `WITH n AS (INSERT INTO chat_mensajes (comuna_cut, usuario_id, texto, foto, foto_tipo) VALUES ($1, $2, $3, $4, $5) RETURNING *)
     SELECT n.id, n.comuna_cut, n.texto, n.creado_en, n.oculto, u.id AS usuario_id, u.nombre, u.foto_url,
       n.foto IS NOT NULL AS con_foto, n.foto_tipo IS NOT NULL AS tuvo_foto FROM n JOIN usuarios u ON u.id = n.usuario_id`,
    [cut, usuario.id, limpio, f?.foto ?? null, f?.tipo ?? null],
  )
  // de vez en cuando se borran las fotos vencidas (el mensaje queda)
  if (f && Math.random() < 0.1) db.query(`UPDATE chat_mensajes SET foto = NULL WHERE foto IS NOT NULL AND creado_en < now() - INTERVAL '7 days'`).catch(() => {})
  return { mensaje: aPublico(rows[0]), datosOcultos: filtro.datosOcultos, censurado: filtro.censurado, lento: modoLento(cut) }
}

/** Denuncia un mensaje. Devuelve { mensaje, oculto } si con esta denuncia quedó oculto. */
export async function denunciarMensaje(pool, id, usuario) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Mensaje inválido')
  const cliente = await pool.connect()
  try {
    await cliente.query('BEGIN')
    const { rows } = await cliente.query('SELECT id, comuna_cut, usuario_id, oculto, foto_tipo IS NOT NULL AS con_foto FROM chat_mensajes WHERE id = $1 FOR UPDATE', [id])
    const m = rows[0]
    if (!m) throw new ErrorValidacion('El mensaje ya no existe', 404)
    if (String(m.usuario_id) === String(usuario.id)) throw new ErrorValidacion('No puedes denunciar tu propio mensaje')
    const { rowCount } = await cliente.query('INSERT INTO chat_denuncias (mensaje_id, usuario_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, usuario.id])
    let oculto = m.oculto
    if (rowCount) {
      const { rows: r2 } = await cliente.query(
        `UPDATE chat_mensajes SET denuncias = denuncias + 1,
           oculto = oculto OR denuncias + 1 >= $2,
           oculto_por = CASE WHEN NOT oculto AND denuncias + 1 >= $2 THEN 'denuncias' ELSE oculto_por END
         WHERE id = $1 RETURNING oculto`,
        [id, m.con_foto ? REGLAS_FOTOS_CHAT.denunciasParaOcultar : REGLAS_CHAT.denunciasParaOcultar],
      )
      oculto = r2[0].oculto
    }
    await cliente.query('COMMIT')
    return { id: String(m.id), comuna: m.comuna_cut.trim(), oculto, recienOculto: oculto && !m.oculto }
  } catch (e) {
    await cliente.query('ROLLBACK')
    throw e
  } finally {
    cliente.release()
  }
}

/** El autor borra su propio mensaje. */
export async function borrarPropio(db, id, usuario) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Mensaje inválido')
  const { rows } = await db.query(
    `UPDATE chat_mensajes SET oculto = true, oculto_por = 'autor' WHERE id = $1 AND usuario_id = $2 RETURNING id, comuna_cut`,
    [id, usuario.id],
  )
  if (!rows[0]) throw new ErrorValidacion('No puedes borrar ese mensaje', 403)
  return { id: String(rows[0].id), comuna: rows[0].comuna_cut.trim() }
}

// ---- Moderación (panel de administración) ----

export async function mensajesDenunciados(db) {
  const { rows } = await db.query(
    `${SELECT} WHERE m.denuncias > 0 AND m.creado_en > now() - INTERVAL '7 days' ORDER BY m.denuncias DESC, m.id DESC LIMIT 100`,
  )
  return rows.map((m) => ({ ...aPublico(m), oculto: m.oculto }))
}

export async function moderarMensaje(db, id, ocultar) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Mensaje inválido')
  const { rows } = await db.query(
    `UPDATE chat_mensajes SET oculto = $2, oculto_por = CASE WHEN $2 THEN 'moderacion' ELSE NULL END WHERE id = $1 RETURNING id, comuna_cut`,
    [id, Boolean(ocultar)],
  )
  if (!rows[0]) throw new ErrorValidacion('El mensaje no existe', 404)
  return { id: String(rows[0].id), comuna: rows[0].comuna_cut.trim() }
}

export async function bloquearUsuario(db, id, bloquear, motivo) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Usuario inválido')
  const { rowCount } = await db.query('UPDATE usuarios SET bloqueado = $2, motivo_bloqueo = $3 WHERE id = $1', [
    id,
    Boolean(bloquear),
    bloquear ? String(motivo ?? '').slice(0, 200) || null : null,
  ])
  if (!rowCount) throw new ErrorValidacion('El usuario no existe', 404)
}

/** La foto de un mensaje visible (y de menos de 7 días). null si no se puede ver. */
export async function leerFotoChat(db, id) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Mensaje inválido')
  const { rows } = await db.query(
    `SELECT m.foto, m.foto_tipo FROM chat_mensajes m JOIN usuarios u ON u.id = m.usuario_id
     WHERE m.id = $1 AND NOT m.oculto AND NOT u.bloqueado AND m.foto IS NOT NULL AND m.creado_en > now() - INTERVAL '7 days'`,
    [id],
  )
  return rows[0] ? { foto: rows[0].foto, tipo: rows[0].foto_tipo } : null
}

/** Administración: la foto de un mensaje aunque esté oculto (para revisar denuncias). */
export async function leerFotoChatAdmin(db, id) {
  if (!/^\d+$/.test(String(id))) throw new ErrorValidacion('Mensaje inválido')
  const { rows } = await db.query('SELECT foto, foto_tipo FROM chat_mensajes WHERE id = $1 AND foto IS NOT NULL', [id])
  return rows[0] ? { foto: rows[0].foto, tipo: rows[0].foto_tipo } : null
}
