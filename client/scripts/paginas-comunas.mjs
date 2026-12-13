// Una página por comuna para Google: «Clima y alertas en Linares hoy».
// El texto (comuna, región, comunas vecinas) va escrito en el HTML para que Google lo lea; el clima, las
// alertas oficiales y los cortes de luz se cargan en vivo al abrirla. También arma /comunas/ (todas, por
// región) y agrega las páginas al sitemap.xml que dejó el blog.
// Uso: node client/scripts/paginas-comunas.mjs client/sitio/comunas.js _sitio
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const [, , origen, destino] = process.argv
const SITIO = 'https://zumichile.com'
const API = 'https://alertaclima-api.onrender.com'
const ctx = { window: {} }
vm.runInNewContext(fs.readFileSync(origen, 'utf8'), ctx)
const COMUNAS = ctx.window.COMUNAS.map(([cut, nombre, region, lat, lng]) => ({ cut, nombre, region, lat, lng }))
const slug = (t) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const km = (a, b) => {
  const r = Math.PI / 180
  const d =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(d))
}
// «la región del Maule», «la Región Metropolitana», «la región de Valparaíso»
const enRegion = (r) =>
  /^metropolitana/i.test(r)
    ? 'la Región Metropolitana'
    : /^(maule|biob[ií]o|libertador)/i.test(r)
      ? `la región del ${r}`
      : `la región de ${r}`
const usados = new Map()
for (const c of COMUNAS) {
  let s = slug(c.nombre)
  if (usados.has(s)) s = `${s}-${slug(c.region)}`
  usados.set(s, c)
  c.slug = s
}

const ESTILO = `
:root{--fondo:#0b0d10;--sup:#14171c;--linea:rgb(255 255 255/.09);--texto:#f2f3f5;--texto2:#9b9ea6;--panda:#e0662a;--verde:#3ddc84}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--texto);font:17px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}.caja{max-width:720px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-right)) 56px max(16px,env(safe-area-inset-left))}
.marca{display:flex;align-items:center;gap:10px;font-weight:800;text-decoration:none;margin-bottom:22px}.marca img{width:36px;height:36px;border-radius:10px}
.migas{font-size:14px;color:var(--texto2);margin-bottom:8px}.migas a{text-decoration:none}
h1{font-size:clamp(30px,7vw,44px);line-height:1.05;letter-spacing:-.02em;margin:0 0 10px}h2{font-size:20px;margin:30px 0 10px}
.lead{color:var(--texto2);margin:0 0 22px}
.tarjeta{background:var(--sup);border:1px solid var(--linea);border-radius:20px;padding:16px 18px;margin-bottom:12px}
.fila{display:flex;justify-content:space-between;gap:12px;align-items:baseline}.grande{font-size:42px;font-weight:800;letter-spacing:-.02em}
.dias{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}.dia{background:rgb(255 255 255/.04);border-radius:14px;padding:10px;text-align:center;font-size:15px}
.texto2{color:var(--texto2);font-size:15px}.ok{color:var(--verde)}
.boton{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 24px;border-radius:999px;background:#fff;color:#000;font-weight:700;text-decoration:none;margin-top:8px}
.vecinas{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}.vecinas a{display:inline-block;padding:8px 14px;border:1px solid var(--linea);border-radius:999px;text-decoration:none;font-size:15px}
.lista{columns:2;gap:24px;padding:0;list-style:none}.lista li{margin:4px 0;break-inside:avoid}.lista a{text-decoration:none}
footer{margin-top:40px;color:var(--texto2);font-size:14px}`

const CODIGOS = {
  0: 'Despejado',
  1: 'Mayormente despejado',
  2: 'Parcialmente nublado',
  3: 'Nublado',
  45: 'Niebla',
  48: 'Niebla',
  51: 'Llovizna',
  53: 'Llovizna',
  55: 'Llovizna',
  61: 'Lluvia débil',
  63: 'Lluvia',
  65: 'Lluvia fuerte',
  71: 'Nieve',
  73: 'Nieve',
  75: 'Nieve fuerte',
  80: 'Chubascos',
  81: 'Chubascos',
  82: 'Chubascos fuertes',
  95: 'Tormenta',
  96: 'Tormenta',
  99: 'Tormenta',
}

