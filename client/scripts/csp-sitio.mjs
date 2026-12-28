#!/usr/bin/env node
// Pone una Content-Security-Policy estricta en las páginas estáticas del sitio (las que no pasan por Vite):
// calcula el hash de cada script en línea para no necesitar 'unsafe-inline' en scripts.
// Uso: node client/scripts/csp-sitio.mjs <carpeta del sitio armado>
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const raiz = process.argv[2]
if (!raiz) {
  console.error('Uso: node csp-sitio.mjs <carpeta>')
  process.exit(2)
}

// Permisos por página: solo lo que cada una usa de verdad.
const EXTRA = {
  'ubicacion/index.html': {
    script: ['https://unpkg.com'],
    style: ['https://unpkg.com'],
    img: ['https://*.tile.openstreetmap.org', 'https://tile.openstreetmap.org', 'https://unpkg.com'],
    connect: ['https://alertaclima-api.onrender.com'],
  },
  'correos/index.html': { connect: ['https://alertaclima-api.onrender.com'] },
  'parte/index.html': { connect: ['https://alertaclima-api.onrender.com'] },
  'z/index.html': { connect: ['https://alertaclima-api.onrender.com'] }, // cuenta las visitas que llegan por un QR de aliado
  'temblor-hoy/index.html': { connect: ['https://alertaclima-api.onrender.com'] },
  'alertas-hoy/index.html': { connect: ['https://alertaclima-api.onrender.com'] },
  'voces/index.html': { media: ['https://alertaclima-api.onrender.com'], connect: ['https://alertaclima-api.onrender.com'] },
  // portada: el mapa de Chile con el clima real (Open-Meteo) y la voz de ZUMI si falta la guardada
  'index.html': {
    script: ['https://connect.facebook.net'],
    img: ['https://www.facebook.com'],
    media: ['https://alertaclima-api.onrender.com'],
    connect: ['https://alertaclima-api.onrender.com', 'https://api.open-meteo.com', 'https://www.facebook.com'],
  },
}

function paginas(dir, acc = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (n === 'app') continue // la app ya trae su CSP desde Vite
    if (statSync(p).isDirectory()) paginas(p, acc)
    else if (n.endsWith('.html') && !/^google[0-9a-f]+\.html$/.test(n)) acc.push(p) // el archivo de verificación de Google no es una página
  }
  return acc
}

let hechas = 0
for (const archivo of paginas(raiz)) {
  const rel = archivo.slice(raiz.length).replace(/^\/+/, '')
  let html = readFileSync(archivo, 'utf8')
  if (/http-equiv="Content-Security-Policy"/i.test(html)) continue // la página ya trae la suya (panel)
  // las páginas de comunas cargan el clima, las alertas y la luz en vivo
  const extra = EXTRA[rel] ?? (rel.startsWith('comuna/') || rel.startsWith('region/') ? { connect: ['https://api.open-meteo.com', 'https://alertaclima-api.onrender.com'] } : {})
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${(extra.script ?? []).join(' ')} ${hashes.join(' ')}`.replace(/\s+/g, ' ').trim(),
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${(extra.style ?? []).join(' ')}`.trim(),
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${(extra.img ?? []).join(' ')}`.trim(),
    `media-src 'self' blob: data: ${(extra.media ?? []).join(' ')}`.trim(),
    `connect-src 'self' ${(extra.connect ?? []).join(' ')}`.trim(),
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`
  if (!/<meta charset=/i.test(html)) {
    console.error(`sin <meta charset> en ${rel}: no sé dónde poner la CSP`)
    process.exit(1)
  }
  html = html.replace(/(<meta charset=[^>]*>)/i, `$1\n${meta}`)
  writeFileSync(archivo, html)
  hechas++
}
console.log(`CSP puesta en ${hechas} página(s) de ${raiz}`)
