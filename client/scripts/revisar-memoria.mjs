// Revisa la memoria de ZUMI: cada forma de preguntar debe encontrar SU respuesta y no otra.
// Uso: node scripts/revisar-memoria.mjs [--todo]   (sin --todo muestra solo los primeros 60 choques)
import { build } from 'esbuild'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const salida = join(mkdtempSync(join(tmpdir(), 'zumi-rev-')), 'saber.mjs')
await build({ entryPoints: [join(aqui, 'revisar-entrada.js')], bundle: true, format: 'esm', platform: 'node', outfile: salida, logLevel: 'error', loader: { '.json': 'json' } })
const { base, TODAS, buscar } = await import(pathToFileURL(salida))

const choques = []
const repetidas = new Map()
for (const f of base.frases) {
  const k = f.w.slice().sort().join(' ')
  if (repetidas.has(k) && TODAS[repetidas.get(k)][1] !== TODAS[f.id][1]) choques.push({ tipo: 'IGUAL', frase: f.texto, otra: base.frases.find((x) => x.id === repetidas.get(k))?.texto })
  else repetidas.set(k, f.id)
  if (f.estricta) continue
  const [a, b] = buscar(base, f.texto, 2)
  if (!a) continue
  const mismo = (x) => x && (x.id === f.id || TODAS[x.id][1] === TODAS[f.id][1])
  if (!mismo(a)) choques.push({ tipo: 'GANA OTRA', frase: f.texto, otra: a.frase, p: a.puntaje.toFixed(2) })
  else if (b && !mismo(b) && b.puntaje >= a.puntaje - 0.08 && a.puntaje < 0.9) choques.push({ tipo: 'DUDA', frase: f.texto, otra: b.frase, p: `${a.puntaje.toFixed(2)}/${b.puntaje.toFixed(2)}` })
}
const alcanzables = new Set(base.frases.map((f) => f.id))
TODAS.forEach((e, id) => {
  if (!alcanzables.has(id)) choques.unshift({ tipo: 'SIN CAMINO', frase: String(e[0]).split('|')[0], otra: '(todas sus frases ya las usa otra respuesta)' })
})
console.log(`Respuestas: ${TODAS.length} · formas de preguntar: ${base.frases.length} · choques: ${choques.length}`)
const todo = process.argv.includes('--todo')
for (const c of todo ? choques : choques.slice(0, 60)) console.log(`${c.tipo.padEnd(9)} «${c.frase}» ↔ «${c.otra}» ${c.p ?? ''}`)
// en la revisión automática (CI), cualquier choque detiene la publicación
if (process.argv.includes('--estricto') && choques.length) process.exit(1)
