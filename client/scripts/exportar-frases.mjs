// Exporta los textos de la memoria de ZUMI tal como se mandan a la voz, para que el servidor
// los deje listos en MP3 de antemano (ZUMI responde y habla al instante).
// Uso: node scripts/exportar-frases.mjs            → escribe server/data/frases-zumi.json
//      node scripts/exportar-frases.mjs --revisar  → falla si el archivo está desactualizado (CI)
import { build } from 'esbuild'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const destino = join(aqui, '../../server/data/frases-zumi.json')
const salida = join(mkdtempSync(join(tmpdir(), 'zumi-frases-')), 'f.mjs')
await build({ entryPoints: [join(aqui, 'exportar-entrada.js')], bundle: true, format: 'esm', platform: 'node', outfile: salida, logLevel: 'error', define: { 'import.meta.env': '{}', __VERSION__: '"x"' } })
const mem = {}
Object.assign(globalThis, { window: globalThis, localStorage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = String(v)), removeItem: (k) => delete mem[k] }, addEventListener() {}, removeEventListener() {} })
const { TODAS, paraVoz } = await import(pathToFileURL(salida))

const textos = new Set()
for (const [, r] of TODAS) for (const t of Array.isArray(r) ? r : [r]) if (typeof t === 'string' && t.length <= 600) textos.add(paraVoz(t))
const json = JSON.stringify([...textos].sort(), null, 0) + '\n'
if (process.argv.includes('--revisar')) {
  if (!existsSync(destino) || readFileSync(destino, 'utf8') !== json) {
    console.error('server/data/frases-zumi.json está desactualizado: corre «node scripts/exportar-frases.mjs» en client/')
    process.exit(1)
  }
  console.log(`Frases de voz al día (${textos.size}).`)
} else {
  writeFileSync(destino, json)
  console.log(`${textos.size} frases → server/data/frases-zumi.json (${Math.round(json.length / 1024)} KB)`)
}
