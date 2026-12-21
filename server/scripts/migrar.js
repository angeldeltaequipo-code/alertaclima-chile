// Aplica en orden las migraciones de db/migrations que aún no se han aplicado.
// Cada archivo corre dentro de una transacción.
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { conectarOAvisar, pool, sinConexion } from '../db/pool.js'

const DIR = join(import.meta.dirname, '..', 'db', 'migrations')

const cliente = await conectarOAvisar('Migraciones')
if (!cliente) process.exit(0)
try {
  try {
    await cliente.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nombre TEXT PRIMARY KEY, aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now())`)
    const { rows } = await cliente.query('SELECT nombre FROM schema_migrations')
    const aplicadas = new Set(rows.map((r) => r.nombre))
    const archivos = (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()

    let n = 0
    for (const archivo of archivos) {
      if (aplicadas.has(archivo)) continue
      const sql = await readFile(join(DIR, archivo), 'utf8')
      await cliente.query('BEGIN')
      try {
        await cliente.query(sql)
        await cliente.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [archivo])
        await cliente.query('COMMIT')
        console.log(`Aplicada ${archivo}`)
        n++
      } catch (e) {
        await cliente.query('ROLLBACK')
        throw new Error(`Falló ${archivo}: ${e.message}`)
      }
    }
    console.log(n ? `${n} migración(es) aplicada(s).` : 'La base de datos ya está al día.')
  } finally {
    cliente.release()
    await pool.end()
  }
} catch (e) {
  // la base conecta pero no responde (Neon sin cuota): no se bloquea el arranque, el servidor parte sin ella
  if (!sinConexion(e)) throw e
  console.warn(`⚠️  Migraciones: la base no responde (${e.code ?? e.message}). El servidor arranca sin ella.`)
  process.exit(0)
}
