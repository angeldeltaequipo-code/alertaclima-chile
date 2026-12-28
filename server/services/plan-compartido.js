// El plan Familia es para 5 personas: quien paga invita a otras 4 con un código.
// - El código se crea la primera vez que quien paga lo pide, y se puede renovar (el anterior deja de servir).
// - Quien lo usa tiene el plan mientras la suscripción de quien paga siga vigente.
// - Quien paga puede sacar a alguien, y cualquiera puede salirse.
import { randomInt } from 'node:crypto'
import { ErrorValidacion } from './reportes.js'

export const PERSONAS_PLAN = 5
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // sin I, L, O, 0 ni 1: se confunden al dictarlo
const nuevoCodigo = () => Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join('')
export const limpiarCodigo = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)

// una suscripción Familia propia y vigente (no vale una prueba gratis ni un plan compartido por otra persona)
const PAGA = `SELECT id FROM suscripciones WHERE usuario_id = $1 AND plan = 'familia'
  AND estado IN ('prueba', 'activa', 'cancelada', 'problema_pago') AND (vence_en IS NULL OR vence_en > now()) LIMIT 1`

async function exigirDueno(db, usuarioId) {
  const { rows } = await db.query(PAGA, [usuarioId])
  if (!rows[0]) throw new ErrorValidacion('Para invitar necesitas tener el plan Familia activo.', 403)
}

/** Lo que ve quien paga: su código y quiénes usan el plan. */
export async function miPlanCompartido(db, usuarioId, { renovar = false } = {}) {
  await exigirDueno(db, usuarioId)
  if (renovar) await db.query('DELETE FROM plan_codigos WHERE dueno_id = $1', [usuarioId])
  let codigo = (await db.query('SELECT codigo FROM plan_codigos WHERE dueno_id = $1', [usuarioId])).rows[0]?.codigo
  for (let i = 0; !codigo && i < 5; i++) {
    const { rows } = await db.query('INSERT INTO plan_codigos (dueno_id, codigo) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING codigo', [usuarioId, nuevoCodigo()])
    codigo = rows[0]?.codigo ?? (await db.query('SELECT codigo FROM plan_codigos WHERE dueno_id = $1', [usuarioId])).rows[0]?.codigo
  }
  const { rows } = await db.query('SELECT u.id, u.nombre FROM plan_invitados i JOIN usuarios u ON u.id = i.usuario_id WHERE i.dueno_id = $1 ORDER BY i.desde', [usuarioId])
  return { codigo, personas: rows.map((r) => ({ id: String(r.id), nombre: r.nombre })), cupos: Math.max(0, PERSONAS_PLAN - 1 - rows.length) }
}

/** Alguien escribe el código (o abrió el enlace): queda en el plan de quien lo invitó. */
export async function unirseAlPlan(db, usuarioId, codigoBruto) {
  const codigo = limpiarCodigo(codigoBruto)
  const { rows } = codigo.length === 8 ? await db.query('SELECT dueno_id FROM plan_codigos WHERE codigo = $1', [codigo]) : { rows: [] }
  const dueno = rows[0]?.dueno_id
  if (!dueno) throw new ErrorValidacion('Ese código no existe. Revísalo y vuelve a escribirlo.', 404)
  if (String(dueno) === String(usuarioId)) throw new ErrorValidacion('Ese es tu propio código: compártelo con tu familia.')
  if (!(await db.query(PAGA, [dueno])).rows[0]) throw new ErrorValidacion('El plan Familia de quien te invitó ya no está activo.', 409)
  // Con candado sobre el plan de quien paga: aunque entren varias personas a la vez, no se pasan del cupo.
  const c = await db.connect()
  let entro = false
  try {
    await c.query('BEGIN')
    await c.query('SELECT 1 FROM plan_codigos WHERE dueno_id = $1 FOR UPDATE', [dueno])
    const { rows: n } = await c.query('SELECT count(*)::int AS n FROM plan_invitados WHERE dueno_id = $1 AND usuario_id <> $2', [dueno, usuarioId])
    if (n[0].n < PERSONAS_PLAN - 1) {
      await c.query('INSERT INTO plan_invitados (usuario_id, dueno_id) VALUES ($1, $2) ON CONFLICT (usuario_id) DO UPDATE SET dueno_id = EXCLUDED.dueno_id, desde = now()', [usuarioId, dueno])
      entro = true
    }
    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    c.release()
  }
  if (!entro) throw new ErrorValidacion(`Ese plan ya tiene sus ${PERSONAS_PLAN} personas.`, 409)
}

export const sacarDelPlan = (db, duenoId, usuarioId) => db.query('DELETE FROM plan_invitados WHERE dueno_id = $1 AND usuario_id = $2', [duenoId, usuarioId])
export const salirDelPlan = (db, usuarioId) => db.query('DELETE FROM plan_invitados WHERE usuario_id = $1', [usuarioId])

/** El plan que otra persona le comparte, si sigue vigente. */
export async function planCompartido(db, usuarioId) {
  const { rows } = await db
    .query(
      `SELECT s.estado, s.periodo, s.vence_en, u.nombre FROM plan_invitados i
       JOIN suscripciones s ON s.usuario_id = i.dueno_id JOIN usuarios u ON u.id = i.dueno_id
       WHERE i.usuario_id = $1 AND s.plan = 'familia' AND s.estado IN ('prueba', 'activa', 'cancelada', 'problema_pago')
         AND (s.vence_en IS NULL OR s.vence_en > now()) ORDER BY s.vence_en DESC NULLS FIRST LIMIT 1`,
      [usuarioId],
    )
    .catch(() => ({ rows: [] }))
  const s = rows[0]
  return s ? { plan: 'familia', estado: 'compartido', origen: 'compartido', periodo: s.periodo, venceEn: s.vence_en, de: String(s.nombre ?? '').split(' ')[0] } : null
}
