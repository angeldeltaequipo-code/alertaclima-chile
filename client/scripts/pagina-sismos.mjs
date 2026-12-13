// Página «Temblor hoy en Chile» para Google (/temblor-hoy/).
// El texto de qué hacer en un sismo va escrito en el HTML (Google lo lee); la lista de sismos del
// Centro Sismológico Nacional, el estado de tsunami y los sismos percibidos se cargan en vivo desde
// el servidor de ZUMI. Nunca se promete predecir terremotos: nadie puede.
// Uso: node client/scripts/pagina-sismos.mjs _sitio   (después de paginas-comunas.mjs: reutiliza el sitemap)
import fs from 'node:fs'
import path from 'node:path'

const [, , destino] = process.argv
const SITIO = 'https://zumichile.com'
const API = 'https://alertaclima-api.onrender.com'
const url = `${SITIO}/temblor-hoy/`
const titulo = 'Temblor hoy en Chile: últimos sismos en vivo | ZUMI'
const desc =
  'Los últimos temblores en Chile según el Centro Sismológico Nacional, actualizados al abrir la página: magnitud, lugar, profundidad y si hay alerta de tsunami. Y qué hacer durante un sismo.'

const PREGUNTAS = [
  [
    '¿Hubo un temblor recién en Chile?',
    'Esta página muestra los últimos sismos registrados por el Centro Sismológico Nacional (CSN) de la Universidad de Chile, con su magnitud, lugar, profundidad y la hora. Se actualiza cada vez que la abres.',
  ],
  [
    '¿Desde qué magnitud se siente un temblor?',
    'Depende de la profundidad y de la distancia. En general, los sismos de magnitud menor a 3 casi no se sienten; entre 4 y 5 se sienten claramente cerca del epicentro; y desde 6 pueden causar daños. Un sismo muy profundo se siente menos que uno superficial de la misma magnitud.',
  ],
  [
    '¿Se pueden predecir los terremotos?',
    'No. Ningún organismo ni aplicación puede predecir cuándo ni dónde ocurrirá un terremoto. Lo que sí se puede es estar preparado: tener un plan familiar, una mochila de emergencia y conocer tu zona de seguridad.',
  ],
  [
    '¿Cuándo hay que evacuar por tsunami?',
    'Si estás en la costa y el sismo es tan fuerte que te cuesta mantenerte en pie, evacúa de inmediato a la zona de seguridad o a un lugar alto, sin esperar ninguna alerta. Sigue siempre las instrucciones de SENAPRED y del SHOA.',
  ],
]

const ld = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: titulo, url, description: desc, inLanguage: 'es-CL' },
    {
      '@type': 'FAQPage',
      mainEntity: PREGUNTAS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'ZUMI', item: `${SITIO}/` },
        { '@type': 'ListItem', position: 2, name: 'Temblor hoy', item: url },
      ],
    },
  ],
}

const ESTILO = `
:root{--fondo:#0b0d10;--sup:#14171c;--linea:rgb(255 255 255/.09);--texto:#f2f3f5;--texto2:#9b9ea6;--panda:#e0662a;--verde:#3ddc84;--ambar:#f5b83d;--rojo:#ff6b5e}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--texto);font:17px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}.caja{max-width:720px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-right)) 56px max(16px,env(safe-area-inset-left))}
.marca{display:flex;align-items:center;gap:10px;font-weight:800;text-decoration:none;margin-bottom:22px}.marca img{width:36px;height:36px;border-radius:10px}
.migas{font-size:14px;color:var(--texto2);margin-bottom:8px}.migas a{text-decoration:none}
h1{font-size:clamp(30px,7vw,44px);line-height:1.05;letter-spacing:-.02em;margin:0 0 10px}h2{font-size:20px;margin:30px 0 10px}h3{font-size:17px;margin:0 0 4px}
.lead{color:var(--texto2);margin:0 0 22px}
.tarjeta{background:var(--sup);border:1px solid var(--linea);border-radius:20px;padding:16px 18px;margin-bottom:12px}
.texto2{color:var(--texto2);font-size:15px}.ok{color:var(--verde)}.alerta{color:var(--rojo);font-weight:700}
.mayor{display:flex;gap:16px;align-items:center}.mag{flex:none;display:grid;place-items:center;width:76px;height:76px;border-radius:20px;font-size:30px;font-weight:800;font-variant-numeric:tabular-nums;background:rgb(255 255 255/.06)}
.mag.m4{background:rgb(245 184 61/.16);color:var(--ambar)}.mag.m6{background:rgb(255 107 94/.18);color:var(--rojo)}
.sismos{list-style:none;padding:0;margin:0}.sismos li{display:flex;gap:14px;align-items:center;padding:11px 0;border-top:1px solid var(--linea)}.sismos li:first-child{border-top:0}
.sismos .mag{width:48px;height:48px;border-radius:14px;font-size:18px}.sismos .info{min-width:0;flex:1}.sismos a{text-decoration:none}.sismos .lugar{display:block;font-weight:600;overflow-wrap:anywhere}
.pasos{padding-left:1.2em}.pasos li{margin:6px 0}
.boton{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 24px;border-radius:999px;background:#fff;color:#000;font-weight:700;text-decoration:none;margin-top:8px}
details{border-top:1px solid var(--linea);padding:12px 0}details summary{cursor:pointer;font-weight:600}details p{margin:8px 0 0;color:var(--texto2)}
footer{margin-top:40px;color:var(--texto2);font-size:14px}`

