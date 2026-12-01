// Programa de aliados de ZUMI (almacenes y vendedores con su propio QR).
//
// - Cada aliado tiene un código corto (ROSA-LIN-27) que va en su QR: zumichile.com/z/?a=ROSA-LIN-27.
// - La persona que llega por ese QR queda asignada a ese aliado al crear su cuenta, para siempre
//   (el primero que la trajo; un QR posterior no la cambia).
// - Comisión: un porcentaje (20 % por defecto) de lo que esa persona pague en planes, mientras pague.
//   El cálculo usa las suscripciones pagadas vigentes (mensual = monto; anual = monto / 12 al mes).
// - Los escaneos se cuentan por día, sin guardar quién escaneó.
import { ErrorValidacion } from './reportes.js'

export const TIPOS = ['almacen', 'vendedor', 'oficina', 'otro']

/** Código como lo escribe una persona → como se guarda (mayúsculas, letras, números y guion). */
const limpio = (c) =>
  String(c ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
export const normalizarCodigo = (c) => limpio(c).slice(0, 16)

/** Arma un código legible desde el nombre y la comuna: «Almacén Doña Rosa», Linares → ROSA-LIN-27. */
export function codigoDesde(nombre, comuna, azar = Math.random) {
  const palabras = limpio(String(nombre ?? '').replace(/\s+/g, '-'))
    .split('-')
    .filter((p) => p.length >= 3 && !['ALMACEN', 'MINIMARKET', 'NEGOCIO', 'BAZAR', 'DONA', 'DON', 'LOCAL', 'TIENDA', 'LOS', 'LAS', 'DEL'].includes(p))
  const base = (palabras.at(-1) ?? 'ZUMI').slice(0, 6)
  const lugar = limpio(comuna).slice(0, 3)
  const num = String(10 + Math.floor(azar() * 90))
  return [base, lugar, num].filter(Boolean).join('-').slice(0, 16)
}

export async function crearAliado(db, { nombre, tipo = 'almacen', comuna = null, contacto = null, comision = 0.2, codigo = null }) {
  const n = String(nombre ?? '').trim()
  if (n.length < 2 || n.length > 80) throw new ErrorValidacion('Escribe el nombre del almacén o vendedor')
  if (!TIPOS.includes(tipo)) throw new ErrorValidacion('Tipo de aliado no válido')
  const c = Number(comision)
  if (!Number.isFinite(c) || c < 0 || c > 0.5) throw new ErrorValidacion('La comisión va de 0 a 50 %')
  for (let intento = 0; intento < 5; intento++) {
    const cod = codigo && intento === 0 ? normalizarCodigo(codigo) : codigoDesde(n, comuna)
    if (!/^[A-Z0-9-]{3,16}$/.test(cod)) throw new ErrorValidacion('El código usa de 3 a 16 letras, números o guiones')
    const { rows } = await db.query(
      `INSERT INTO aliados (codigo, nombre, tipo, comuna, contacto, comision) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (codigo) DO NOTHING RETURNING *`,
      [cod, n, tipo, comuna ? String(comuna).slice(0, 60) : null, contacto ? String(contacto).slice(0, 120) : null, c],
    )
    if (rows[0]) return publico(rows[0])
    if (codigo && intento === 0) throw new ErrorValidacion('Ese código ya existe')
  }
  throw new ErrorValidacion('No pude crear un código único; intenta de nuevo')
}

const publico = (a) => ({
  id: String(a.id),
  codigo: a.codigo,
  nombre: a.nombre,
  tipo: a.tipo,
  comuna: a.comuna,
  contacto: a.contacto,
  comision: Number(a.comision),
  activo: a.activo,
  creadoEn: a.creado_en,
})

/** Asigna a la persona el aliado que la trajo (solo si aún no tiene uno). Devuelve el aliado o null. */
export async function asignarAliado(db, usuarioId, codigo) {
  const cod = normalizarCodigo(codigo)
  if (!usuarioId || !cod) return null
  const { rows } = await db.query(
    `UPDATE usuarios u SET aliado_id = a.id, aliado_desde = now()
     FROM aliados a
     WHERE u.id = $1 AND u.aliado_id IS NULL AND a.codigo = $2 AND a.activo
     RETURNING a.codigo, a.nombre`,
    [usuarioId, cod],
  )
  return rows[0] ? { codigo: rows[0].codigo, nombre: rows[0].nombre } : null
}

/** Suma un escaneo del QR al día (sin guardar quién). Devuelve el nombre del aliado si existe. */
export async function registrarVisita(db, codigo) {
  const cod = normalizarCodigo(codigo)
  if (!cod) return null
  const { rows } = await db.query(
    `INSERT INTO aliado_visitas (aliado_id, dia, n)
     SELECT id, current_date, 1 FROM aliados WHERE codigo = $1 AND activo
     ON CONFLICT (aliado_id, dia) DO UPDATE SET n = aliado_visitas.n + 1
     RETURNING aliado_id`,
    [cod],
  )
  if (!rows[0]) return null
  const { rows: a } = await db.query('SELECT nombre FROM aliados WHERE id = $1', [rows[0].aliado_id])
  return a[0]?.nombre ?? null
}

/**
 * Aliados con sus números: escaneos (30 días), cuentas que trajeron, cuántas pagan y la comisión del mes
 * (suscripciones pagadas vigentes × comisión; las anuales cuentan su monto / 12).
 */
export async function listarAliados(db) {
  const { rows } = await db.query(
    `SELECT a.*,
       COALESCE((SELECT sum(n) FROM aliado_visitas v WHERE v.aliado_id = a.id AND v.dia > current_date - 30), 0)::int AS escaneos30,
       (SELECT count(*) FROM usuarios u WHERE u.aliado_id = a.id)::int AS cuentas,
       COALESCE(p.pagando, 0)::int AS pagando,
       COALESCE(p.mensual, 0)::numeric AS mensual
     FROM aliados a
     LEFT JOIN (
       SELECT u.aliado_id, count(DISTINCT u.id) AS pagando,
              sum(COALESCE(s.monto_clp, 0) / CASE WHEN s.periodo = 'anual' THEN 12 ELSE 1 END) AS mensual
       FROM suscripciones s JOIN usuarios u ON u.id = s.usuario_id
       WHERE u.aliado_id IS NOT NULL AND s.origen <> 'cortesia' AND s.estado IN ('activa', 'problema_pago')
         AND (s.vence_en IS NULL OR s.vence_en > now())
       GROUP BY u.aliado_id
     ) p ON p.aliado_id = a.id
     ORDER BY a.activo DESC, a.creado_en DESC`,
  )
  return rows.map((r) => ({
    ...publico(r),
    escaneos30: r.escaneos30,
    cuentas: r.cuentas,
    pagando: r.pagando,
    ventasMesClp: Math.round(Number(r.mensual)),
    comisionMesClp: Math.round(Number(r.mensual) * Number(r.comision)),
  }))
}

export async function cambiarAliado(db, id, { activo, contacto, comision }) {
  const sets = []
  const p = [id]
  if (typeof activo === 'boolean') sets.push(`activo = $${p.push(activo)}`)
  if (contacto !== undefined) sets.push(`contacto = $${p.push(contacto ? String(contacto).slice(0, 120) : null)}`)
  if (comision !== undefined) {
    const c = Number(comision)
    if (!Number.isFinite(c) || c < 0 || c > 0.5) throw new ErrorValidacion('La comisión va de 0 a 50 %')
    sets.push(`comision = $${p.push(c)}`)
  }
  if (!sets.length) throw new ErrorValidacion('Nada que cambiar')
  const { rows } = await db.query(`UPDATE aliados SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, p)
  if (!rows[0]) throw new ErrorValidacion('Ese aliado no existe', 404)
  return publico(rows[0])
}
