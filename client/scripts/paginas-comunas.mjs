// Una página por comuna para Google: «Clima y alertas en Linares hoy».
// El texto (comuna, región, comunas vecinas) va escrito en el HTML para que Google lo lea; el clima, las
// alertas oficiales y los cortes de luz se cargan en vivo al abrirla. También arma /comunas/ (todas, por
// región) y agrega las páginas al sitemap.xml que dejó el blog.
// Uso: node client/scripts/paginas-comunas.mjs client/sitio/comunas.js _sitio
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { ESTILO as BASE } from './estilo-paginas.mjs'
// Los volcanes vigilados, leídos de la misma lista que usa la app (sin importar el módulo, que es del navegador)
const VOLCANES = [
  ...fs
    .readFileSync(new URL('../src/services/riesgos.js', import.meta.url), 'utf8')
    .matchAll(/\['([^']+)', (-?[\d.]+), (-?[\d.]+)\]/g),
].map(([, nombre, lat, lng]) => ({ nombre, lat: +lat, lng: +lng }))
if (VOLCANES.length < 20) throw new Error('No pude leer la lista de volcanes')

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

// Estilo de la portada (claro y cálido) + lo propio de las páginas de comunas
const ESTILO =
  BASE +
  `
.cielo{background:linear-gradient(180deg,var(--cielo) 0%,var(--cielo-2) 58%,var(--fondo) 100%)}
.hero{padding-bottom:6px}.hero-fila{display:flex;align-items:flex-end;gap:10px}.hero-fila>div{flex:1;min-width:0}
.zumi{width:clamp(104px,27vw,200px);height:auto;flex:none;margin-bottom:-4px;filter:drop-shadow(0 12px 18px rgb(90 58 38/.2))}
.buscador{position:relative;margin:8px 0 6px}.buscador input{width:100%;min-height:58px;border-radius:999px;border:1px solid var(--linea);background:#fff;padding:0 20px 0 52px;font:inherit;font-size:18px;color:var(--texto);box-shadow:var(--sombra);-webkit-appearance:none}
.buscador input:focus{outline:3px solid var(--panda);outline-offset:1px}.buscador svg{position:absolute;left:19px;top:50%;transform:translateY(-50%);color:var(--texto2)}
.saltos{display:flex;gap:8px;overflow-x:auto;padding:6px 2px 12px;margin:6px -2px 0;scrollbar-width:none}.saltos::-webkit-scrollbar{display:none}
.saltos a{flex:none;padding:8px 14px;border-radius:999px;background:#fff;border:1px solid var(--linea);color:var(--texto);text-decoration:none;font-size:15px;font-weight:600}.saltos a:hover{border-color:var(--panda);color:var(--panda-hondo)}
@media (min-width:700px){.saltos{flex-wrap:wrap;overflow:visible}}
.region{scroll-margin-top:14px}.region h2 .n{font-size:14px;font-weight:600;color:var(--texto2);margin-left:8px;letter-spacing:0}
.chips{display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:0;list-style:none}
.chips a{display:inline-block;padding:9px 15px;border-radius:999px;background:#fff;border:1px solid var(--linea);color:var(--texto);text-decoration:none;font-size:16px;transition:border-color .15s ease,color .15s ease}
.chips a:hover{border-color:var(--panda);color:var(--panda-hondo)}
.vacio{background:#fff;border:1px dashed var(--linea);border-radius:18px;padding:16px 18px;color:var(--texto2)}
.fila{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}.grande{font-size:60px;line-height:1;font-weight:850;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.dias{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}.dia{background:var(--cielo-2);border-radius:16px;padding:12px 8px;text-align:center;font-size:15px}.dia b{display:block}.dia .t{font-size:19px;font-weight:750;font-variant-numeric:tabular-nums}
.cta{display:flex;gap:14px;align-items:center;background:linear-gradient(135deg,#fde8d1,#fff6ea);border-color:#f3d6bd}.cta img{width:92px;height:auto;flex:none}.cta p{margin:0 0 6px}
.vecinas{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}.vecinas a{display:inline-block;padding:9px 15px;border-radius:999px;background:#fff;border:1px solid var(--linea);color:var(--texto);text-decoration:none;font-size:15px}.vecinas a:hover{border-color:var(--panda);color:var(--panda-hondo)}
.cabeza .marca{margin-bottom:10px}
`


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