// En vivo: se arma con textContent (los textos vienen de fuentes externas).
const vivo = `(function(){var API=${JSON.stringify(API)};
function $(i){return document.getElementById(i)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function hace(ms){var m=Math.round((Date.now()-ms)/60000);if(m<1)return 'recién';if(m<60)return 'hace '+m+' min';var h=Math.round(m/60);if(h<24)return 'hace '+h+(h===1?' hora':' horas');var d=Math.round(h/24);return 'hace '+d+(d===1?' día':' días')}
function clase(m){return 'mag'+(m>=6?' m6':m>=4?' m4':'')}
function hora(ms){return new Date(ms).toLocaleString('es-CL',{timeZone:'America/Santiago',weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false})}
function cargar(intento){fetch(API+'/api/riesgos').then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){
var s=(d.sismos||[]).filter(function(x){return typeof x.magnitud==='number'&&x.hora}).sort(function(a,b){return b.hora-a.hora});
var dia=s.filter(function(x){return Date.now()-x.hora<864e5});
$('resumen').textContent=dia.length?('En las últimas 24 horas el CSN registró '+dia.length+(dia.length===1?' sismo':' sismos')+' en Chile y zonas cercanas.'):'No hay sismos registrados en las últimas 24 horas.';
var m=dia.slice().sort(function(a,b){return b.magnitud-a.magnitud})[0];var caja=$('mayor');caja.textContent='';
if(m){var a=el('div',clase(m.magnitud),m.magnitud.toFixed(1));var t=el('div');t.appendChild(el('h3',null,'El más fuerte de las últimas 24 horas'));t.appendChild(el('div',null,m.lugar||'Sin lugar informado'));t.appendChild(el('div','texto2',hace(m.hora)+' · '+(m.profundidadKm!=null?m.profundidadKm+' km de profundidad':'profundidad sin dato')));caja.appendChild(a);caja.appendChild(t)}else caja.appendChild(el('p','ok','Tranquilo: ningún sismo en las últimas 24 horas.'));
var ts=(d.tsunami||[]);$('tsunami').textContent='';$('tsunami').appendChild(ts.length?el('p','alerta','Hay un aviso de tsunami vigente. Sigue las instrucciones de SENAPRED y el SHOA.'):el('p','ok','Sin alertas de tsunami vigentes.'));
var ul=$('lista');ul.textContent='';s.slice(0,25).forEach(function(x){var li=el('li');li.appendChild(el('div',clase(x.magnitud),x.magnitud.toFixed(1)));var i=el('div','info');var l=x.url&&/^https:\\/\\/www\\.sismologia\\.cl\\//.test(x.url)?el('a','lugar',x.lugar||'Sin lugar informado'):el('span','lugar',x.lugar||'Sin lugar informado');if(l.tagName==='A'){l.href=x.url;l.rel='noopener'}i.appendChild(l);i.appendChild(el('span','texto2',hora(x.hora)+' · '+hace(x.hora)+(x.profundidadKm!=null?' · '+x.profundidadKm+' km prof.':'')));li.appendChild(i);ul.appendChild(li)});
if(!s.length)ul.appendChild(el('li','texto2','No pude leer sismos ahora.'));
var p=(d.percibidos||[]).slice(0,3);if(p.length){var b=$('percibidos');b.hidden=false;var lp=$('lista-percibidos');p.forEach(function(x){lp.appendChild(el('li',null,(x.titulo||'Sismo percibido')+(x.horaSismo?' ('+x.horaSismo+')':'')))})}
$('actualizado').textContent='Actualizado '+new Date().toLocaleTimeString('es-CL',{timeZone:'America/Santiago',hour:'2-digit',minute:'2-digit',hour12:false})+' (hora de Chile).';
}).catch(function(){if(intento<2){setTimeout(function(){cargar(intento+1)},4000);return}$('resumen').textContent='No pude cargar los sismos ahora. Revisa sismologia.cl o intenta en un momento.';$('mayor').textContent='';$('lista').textContent=''})}cargar(0)})()`

