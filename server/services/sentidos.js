// «¿Lo sentiste?»: el ritual chileno después de un temblor, dentro de ZUMI. Cuenta cuántas personas lo
// sintieron (y cuántas fuerte) en todo Chile y en tu comuna. Anónimo: solo la huella del teléfono.
import { ErrorValidacion } from './reportes.js'
import { huellaDe } from './metricas.js'

const ID = /^[A-Za-z0-9_.:-]{3,80}$/
export const INTENSIDADES = ['no', 'suave', 'fuerte']

export function validarVoto(b = {}, sismoId, instalacion) {
  if (!ID.test(sismoId ?? '')) throw new ErrorValidacion('Sismo inválido')
  if (!instalacion || String(instalacion).length < 8 || String(instalacion).length > 80) throw new ErrorValidacion('Falta el identificador de la app')
  const intensidad = typeof b.intensidad === 'string' ? INTENSIDADES.indexOf(b.intensidad) : Number(b.intensidad)
  if (!Number.isInteger(intensidad) || intensidad < 0 || intensidad > 2) throw new ErrorValidacion('Intensidad inválida')
  const comuna = /^\d{5}$/.test(b.comuna ?? '') ? b.comuna : null
  return { sismoId, huella: huellaDe(String(instalacion)), intensidad, comuna }
}

export async function votar(db, b, sismoId, instalacion) {
  const v = validarVoto(b, sismoId, instalacion)
  await db.query(
    `INSERT INTO sismos_sentidos (sismo_id, huella, comuna_cut, intensidad) VALUES ($1, $2, $3, $4)
     ON CONFLICT (sismo_id, huella) DO UPDATE SET intensidad = EXCLUDED.intensidad, comuna_cut = COALESCE(EXCLUDED.comuna_cut, sismos_sentidos.comuna_cut), creado_en = now()`,
    [v.sismoId, v.huella, v.comuna, v.intensidad],
  )
  return resumen(db, sismoId, v.comuna, v.huella)
}

/** { total, sintieron, fuerte, comuna: { cut, sintieron } | null, mio } */
export async function resumen(db, sismoId, comunaCut = null, huella = null) {
  if (!ID.test(sismoId ?? '')) throw new ErrorValidacion('Sismo inválido')
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE intensidad > 0)::int AS sintieron, COUNT(*) FILTER (WHERE intensidad = 2)::int AS fuerte,
            COUNT(*) FILTER (WHERE intensidad > 0 AND comuna_cut = $2)::int AS sintieron_comuna,
            MAX(intensidad) FILTER (WHERE huella = $3) AS mio
     FROM sismos_sentidos WHERE sismo_id = $1`,
    [sismoId, comunaCut, huella],
  )
  const r = rows[0]
  return { total: r.total, sintieron: r.sintieron, fuerte: r.fuerte, comuna: comunaCut ? { cut: comunaCut, sintieron: r.sintieron_comuna } : null, mio: r.mio == null ? null : INTENSIDADES[r.mio] }
}