// Guías del blog ya publicadas (el blog se arma antes): se enlazan desde cada comuna
const guia = (slug, texto) => (fs.existsSync(path.join(destino, 'blog', slug, 'index.html')) ? { slug, texto } : null)
const GUIAS = {
  terremoto: guia('que-hacer-durante-un-terremoto-en-chile', 'Qué hacer durante un terremoto'),
  mochila: guia('mochila-de-emergencia', 'Cómo armar tu mochila de emergencia'),
  niveles: guia('niveles-de-alerta-senapred', 'Qué significa cada alerta de SENAPRED'),
  meteo: guia('aviso-alerta-alarma-meteorologica', 'Aviso, alerta y alarma meteorológica'),
  volcanes: guia('volcanes-activos-de-chile', 'Los volcanes activos de Chile'),
}

function pagina(c) {
  const vecinas = COMUNAS.filter((o) => o !== c)
    .map((o) => ({ o, d: km(c, o) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
  // Lo propio de cada comuna, escrito en el HTML (Google lo lee sin esperar los datos en vivo)
  const volcanes = VOLCANES.map((v) => ({ v, d: Math.round(km(c, v)) }))
    .sort((a, b) => a.d - b.d)
    .filter((x) => x.d <= 350)
    .slice(0, 2)
  const textoVolcan = volcanes.length
    ? `El volcán activo más cercano a ${c.nombre} es el volcán ${volcanes[0].v.nombre}, a unos ${volcanes[0].d} km en línea recta${volcanes[1] ? `; le sigue el volcán ${volcanes[1].v.nombre}, a ${volcanes[1].d} km` : ''}. SERNAGEOMIN informa su nivel de alerta técnica, y ZUMI te lo muestra en su sección de riesgos.`
    : `No hay volcanes activos de la red de vigilancia de SERNAGEOMIN a menos de 350 km de ${c.nombre}.`
  const faq = [
    [
      `¿Hay alerta hoy en ${c.nombre}?`,
      `En esta página ves en vivo las alertas oficiales de SENAPRED vigentes para ${c.nombre} y los cortes de luz informados por la SEC. Con ZUMI recibes un aviso en tu teléfono apenas se declara una alerta en tu comuna.`,
    ],
    [
      `¿Qué hago si tiembla en ${c.nombre}?`,
      'Agáchate, cúbrete bajo una mesa firme y afírmate, lejos de ventanas. Cuando pase, revisa si hay daños, avisa a tu familia que estás bien y sigue las instrucciones de SENAPRED. Si estás en la costa y el sismo no te dejó mantenerte en pie, evacúa a una zona alta sin esperar la alarma.',
    ],
    [`¿Cuál es el volcán más cercano a ${c.nombre}?`, textoVolcan],
    [
      `¿A qué número llamo en una emergencia en ${c.nombre}?`,
      'Al 131 para una ambulancia (SAMU), al 132 para Bomberos y al 133 para Carabineros. Las llamadas son gratis desde cualquier teléfono.',
    ],
  ]
  const url = `${SITIO}/comuna/${c.slug}/`
  // Como busca la gente (Search Console): «el tiempo bulnes», «alhue clima», «pronostico providencia»
  const titulo = `El tiempo en ${c.nombre} hoy: pronóstico y alertas | ZUMI`
  const desc = `Clima en ${c.nombre} (${c.region}): temperatura ahora, pronóstico de 3 días con lluvia, alertas de SENAPRED y cortes de luz. Gratis, con ZUMI.`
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
        '@type': 'FAQPage',
        mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'ZUMI', item: `${SITIO}/` },
          { '@type': 'ListItem', position: 2, name: 'Comunas', item: `${SITIO}/comunas/` },
          { '@type': 'ListItem', position: 3, name: c.region, item: `${SITIO}/region/${slug(c.region)}/` },
          { '@type': 'ListItem', position: 4, name: c.nombre, item: url },
        ],
      },
    ],
  }
  const vivo = `(function(){var C=${JSON.stringify({ cut: c.cut, lat: c.lat, lng: c.lng })},API=${JSON.stringify(API)},K=${JSON.stringify(CODIGOS)};
function $(i){return document.getElementById(i)}
function cielo(n){return K[n]||'Variable'}
fetch('https://api.open-meteo.com/v1/forecast?latitude='+C.lat+'&longitude='+C.lng+'&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=America%2FSantiago&forecast_days=3').then(function(r){return r.json()}).then(function(d){
var a=d.current;$('temp').textContent=Math.round(a.temperature_2m)+'°';$('cielo').textContent=cielo(a.weather_code)+' · viento '+Math.round(a.wind_speed_10m)+' km/h';
var n=['Hoy','Mañana','Pasado mañana'],h='';for(var i=0;i<3;i++){var llu=d.daily.precipitation_sum[i]>=0.2&&d.daily.precipitation_probability_max[i]>=30;h+='<div class="dia"><b>'+n[i]+'</b><span class="t">'+Math.round(d.daily.temperature_2m_max[i])+'° / '+Math.round(d.daily.temperature_2m_min[i])+'°</span><br><span class="texto2">'+(llu?'Lluvia '+d.daily.precipitation_probability_max[i]+'%':'Sin lluvia')+'</span></div>'}$('dias').innerHTML=h}).catch(function(){$('cielo').textContent='No pude cargar el clima ahora.'});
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
<meta property="og:image" content="${SITIO}/img/compartir-zumi.png">
<meta property="og:locale" content="es_CL">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/img/zumi-icono.png" type="image/png" sizes="192x192">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${ESTILO}</style>
</head>
<body>
<header class="cielo"><div class="caja hero cabeza">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<nav class="migas" aria-label="Migas"><a href="/">Inicio</a> › <a href="/comunas/">Comunas</a> › <a href="/region/${slug(c.region)}/">${esc(c.region)}</a> › ${esc(c.nombre)}</nav>
<div class="hero-fila"><div>
<h1>El tiempo en ${esc(c.nombre)} hoy</h1>
<p class="lead">${esc(c.nombre)} está en ${esc(enRegion(c.region))}. El tiempo de ahora, el pronóstico de 3 días, las alertas oficiales de SENAPRED y los cortes de luz de la SEC, al día cada vez que abres la página.</p>
</div><img class="zumi" src="/img/zumi-explicando.webp" width="543" height="560" alt="ZUMI, el panda rojo"></div>
</div></header>
<main class="caja">
<section class="tarjeta" aria-labelledby="t-clima"><h2 id="t-clima" style="margin-top:0">Clima y pronóstico en ${esc(c.nombre)}</h2><div class="fila"><span class="grande" id="temp">…</span><span class="texto2" id="cielo">Cargando…</span></div><div class="dias" id="dias"></div></section>
<section class="tarjeta" aria-labelledby="t-alertas"><h2 id="t-alertas" style="margin-top:0">Alertas oficiales</h2><div id="alertas" class="texto2">Revisando SENAPRED…</div></section>
<section class="tarjeta" aria-labelledby="t-luz"><h2 id="t-luz" style="margin-top:0">Cortes de luz</h2><div id="luz" class="texto2">Revisando la SEC…</div></section>
<section class="tarjeta cta"><img src="/img/zumi-telefono.webp" width="398" height="560" alt=""><div>
<h2 style="margin:0 0 6px">Que ZUMI te avise</h2>
<p>ZUMI es un panda rojo que te cuida: te avisa si hay una alerta o un sismo fuerte en ${esc(c.nombre)}, te cuenta el clima con su voz y te deja ver a tu familia en un mapa. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a></div></section>
<section class="tarjeta" aria-labelledby="t-volcan"><h2 id="t-volcan" style="margin-top:0">Volcanes cerca de ${esc(c.nombre)}</h2><p>${esc(textoVolcan)}</p></section>
<h2>Preguntas frecuentes sobre ${esc(c.nombre)}</h2>
${faq.map(([q, a]) => `<details class="tarjeta"><summary><b>${esc(q)}</b></summary><p>${esc(a)}</p></details>`).join('\n')}
${(() => {
  const g = [GUIAS.niveles, GUIAS.meteo, GUIAS.terremoto, GUIAS.mochila, volcanes[0]?.d <= 150 ? GUIAS.volcanes : null].filter(Boolean)
  return g.length ? `<h2>Prepárate en ${esc(c.nombre)}</h2>\n<ul class="vecinas">${g.map((x) => `<li><a href="/blog/${x.slug}/">${esc(x.texto)}</a></li>`).join('')}</ul>` : ''
})()}
<p><a href="/temblor-hoy/">¿Tembló? Mira los últimos sismos en Chile</a> · <a href="/alertas-hoy/">Alertas SENAPRED hoy</a></p>
<p class="tarjeta"><b>¿Tienes Android?</b> ZUMI ya está en Google Play, gratis. <a href="https://play.google.com/store/apps/details?id=cl.alertaclima.app&referrer=utm_source%3Dcomunas%26utm_medium%3Dorganico" rel="noopener">Instalar ZUMI</a></p>
<h2>Comunas cercanas</h2>
<ul class="vecinas">${vecinas.map(({ o, d }) => `<li><a href="/comuna/${o.slug}/">${esc(o.nombre)} <span class="texto2">· ${Math.round(d)} km</span></a></li>`).join('')}</ul>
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
const idRegion = (r) => `r-${slug(r)}`
const buscar = `(function(){var q=document.getElementById('q'),vacio=document.getElementById('vacio');
var norm=function(t){return t.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()};
var items=[].slice.call(document.querySelectorAll('.chips li')).map(function(li){return {li:li,t:norm(li.textContent)}});
var regiones=[].slice.call(document.querySelectorAll('.region'));
q.addEventListener('input',function(){var v=norm(q.value.trim()),n=0;
items.forEach(function(x){var ok=!v||(' '+x.t).indexOf(' '+v)>-1||(v.length>3&&x.t.indexOf(v)>-1);x.li.hidden=!ok;if(ok)n++});
regiones.forEach(function(r){r.hidden=!r.querySelector('.chips li:not([hidden])')});
vacio.hidden=n>0});
q.addEventListener('keydown',function(e){if(e.key!=='Enter')return;var a=document.querySelector('.chips li:not([hidden]) a');if(a&&q.value.trim())location.href=a.href});
})()`
const indice = `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Clima y alertas en las 346 comunas de Chile | ZUMI</title>
<meta name="description" content="Elige tu comuna y mira el clima de hoy, el pronóstico, las alertas oficiales de SENAPRED y los cortes de luz. Las 346 comunas de Chile, gratis con ZUMI.">
<link rel="canonical" href="${SITIO}/comunas/">
<meta property="og:title" content="Clima y alertas en las 346 comunas de Chile">
<meta property="og:url" content="${SITIO}/comunas/">
<meta property="og:image" content="${SITIO}/img/compartir-zumi.png">
<meta property="og:locale" content="es_CL">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<meta name="theme-color" content="#bfe3f6">
<style>${ESTILO}</style>
</head>
<body>
<header class="cielo"><div class="caja hero">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<div class="hero-fila"><div>
<h1>Clima y alertas en tu comuna</h1>
<p class="lead">Las 346 comunas de Chile: el tiempo de hoy, el pronóstico, las alertas oficiales y los cortes de luz.</p>
</div><img class="zumi" src="/img/zumi-paraguas.webp" width="524" height="560" alt="ZUMI, el panda rojo, con su paraguas"></div>
<form class="buscador" role="search" onsubmit="return false"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
<label for="q" class="texto2" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Busca tu comuna</label>
<input id="q" type="search" placeholder="Busca tu comuna" autocomplete="off" enterkeyhint="go"></form>
</div></header>
<main class="caja">
<nav class="saltos" aria-label="Regiones">${regiones.map((r) => `<a href="#${idRegion(r)}">${esc(r)}</a>`).join('')}</nav>
<p class="vacio" id="vacio" hidden>No encontré esa comuna. Revisa cómo se escribe o busca su región más abajo.</p>
${regiones
  .map((r) => {
    const cs = COMUNAS.filter((c) => c.region === r).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    return `<section class="region" id="${idRegion(r)}"><h2><a href="/region/${slug(r)}/" style="color:inherit">${esc(r)}</a><span class="n">${cs.length} ${cs.length === 1 ? 'comuna' : 'comunas'}</span></h2><ul class="chips">${cs
      .map((c) => `<li><a href="/comuna/${c.slug}/">${esc(c.nombre)}</a></li>`)
      .join('')}</ul></section>`
  })
  .join('\n')}