function pagina(c) {
  const vecinas = COMUNAS.filter((o) => o !== c)
    .map((o) => ({ o, d: km(c, o) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
  const url = `${SITIO}/comuna/${c.slug}/`
  const titulo = `Clima y alertas en ${c.nombre} hoy | ZUMI`
  const desc = `El tiempo en ${c.nombre} (${c.region}) ahora y los próximos 3 días, alertas oficiales de SENAPRED y cortes de luz de la SEC. Gratis, con ZUMI.`
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: titulo,
        url,
        description: desc,
        inLanguage: 'es-CL',
        about: {
          '@type': 'Place',
          name: `${c.nombre}, ${c.region}, Chile`,
          geo: { '@type': 'GeoCoordinates', latitude: c.lat, longitude: c.lng },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'ZUMI', item: `${SITIO}/` },
          { '@type': 'ListItem', position: 2, name: 'Comunas', item: `${SITIO}/comunas/` },
          { '@type': 'ListItem', position: 3, name: c.nombre, item: url },
        ],
      },
    ],
  }
  const vivo = `(function(){var C=${JSON.stringify({ cut: c.cut, lat: c.lat, lng: c.lng })},API=${JSON.stringify(API)},K=${JSON.stringify(CODIGOS)};
function $(i){return document.getElementById(i)}
function cielo(n){return K[n]||'Variable'}
fetch('https://api.open-meteo.com/v1/forecast?latitude='+C.lat+'&longitude='+C.lng+'&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=America%2FSantiago&forecast_days=3').then(function(r){return r.json()}).then(function(d){
var a=d.current;$('temp').textContent=Math.round(a.temperature_2m)+'°';$('cielo').textContent=cielo(a.weather_code)+' · viento '+Math.round(a.wind_speed_10m)+' km/h';
var n=['Hoy','Mañana','Pasado mañana'],h='';for(var i=0;i<3;i++){var llu=d.daily.precipitation_sum[i]>=0.2&&d.daily.precipitation_probability_max[i]>=30;h+='<div class="dia"><b>'+n[i]+'</b><br>'+Math.round(d.daily.temperature_2m_max[i])+'° / '+Math.round(d.daily.temperature_2m_min[i])+'°<br><span class="texto2">'+(llu?'Lluvia '+d.daily.precipitation_probability_max[i]+'%':'Sin lluvia')+'</span></div>'}$('dias').innerHTML=h}).catch(function(){$('cielo').textContent='No pude cargar el clima ahora.'});
fetch(API+'/api/alertas?comuna='+C.cut).then(function(r){return r.json()}).then(function(d){var l=(d.alertas||[]);$('alertas').innerHTML=l.length?l.map(function(x){return '<p><b>Alerta '+String(x.nivel||'').replace(/_/g,' ').replace(/[<>&]/g,'')+'</b> por '+String(x.amenaza||'evento').toLowerCase().replace(/[<>&]/g,'')+'</p>'}).join(''):'<p class="ok">No hay alertas oficiales vigentes en tu comuna.</p>'}).catch(function(){$('alertas').textContent='No pude revisar las alertas ahora. Mira senapred.cl.'});
fetch(API+'/api/luz?cut='+C.cut).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){$('luz').innerHTML=d.comuna&&d.comuna.clientes?'<p><b>'+d.comuna.clientes.toLocaleString('es-CL')+' clientes sin luz</b> según la SEC.</p>':'<p class="ok">Sin cortes de luz reportados por la SEC.</p>'}).catch(function(){var t=$('t-luz');if(t)t.parentNode.remove()});
})()`
  return `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITIO}/img/compartir.png">
<meta property="og:locale" content="es_CL">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/img/zumi-icono.png" type="image/png" sizes="192x192">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${ESTILO}</style>
</head>
<body>
<main class="caja">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<nav class="migas" aria-label="Migas"><a href="/">Inicio</a> › <a href="/comunas/">Comunas</a> › ${esc(c.nombre)}</nav>
<h1>Clima y alertas en ${esc(c.nombre)}</h1>
<p class="lead">${esc(c.nombre)} está en ${esc(enRegion(c.region))}. Aquí ves el tiempo de ahora, el pronóstico de 3 días, las alertas oficiales de SENAPRED y los cortes de luz de la SEC, actualizados al abrir la página.</p>
<section class="tarjeta" aria-labelledby="t-clima"><h2 id="t-clima" style="margin-top:0">El tiempo en ${esc(c.nombre)}</h2><div class="fila"><span class="grande" id="temp">—</span><span class="texto2" id="cielo">Cargando…</span></div><div class="dias" id="dias"></div></section>
<section class="tarjeta" aria-labelledby="t-alertas"><h2 id="t-alertas" style="margin-top:0">Alertas oficiales</h2><div id="alertas" class="texto2">Revisando SENAPRED…</div></section>
<section class="tarjeta" aria-labelledby="t-luz"><h2 id="t-luz" style="margin-top:0">Cortes de luz</h2><div id="luz" class="texto2">Revisando la SEC…</div></section>
<h2>Que ZUMI te avise</h2>
<p>ZUMI es un panda rojo que te cuida: te avisa si hay una alerta o un sismo fuerte en ${esc(c.nombre)}, te cuenta el clima con su voz y te deja ver a tu familia en un mapa. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a>
<p><a href="/temblor-hoy/">¿Tembló? Mira los últimos sismos en Chile</a></p>
<p class="tarjeta"><b>¿Tienes Android?</b> Ayúdanos a llegar a Google Play: Google pide que 12 personas prueben ZUMI durante 14 días. <a href="/testers/">Quiero ser tester</a></p>
<h2>Comunas cercanas</h2>
<ul class="vecinas">${vecinas.map(({ o }) => `<li><a href="/comuna/${o.slug}/">${esc(o.nombre)}</a></li>`).join('')}</ul>
<footer>Datos: Open-Meteo (clima), SENAPRED (alertas) y SEC (cortes de luz). En una emergencia llama al 131 (SAMU), 132 (Bomberos) o 133 (Carabineros).</footer>
</main>
<script>${vivo}</script>
</body>
</html>
`
}

