// Carga las 346 comunas (código, nombre, región) y sus límites en la base de datos.
// Usa los mismos archivos que el cliente, para que ambos lados coincidan.
// Nota: los límites están simplificados (~300 m); sirven para asignar la comuna
// de un reporte, pero no para trabajos cartográficos de precisión.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { conectarOAvisar, pool, sinConexion } from '../db/pool.js'

const CLIENTE = join(import.meta.dirname, '..', '..', 'client')
const regiones = JSON.parse(await readFile(join(CLIENTE, 'src', 'data', 'comunas.json'), 'utf8'))

const cliente = await conectarOAvisar('Carga de comunas')
if (!cliente) process.exit(0)
try {
  try {
    // Con --si-vacia solo carga si la tabla no tiene datos (útil en cada arranque del servidor).
    if (process.argv.includes('--si-vacia')) {
      const { rows } = await cliente.query('SELECT count(*)::int AS n FROM comunas')
      if (rows[0].n > 0) {
        console.log(`Comunas ya cargadas (${rows[0].n}).`)
        process.exitCode = 0
        throw Object.assign(new Error('ya-cargadas'), { omitir: true })
      }
    }
    await cliente.query('BEGIN')
    let n = 0
    for (const r of regiones) {
      const limites = JSON.parse(await readFile(join(CLIENTE, 'public', 'limites', `${r.cut}.json`), 'utf8'))
      const geomPorCut = new Map(limites.features.map((f) => [f.properties.cut, f.geometry]))
      for (const c of r.comunas) {
        const g = geomPorCut.get(c.cut)
        await cliente.query(
          `INSERT INTO comunas (cut, nombre, region_cut, region_nombre, geom)
         VALUES ($1, $2, $3, $4, CASE WHEN $5::text IS NULL THEN NULL
                 ELSE ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)) END)
         ON CONFLICT (cut) DO UPDATE SET nombre = EXCLUDED.nombre, region_cut = EXCLUDED.region_cut,
           region_nombre = EXCLUDED.region_nombre, geom = EXCLUDED.geom`,
          [c.cut, c.nombre, r.cut, r.nombreOficial, g ? JSON.stringify(g) : null],
        )
        n++
      }
    }
    await cliente.query('COMMIT')
    console.log(`${n} comunas cargadas.`)
  } catch (e) {
    if (!e.omitir) {
      await cliente.query('ROLLBACK')
      throw e
    }
  } finally {
    cliente.release()
    await pool.end()
  }
} catch (e) {
  // la base conecta pero no responde (Neon sin cuota): no se bloquea el arranque, el servidor parte sin ella
  if (!sinConexion(e)) throw e
  console.warn(`⚠️  Carga de comunas: la base no responde (${e.code ?? e.message}). El servidor arranca sin ella.`)
  process.exit(0)
}
