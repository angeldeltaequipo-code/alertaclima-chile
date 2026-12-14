// Página «Alertas SENAPRED hoy» para Google (/alertas-hoy/).
// El texto fijo (qué significa cada color, qué hacer) va escrito en el HTML; las alertas vigentes de
// todo Chile se cargan en vivo desde el servidor de ZUMI, que las lee de SENAPRED.
// Uso: node client/scripts/pagina-alertas.mjs _sitio   (después de paginas-comunas.mjs: reutiliza el sitemap)
import fs from 'node:fs'
import path from 'node:path'
import { ESTILO } from './estilo-paginas.mjs'

const [, , destino] = process.argv
const SITIO = 'https://zumichile.com'
const API = 'https://alertaclima-api.onrender.com'
const url = `${SITIO}/alertas-hoy/`
const titulo = 'Alertas SENAPRED hoy en Chile: vigentes ahora | ZUMI'
const desc =
  'Las alertas de SENAPRED vigentes hoy en Chile, actualizadas al abrir la página: roja, amarilla y temprana preventiva, con las regiones que cubren. Y qué significa cada una.'

const PREGUNTAS = [
  [
    '¿Qué alertas de SENAPRED hay vigentes hoy?',
    'Esta página muestra todas las alertas que SENAPRED tiene vigentes en este momento, con su nivel, la amenaza y las regiones que cubren. Se actualiza cada vez que la abres.',
  ],
  [
    '¿Qué significa la Alerta Temprana Preventiva?',
    'Es el primer nivel: hay una amenaza que se está vigilando y los organismos se preparan. No es para alarmarse, sino para estar atento a la información oficial.',
  ],
  [
    '¿Qué significa la Alerta Amarilla?',
    'La amenaza crece y podría afectar a la población. Se refuerzan los recursos de emergencia. Revisa tu plan familiar y sigue las instrucciones de las autoridades.',
  ],
  [
    '¿Qué significa la Alerta Roja?',
    'La amenaza ya está afectando o es inminente, y se movilizan todos los recursos necesarios. Sigue de inmediato las instrucciones de SENAPRED; si te piden evacuar, hazlo.',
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
        { '@type': 'ListItem', position: 2, name: 'Alertas hoy', item: url },
      ],
    },
  ],
}

const EXTRA = `.nivel{display:inline-block;padding:2px 10px;border-radius:999px;font-size:14px;font-weight:700;margin-bottom:6px}
.n-roja{background:rgb(255 107 94/.18);color:var(--rojo)}.n-amarilla{background:rgb(245 184 61/.16);color:var(--ambar)}.n-preventiva{background:rgb(61 220 132/.12);color:var(--verde)}
.alerta-item{border-top:1px solid var(--linea);padding:14px 0}.alerta-item:first-child{border-top:0;padding-top:4px}.alerta-item h3{font-size:17px;line-height:1.3}
.cuenta{display:flex;gap:10px;flex-wrap:wrap}.cuenta span{flex:1;min-width:96px;background:rgb(255 255 255/.04);border-radius:14px;padding:10px 12px;font-size:14px;color:var(--texto2)}.cuenta b{display:block;font-size:26px;color:var(--texto);font-variant-numeric:tabular-nums}`