const html = `<!doctype html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${titulo}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${titulo}">
<meta property="og:description" content="${desc}">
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
<nav class="migas" aria-label="Migas"><a href="/">Inicio</a> › Temblor hoy</nav>
<h1>Temblor hoy en Chile</h1>
<p class="lead">Los últimos sismos registrados por el Centro Sismológico Nacional, actualizados al abrir la página. <span id="resumen">Cargando sismos…</span></p>
<section class="tarjeta" aria-label="Sismo más fuerte"><div class="mayor" id="mayor"><p class="texto2">Revisando el CSN…</p></div></section>
<section class="tarjeta" aria-labelledby="t-tsunami"><h2 id="t-tsunami" style="margin-top:0">Tsunami</h2><div id="tsunami" class="texto2">Revisando…</div></section>
<section class="tarjeta" id="percibidos" hidden aria-labelledby="t-perc"><h2 id="t-perc" style="margin-top:0">Sismos que la gente sintió</h2><ul id="lista-percibidos" class="texto2"></ul></section>
<h2>Últimos sismos</h2>
<section class="tarjeta"><ul class="sismos" id="lista"></ul><p class="texto2" id="actualizado"></p></section>
<h2>Qué hacer durante un temblor</h2>
<ol class="pasos">
<li><b>Agáchate, cúbrete y afírmate.</b> Bajo una mesa firme o junto a un muro interior, lejos de ventanas y cosas que puedan caer.</li>
<li><b>No salgas corriendo</b> mientras se mueve: la mayoría de las lesiones son por objetos que caen.</li>
<li><b>Si estás en la costa</b> y el sismo no te deja mantenerte en pie, evacúa de inmediato a la zona de seguridad o a un lugar alto, sin esperar alertas.</li>
<li><b>Después:</b> revisa si alguien está herido, corta el gas si sientes olor, usa el teléfono solo para emergencias y avisa a tu familia con un mensaje.</li>
</ol>
<h2>Que ZUMI te avise</h2>
<p>ZUMI es un panda rojo que te cuida: te avisa cuando hay un sismo fuerte o una alerta oficial en tu comuna, y te deja ver en un mapa que tu familia está bien. ZUMI no predice terremotos (nadie puede): te avisa lo que ya pasó, rápido y claro. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a>
<p class="tarjeta"><b>¿Tienes Android?</b> Ayúdanos a llegar a Google Play: Google pide que 12 personas prueben ZUMI durante 14 días. <a href="/testers/">Quiero ser tester</a></p>
<h2>Preguntas frecuentes</h2>
${PREGUNTAS.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
<p style="margin-top:24px"><a href="/comunas/">Clima y alertas en tu comuna</a></p>
<footer>Datos: Centro Sismológico Nacional, Universidad de Chile (sismos), SHOA y SENAPRED (tsunami y sismos percibidos). En una emergencia llama al 131 (SAMU), 132 (Bomberos) o 133 (Carabineros).</footer>
</main>
<script>${vivo}</script>
</body>
</html>
`

fs.mkdirSync(path.join(destino, 'temblor-hoy'), { recursive: true })
fs.writeFileSync(path.join(destino, 'temblor-hoy', 'index.html'), html)
const mapa = path.join(destino, 'sitemap.xml')
if (fs.existsSync(mapa)) {
  const xml = fs.readFileSync(mapa, 'utf8')
  if (!xml.includes(url)) fs.writeFileSync(mapa, xml.replace('</urlset>', `<url><loc>${url}</loc></url></urlset>`))
}
console.log('Página /temblor-hoy/ lista')