let n = 0
for (const c of COMUNAS) {
  const dir = path.join(destino, 'comuna', c.slug)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), pagina(c))
  n++
}

// /comunas/: todas, agrupadas por región
const regiones = [...new Set(COMUNAS.map((c) => c.region))]
const indice = `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Clima y alertas en las 346 comunas de Chile | ZUMI</title>
<meta name="description" content="Elige tu comuna y mira el clima de hoy, el pronóstico, las alertas oficiales de SENAPRED y los cortes de luz. Las 346 comunas de Chile, gratis con ZUMI.">
<link rel="canonical" href="${SITIO}/comunas/">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<style>${ESTILO}</style>
</head>
<body>
<main class="caja">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<h1>Clima y alertas en tu comuna</h1>
<p class="lead">Las 346 comunas de Chile, por región. Toca la tuya.</p>
${regiones
  .map(
    (r) =>
      `<h2>${esc(r)}</h2><ul class="lista">${COMUNAS.filter((c) => c.region === r)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
        .map((c) => `<li><a href="/comuna/${c.slug}/">${esc(c.nombre)}</a></li>`)
        .join('')}</ul>`,
  )
  .join('\n')}
</main>
</body>
</html>
`
fs.mkdirSync(path.join(destino, 'comunas'), { recursive: true })
fs.writeFileSync(path.join(destino, 'comunas', 'index.html'), indice)

// sitemap
const mapa = path.join(destino, 'sitemap.xml')
const urls = [`${SITIO}/comunas/`, ...COMUNAS.map((c) => `${SITIO}/comuna/${c.slug}/`)]
let xml = fs.existsSync(mapa)
  ? fs.readFileSync(mapa, 'utf8')
  : '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>'
xml = xml.replace('</urlset>', `${urls.map((u) => `<url><loc>${u}</loc></url>`).join('')}</urlset>`)
fs.writeFileSync(mapa, xml)
console.log(`Páginas de comunas: ${n} + /comunas/ · sitemap con ${(xml.match(/<loc>/g) ?? []).length} direcciones`)
