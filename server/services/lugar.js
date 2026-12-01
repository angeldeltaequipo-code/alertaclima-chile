// «Dato de tu comuna»: historia, nombre, cultura y lugares de cada comuna de Chile, sacados de
// Wikipedia en español (CC BY-SA) y recortados a frases cortas que ZUMI puede decir en voz alta.
// Se elige lo que cuenta algo (de dónde viene el nombre, cuándo se fundó, por qué es conocida, qué
// fiesta o patrimonio tiene) y se descarta lo administrativo (distritos, límites, superficie).

const BUENAS = [
  [/mapudung|aimara|quechua|significa|recibe su nombre|su nombre (proviene|viene|se debe)|toponimia|en honor/i, 5],
  [/fundad|fundó|fundación|se origin/i, 4],
  [/conocid[ao] como|apodad|capital (chilena|nacional) d|famos|célebre|tradici|fiesta|festival|patrimoni|monumento|zona típica|declarad/i, 4],
  [/atractivo|parque nacional|reserva|volcán|lago|playa|río|cerro|termas|vino|viña/i, 2],
  [/historia|antigua|colonial|jesuit|hacienda|batalla|indígena|pueblo/i, 2],
]
const MALAS = /enlace|internet archive|historial|biblioteca del congreso|indicadores comunales|wikimedia|commons|köppen|geomorfol|emisora|\bradio\b|diario|\bFM\b|baby fútbol|diversas figuras|distintos ámbitos|onomástica|distrito electoral|circunscripci|limita (al|con)|superficie|habitantes según|censo|diputad|senador|alcald|concejal|coordenadas|^véase|kil[oó]metros cuadrados|km²|provincia de [A-ZÁÉÍÓÚ]\w+ y (de )?la región|integra junto/i

// «Pichilemu (del mapudungun: pichilemu ‘bosque pequeño’) es…» → «Pichilemu, que en mapudungun significa «bosque pequeño», es…»
const LENGUA = /\s*\((?:del|en) (mapudung[uú]n|aimara|quechua|kunza|chono)[^:()]*:[^‘'"“()]*[‘'"“]([^’'"”()]+)[’'"”][^()]*\)/i
const traducirNombre = (t) => t.replace(LENGUA, (_, lengua, sig) => `, que en ${lengua.toLowerCase()} significa «${sig.trim()}»,`)
// Frases que no se entienden solas («Este edificio…», «Esta fiesta…») o que son listas («Origen aimara: …»)
const SUELTA = /^(Este|Esta|Estos|Estas|Ese|Esa|Esos|Esas|Él|Ella|Ellos|Ellas|Allí|Ahí|Aquí|Tanto|De la misma forma|Al |Sin embargo|Además|También|Desde entonces|Dicho|Dicha|El significado de este)\b/

const limpiar = (t) =>
  traducirNombre(String(t ?? ''))
    .replace(/[​‎‏]/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/\s*\((?:[^()]*\d{3,}[^()]*|en [^()]*|pronunciado[^()]*)\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Parte el texto en oraciones (sin cortar «N.°», «km.», iniciales). */
export function oraciones(texto) {
  // lo que viene desde «Referencias» o «Enlaces externos» no es contenido (son citas y links)
  const cuerpo = String(texto ?? '').split(/\n\s*(Referencias|Notas|Enlaces externos|Véase también|Bibliografía)\s*\n/)[0]
  // cada línea es un párrafo; las líneas sin punto final son títulos de sección («Historia») y se saltan
  return cuerpo
    .split(/\n+/)
    .map(limpiar)
    .filter((l) => /[.!?»]$/.test(l))
    .flatMap((l) =>
      l
        .replace(/(N\.°|Sr\.|Sra\.|Dr\.|St\.|aprox\.|etc\.)/g, (m) => m.replace('.', '§'))
        .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ«"])/)
        .map((o) => o.replace(/§/g, '.').trim()),
    )
}

/** Hasta `max` frases cortas e interesantes sobre la comuna. */
export function elegirDatos(texto, nombre, { max = 4 } = {}) {
  const base = String(nombre ?? '').split(' (')[0]
  const candidatas = []
  const vistos = new Set()
  for (const o of oraciones(texto)) {
    const palabras = o.split(' ').length
    if (palabras < 7 || palabras > 28 || MALAS.test(o) || SUELTA.test(o) || !/[.!]$/.test(o) || /:\s/.test(o)) continue
    if (/^(Historia|Toponimia|Geografía|Economía|Cultura|Turismo)\b/.test(o) && palabras < 9) continue
    let puntos = 0
    for (const [re, p] of BUENAS) if (re.test(o)) puntos += p
    if (!puntos) continue
    if (o.includes(base)) puntos += 2
    const clave = o.slice(0, 40)
    if (vistos.has(clave)) continue
    vistos.add(clave)
    candidatas.push({ o, puntos })
  }
  // «Su nombre significa…» se entiende solo si dice de quién: «El nombre de Castro significa…»
  return candidatas
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, max)
    .map((c) => c.o.replace(/^Su nombre\b/, `El nombre de ${base}`).replace(/\bque su nombre\b/, `que el nombre de ${base}`))
}

const cache = new Map() // cut → { datos, fuente, en }
const DIA = 24 * 3600e3

/** Busca la página de la comuna en Wikipedia y devuelve { datos: [frases], fuente: url }. */
export async function datosDeComuna({ cut, nombre, region }, { fetchFn = fetch } = {}) {
  const k = String(cut ?? nombre)
  const c = cache.get(k)
  if (c && Date.now() - c.en < 7 * DIA) return c
  const api = 'https://es.wikipedia.org/w/api.php'
  const ua = { 'user-agent': 'ZUMI/1.0 (https://zumichile.com; contacto@zumichile.com)' }
  const q = new URLSearchParams({ action: 'query', list: 'search', srsearch: `${nombre} comuna Chile ${region ?? ''}`.trim(), srlimit: '3', format: 'json' })
  const s = await (await fetchFn(`${api}?${q}`, { headers: ua, signal: AbortSignal.timeout(8000) })).json()
  const base = String(nombre).toLowerCase()
  const pagina = (s.query?.search ?? []).find((x) => x.title.toLowerCase().split(' (')[0] === base) ?? null
  if (!pagina) {
    const vacio = { datos: [], fuente: null, en: Date.now() }
    cache.set(k, vacio)
    return vacio
  }
  const q2 = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exsectionformat: 'plain', titles: pagina.title, format: 'json' })
  const e = await (await fetchFn(`${api}?${q2}`, { headers: ua, signal: AbortSignal.timeout(8000) })).json()
  const texto = Object.values(e.query?.pages ?? {})[0]?.extract ?? ''
  const r = { datos: elegirDatos(texto, nombre), fuente: `https://es.wikipedia.org/wiki/${encodeURIComponent(pagina.title.replace(/ /g, '_'))}`, en: Date.now() }
  cache.set(k, r)
  if (cache.size > 400) cache.delete(cache.keys().next().value)
  return r
}