<section class="tarjeta cta" style="margin-top:34px"><img src="/img/zumi-telefono.webp" width="398" height="560" alt=""><div>
<h2 style="margin:0 0 6px">Que ZUMI te avise</h2>
<p>Elige tu comuna una vez y ZUMI te avisa si hay una alerta, un sismo fuerte o un corte de luz, y te cuenta el clima con su voz. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a></div></section>
<footer>Datos: Open-Meteo (clima), SENAPRED (alertas) y SEC (cortes de luz). En una emergencia llama al 131 (SAMU), 132 (Bomberos) o 133 (Carabineros).</footer>
</main>
<script>${buscar}</script>
</body>
</html>
`
fs.mkdirSync(path.join(destino, 'comunas'), { recursive: true })
fs.writeFileSync(path.join(destino, 'comunas', 'index.html'), indice)

// /region/<región>/: alertas vigentes de la región (en vivo), sus volcanes y todas sus comunas
function paginaRegion(r) {
  const cs = COMUNAS.filter((c) => c.region === r).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const url = `${SITIO}/region/${slug(r)}/`
  const nombre = enRegion(r)
  const titulo = `Alertas y clima en ${nombre} hoy | ZUMI`
  const desc = `Alertas de SENAPRED vigentes en ${nombre}, en vivo, y el tiempo de sus ${cs.length} comunas. Volcanes vigilados y qué hacer en una emergencia. Gratis, con ZUMI.`
  // volcanes cuya comuna más cercana está en esta región
  const vol = VOLCANES.filter((v) => {
    let mejor = null
    for (const c of COMUNAS) {
      const d = km(c, v)
      if (!mejor || d < mejor.d) mejor = { c, d }
    }
    return mejor.c.region === r
  })
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', name: titulo, url, description: desc, inLanguage: 'es-CL' },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'ZUMI', item: `${SITIO}/` },
          { '@type': 'ListItem', position: 2, name: 'Comunas', item: `${SITIO}/comunas/` },
          { '@type': 'ListItem', position: 3, name: r, item: url },
        ],
      },
    ],
  }
  const vivo = `(function(){var R=${JSON.stringify(r)},API=${JSON.stringify(API)},$=document.getElementById('alertas');
var n=function(t){return String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()};
var esc=function(t){return String(t).replace(/[<>&"]/g,'')};
fetch(API+'/api/alertas/chile').then(function(x){if(!x.ok)throw 0;return x.json()}).then(function(d){
var l=(d.alertas||[]).filter(function(a){return (a.regiones||[]).some(function(g){return n(g).indexOf(n(R))>-1||n(R).indexOf(n(g))>-1})});
$.innerHTML=l.length?l.map(function(a){return '<p><b>Alerta '+esc(String(a.nivel||'').replace(/_/g,' '))+'</b> por '+esc(String(a.amenaza||'evento').toLowerCase())+(a.nComunas?' · '+a.nComunas+(a.nComunas===1?' comuna':' comunas'):'')+'</p>'}).join(''):'<p class="ok">No hay alertas oficiales vigentes en esta región.</p>'
}).catch(function(){$.textContent='No pude revisar las alertas ahora. Mira senapred.cl.'})})()`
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
<meta property="og:image" content="${SITIO}/img/compartir-zumi.png">
<meta property="og:locale" content="es_CL">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<style>${ESTILO}</style>
</head>
<body>
<header class="cielo"><div class="caja hero cabeza">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<nav class="migas" aria-label="Migas"><a href="/">Inicio</a> › <a href="/comunas/">Comunas</a> › ${esc(r)}</nav>
<div class="hero-fila"><div>
<h1>Alertas y clima en ${esc(nombre)}</h1>
<p class="lead">Las alertas oficiales de SENAPRED vigentes hoy en ${esc(nombre)} y el tiempo de cada una de sus ${cs.length} ${cs.length === 1 ? 'comuna' : 'comunas'}.</p>
</div><img class="zumi" src="/img/zumi-explicando.webp" width="543" height="560" alt="ZUMI, el panda rojo"></div>
</div></header>
<main class="caja">
<section class="tarjeta" aria-labelledby="t-alertas"><h2 id="t-alertas" style="margin-top:0">Alertas vigentes en ${esc(nombre)}</h2><div id="alertas" class="texto2">Revisando SENAPRED…</div><p class="texto2" style="margin-bottom:0"><a href="/alertas-hoy/">Todas las alertas de Chile hoy</a></p></section>
<h2>El tiempo en las comunas de ${esc(nombre)}</h2>
<ul class="chips">${cs.map((c) => `<li><a href="/comuna/${c.slug}/">${esc(c.nombre)}</a></li>`).join('')}</ul>
${
  vol.length
    ? `<section class="tarjeta" aria-labelledby="t-volcanes" style="margin-top:24px"><h2 id="t-volcanes" style="margin-top:0">Volcanes vigilados en ${esc(nombre)}</h2><p>${esc(
        vol.map((v) => v.nombre).join(', '),
      )}. SERNAGEOMIN vigila ${vol.length === 1 ? 'este volcán' : 'estos volcanes'} y publica su nivel de alerta técnica; ZUMI lo muestra en su sección de riesgos.</p></section>`
    : ''
}
<section class="tarjeta cta"><img src="/img/zumi-telefono.webp" width="398" height="560" alt=""><div>
<h2 style="margin:0 0 6px">Que ZUMI te avise</h2>
<p>Elige tu comuna y ZUMI te avisa si hay una alerta o un sismo fuerte, te cuenta el clima con su voz y te deja ver a tu familia en un mapa. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a></div></section>
<p><a href="/temblor-hoy/">¿Tembló? Mira los últimos sismos en Chile</a></p>
<footer>Datos: SENAPRED (alertas), Open-Meteo (clima) y SERNAGEOMIN (volcanes). En una emergencia llama al 131 (SAMU), 132 (Bomberos) o 133 (Carabineros).</footer>
</main>
<script>${vivo}</script>
</body>
</html>
`
}
for (const r of regiones) {
  const dir = path.join(destino, 'region', slug(r))
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'index.html'), paginaRegion(r))
}

// sitemap
const mapa = path.join(destino, 'sitemap.xml')
const urls = [`${SITIO}/comunas/`, ...regiones.map((r) => `${SITIO}/region/${slug(r)}/`), ...COMUNAS.map((c) => `${SITIO}/comuna/${c.slug}/`)]
let xml = fs.existsSync(mapa)
  ? fs.readFileSync(mapa, 'utf8')
  : '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>'
xml = xml.replace('</urlset>', `${urls.map((u) => `<url><loc>${u}</loc></url>`).join('')}</urlset>`)
fs.writeFileSync(mapa, xml)
console.log(`Páginas de comunas: ${n} + /comunas/ · sitemap con ${(xml.match(/<loc>/g) ?? []).length} direcciones`)