const vivo = `(function(){var API=${JSON.stringify(API)};
function $(i){return document.getElementById(i)}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
var NOMBRE={roja:'Alerta Roja',amarilla:'Alerta Amarilla',preventiva:'Alerta Temprana Preventiva'};var ORDEN={roja:0,amarilla:1,preventiva:2};
function fecha(s){var d=new Date(s);return isNaN(d)?'':d.toLocaleString('es-CL',{timeZone:'America/Santiago',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false})}
function cargar(intento){fetch(API+'/api/alertas/chile').then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){
var a=(d.alertas||[]).slice().sort(function(x,y){return (ORDEN[x.nivel]-ORDEN[y.nivel])||(new Date(y.vigente_desde)-new Date(x.vigente_desde))});
var c={roja:0,amarilla:0,preventiva:0};a.forEach(function(x){if(c[x.nivel]!=null)c[x.nivel]++});
$('resumen').textContent=a.length?('Hay '+a.length+(a.length===1?' alerta vigente':' alertas vigentes')+' en Chile ahora mismo.'):'No hay alertas de SENAPRED vigentes en este momento.';
$('n-roja').textContent=c.roja;$('n-amarilla').textContent=c.amarilla;$('n-preventiva').textContent=c.preventiva;
var ul=$('lista');ul.textContent='';
a.forEach(function(x){var li=el('div','alerta-item');li.appendChild(el('span','nivel n-'+x.nivel,NOMBRE[x.nivel]||'Alerta'));li.appendChild(el('h3',null,x.titulo||x.amenaza||'Alerta'));
var r=(x.regiones||[]).join(', ');li.appendChild(el('div','texto2',(r?r+' · ':'')+(x.nComunas?x.nComunas+(x.nComunas===1?' comuna':' comunas')+' · ':'')+'desde '+fecha(x.vigente_desde)));
if(x.descripcion)li.appendChild(el('p','texto2',x.descripcion.length>=400?x.descripcion+'…':x.descripcion));
if(x.fuente_url&&/^https:\\/\\/senapred\\.cl\\//.test(x.fuente_url)){var l=el('a',null,'Ver en SENAPRED');l.href=x.fuente_url;l.rel='noopener';li.appendChild(l)}
ul.appendChild(li)});
if(!a.length)ul.appendChild(el('p','ok','Todo tranquilo: SENAPRED no tiene alertas vigentes.'));
$('actualizado').textContent='Actualizado '+new Date().toLocaleTimeString('es-CL',{timeZone:'America/Santiago',hour:'2-digit',minute:'2-digit',hour12:false})+' (hora de Chile).';
}).catch(function(){if(intento<2){setTimeout(function(){cargar(intento+1)},4000);return}$('resumen').textContent='No pude cargar las alertas ahora. Revisa senapred.cl o intenta en un momento.';$('lista').textContent=''})}cargar(0)})()`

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
<style>${ESTILO}${EXTRA}</style>
</head>
<body>
<main class="caja">
<a class="marca" href="/"><img src="/img/zumi-icono-64.png" alt="">ZUMI</a>
<nav class="migas" aria-label="Migas"><a href="/">Inicio</a> › Alertas hoy</nav>
<h1>Alertas SENAPRED hoy</h1>
<p class="lead">Las alertas vigentes en Chile según SENAPRED, actualizadas al abrir la página. <span id="resumen">Cargando alertas…</span></p>
<section class="tarjeta" aria-label="Alertas por nivel"><div class="cuenta"><span><b id="n-roja">–</b>Roja</span><span><b id="n-amarilla">–</b>Amarilla</span><span><b id="n-preventiva">–</b>Temprana preventiva</span></div></section>
<h2>Alertas vigentes</h2>
<section class="tarjeta"><div id="lista"><p class="texto2">Revisando SENAPRED…</p></div><p class="texto2" id="actualizado"></p></section>
<h2>Qué significa cada alerta</h2>
<ol class="pasos">
<li><b>Temprana preventiva:</b> hay una amenaza en vigilancia. Mantente informado.</li>
<li><b>Amarilla:</b> la amenaza crece y podría afectar a la población. Revisa tu plan familiar.</li>
<li><b>Roja:</b> la amenaza ya afecta o es inminente. Sigue de inmediato las instrucciones oficiales.</li>
</ol>
<h2>Que ZUMI te avise</h2>
<p>ZUMI es un panda rojo que te cuida: te avisa cuando SENAPRED declara una alerta en tu comuna, te explica qué hacer en palabras simples y te deja ver en un mapa que tu familia está bien. Gratis.</p>
<a class="boton" href="/app/">Abrir ZUMI</a>
<p class="tarjeta" style="margin-top:22px"><b>¿Tienes Android?</b> Ayúdanos a llegar a Google Play: Google pide que 12 personas prueben ZUMI durante 14 días. <a href="/testers/">Quiero ser tester</a></p>
<h2>Preguntas frecuentes</h2>
${PREGUNTAS.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
<p style="margin-top:24px"><a href="/temblor-hoy/">Temblor hoy en Chile</a> · <a href="/comunas/">Clima y alertas en tu comuna</a></p>
<footer>Fuente: Servicio Nacional de Prevención y Respuesta ante Desastres (SENAPRED). ZUMI no reemplaza la información oficial. En una emergencia llama al 131 (SAMU), 132 (Bomberos) o 133 (Carabineros).</footer>
</main>
<script>${vivo}</script>
</body>
</html>
`

fs.mkdirSync(path.join(destino, 'alertas-hoy'), { recursive: true })
fs.writeFileSync(path.join(destino, 'alertas-hoy', 'index.html'), html)
const mapa = path.join(destino, 'sitemap.xml')
if (fs.existsSync(mapa)) {
  const xml = fs.readFileSync(mapa, 'utf8')
  if (!xml.includes(url)) fs.writeFileSync(mapa, xml.replace('</urlset>', `<url><loc>${url}</loc></url></urlset>`))
}
console.log('Página /alertas-hoy/ lista')
