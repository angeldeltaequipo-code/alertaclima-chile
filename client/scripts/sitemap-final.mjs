// Último paso del sitemap: quita repetidos y agrega <lastmod>. Las páginas con datos en vivo (comunas,
// temblores, alertas, portada) cambian todo el día, así que llevan la fecha de esta publicación; los
// artículos del blog, la fecha en que se publicaron.
// Uso: node client/scripts/sitemap-final.mjs _sitio client/blog
import fs from 'node:fs'
import path from 'node:path'

const [, , destino, blog] = process.argv
const SITIO = 'https://zumichile.com'
const mapa = path.join(destino, 'sitemap.xml')
const hoy = new Date().toISOString().slice(0, 10)
const fechas = new Map()
for (const f of fs.existsSync(blog) ? fs.readdirSync(blog) : []) {
  const t = fs.readFileSync(path.join(blog, f), 'utf8')
  const slug = t.match(/^slug:\s*(.+)$/m)?.[1]?.trim() ?? f.replace(/\.md$/, '')
  const fecha = t.match(/^fecha:\s*(\d{4}-\d{2}-\d{2})/m)?.[1]
  if (fecha) fechas.set(`${SITIO}/blog/${slug}/`, fecha)
}
const extra = [`${SITIO}/testers/`, `${SITIO}/parte/`]
const urls = [...new Set([...fs.readFileSync(mapa, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).concat(extra))]
const fijas = new Set([`${SITIO}/privacidad.html`, `${SITIO}/terminos.html`, `${SITIO}/testers/`, `${SITIO}/parte/`])
const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
  .map((u) => {
    const f = fechas.get(u) ?? (fijas.has(u) ? null : hoy)
    return `<url><loc>${u}</loc>${f ? `<lastmod>${f}</lastmod>` : ''}</url>`
  })
  .join('')}</urlset>`
fs.writeFileSync(mapa, xml)
console.log(`sitemap final: ${urls.length} direcciones, ${fechas.size} con fecha de artículo`)
