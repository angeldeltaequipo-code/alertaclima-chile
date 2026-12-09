// Intensidades Mercalli por comuna de los sismos percibidos, según SENAPRED.
//
// Cuando un sismo se siente, SENAPRED publica un «evento» («Sismo de menor intensidad en la Región de…»)
// con la lista de comunas y la intensidad en escala de Mercalli que reportó cada una (II, III, IV…).
// Es el dato que la gente busca después de un temblor: «¿cuánto fue en mi comuna?». Se lee de la misma
// API pública del sitio de SENAPRED que usan las alertas (senapred.js), cada pocos minutos.
import { COMUNAS, graphql, norm, sinHtml } from './senapred.js'

const CADA_MS = 2 * 60e3
const DIAS = 7

/** Texto romano → número (II…X). */
const ROMANOS = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 }
export const ESCALA_MERCALLI = {
  1: 'Casi nadie lo siente',
  2: 'Lo sienten pocas personas en reposo',
  3: 'Se siente adentro, como un camión que pasa',
  4: 'Vibran ventanas y puertas; despierta a algunos',
  5: 'Lo siente casi todo el mundo; se caen objetos pequeños',
  6: 'Cuesta caminar; se mueven muebles y caen cosas',
  7: 'Daños leves en casas bien construidas',
  8: 'Daños importantes en construcciones comunes',
  9: 'Daño general; casas desplazadas',
  10: 'Destrucción de la mayoría de las construcciones',
  11: 'Casi total destrucción',
  12: 'Destrucción total',
}

const porNombre = new Map(COMUNAS.map((c) => [c.n, c.cut]))
const nombreDe = new Map(COMUNAS.map((c) => [c.cut, c.nombre]))
// nombres que SENAPRED escribe distinto al catálogo
const ALIAS = { mehuin: '14106', 'san vicente de tagua tagua': '06117', 'alto hospicio': '01107', calera: '05502', ohiggins: '11302', paiguano: '04105', coihaique: '11101', aisen: '11201', trehuaco: '16204', 'el salvador': '03202', potrerillos: '03202', 'puerto varas': '10109' }

export function cutDeComuna(nombre) {
  const n = norm(nombre).replace(/\s+/g, ' ').trim()
  if (!n) return null
  if (porNombre.has(n)) return porNombre.get(n)
  if (ALIAS[n]) return ALIAS[n]
  // «Saavedra» ↔ «Puerto Saavedra», «Cholchol» ↔ «Chol Chol»
  const sinEspacios = n.replace(/ /g, '')
  for (const c of COMUNAS) {
    const cn = c.n.replace(/ /g, '')
    if (cn === sinEspacios || cn === `puerto${sinEspacios}` || `puerto${cn}` === sinEspacios || cn === `san${sinEspacios}`) return c.cut
  }
  return null
}

// SENAPRED a veces escribe las tildes como entidades HTML («Valpara&iacute;so») o con un salto en medio
const ENTIDADES = { aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ' }
export const textoLimpio = (contenido) =>
  sinHtml(
    String(contenido ?? '')
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&([A-Za-z]+);/g, (m, e) => ENTIDADES[e] ?? m),
  )
    .normalize('NFC')
    // guiones blandos y caracteres invisibles que SENAPRED pega al copiar («Valparaí\u00adso»)
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    // «Valparaí\nso: IV» → «Valparaíso: IV» (un salto de línea dentro de una palabra no es un salto)
    .replace(/([a-záéíóúñü])\n([a-záéíóúñü])/g, '$1$2')

/** Lee «Comuna: IV» del contenido del evento. Devuelve { cut: { nombre, mercalli } } y lo que no se reconoció. */
export function interpretarIntensidades(contenido) {
  const texto = textoLimpio(contenido)
  const comunas = {}
  const sinReconocer = []
  const re = /([A-Za-zÁÉÍÓÚÑáéíóúñü'’. -]{2,40}?)\s*:\s*\n?\s*(XII|XI|IX|X|VIII|VII|VI|V|IV|III|II|I)\b(?![A-Za-z])/g
  let m
  while ((m = re.exec(texto))) {
    const nombre = m[1].replace(/^(regi[oó]n|intensidad(es)?|comuna)\s*:?\s*/i, '').trim()
    if (!nombre || /regi[oó]n/i.test(nombre)) continue
    const grado = ROMANOS[m[2]]
    const cut = cutDeComuna(nombre)
    // el nombre sale del catálogo (SENAPRED a veces lo parte o lo escribe distinto); si es una localidad
    // («Mehuín», «El Salvador»), se muestra la localidad y entre paréntesis la comuna
    if (cut) {
      const oficial = nombreDe.get(cut)
      const localidad = ALIAS[norm(nombre)] && norm(nombre) !== norm(oficial)
      comunas[cut] = { nombre: localidad ? `${nombre.replace(/\s+/g, ' ')} (${oficial})` : oficial, mercalli: grado }
    }
    else sinReconocer.push(`${nombre}: ${m[2]}`)
  }
  return { comunas, sinReconocer }
}

/** Convierte un evento de SENAPRED en un sismo percibido (null si no es un sismo o no trae intensidades). */
export function interpretarEvento(e) {
  if (!/^sismo/i.test(String(e?.titulo ?? ''))) return null
  const { comunas, sinReconocer } = interpretarIntensidades(e.contenido)
  if (!Object.keys(comunas).length) return null
  const texto = textoLimpio(e.contenido)
  const mag = /magnitud(?: del sismo)? fue\s*(\d+(?:[.,]\d+)?)/i.exec(texto)?.[1]
  const lugar = /localizado a\s+(.+?)(?:\.|$)/im.exec(texto)?.[1]?.trim()
  const horaSismo = /a las (\d{1,2}):(\d{2}) horas/i.exec(texto)
  const publicado = Date.parse(e.fechaHora) || Date.parse(e.createdAt) || Date.now()
  const maximo = Math.max(...Object.values(comunas).map((c) => c.mercalli))
  return {
    id: `senapred-${e.id}`,
    titulo: e.titulo,
    publicado,
    horaSismo: horaSismo ? `${horaSismo[1].padStart(2, '0')}:${horaSismo[2]}` : null,
    magnitud: mag ? Number(mag.replace(',', '.')) : null,
    lugar: lugar ? lugar.replace(/\s*kms?\s*/i, ' km ').replace(/\s+/g, ' ').replace(/^(\d+) km al/i, '$1 km al') : null,
    maximo,
    comunas,
    sinReconocer,
    url: e.urlAccess ? `https://senapred.cl/evento/${e.urlAccess}` : 'https://senapred.cl/eventos',
  }
}

export async function descargarEventosSismo({ fetchFn = fetch, ahora = Date.now() } = {}) {
  const d = await graphql(
    `query ($type: String!) { eventosByDate(type: $type, sortDirection: DESC, limit: 120) { items { id titulo contenido fechaHora createdAt urlAccess isActive isDeleted parentId } } }`,
    { type: 'Evento' },
    fetchFn,
  )
  const items = (d.eventosByDate?.items ?? []).filter((e) => !e.isDeleted && ahora - Date.parse(e.fechaHora) < DIAS * 864e5)
  // SENAPRED publica el mismo sismo varias veces (primero una región, después más comunas): se queda la
  // publicación con más comunas de cada sismo (misma hora del sismo, publicadas con menos de 6 h de diferencia)
  const lista = []
  for (const e of items) {
    const s = interpretarEvento(e)
    if (!s) continue
    const mismo = lista.find((x) => x.horaSismo && x.horaSismo === s.horaSismo && Math.abs(x.publicado - s.publicado) < 6 * 3600e3)
    if (!mismo) lista.push(s)
    else if (Object.keys(s.comunas).length > Object.keys(mismo.comunas).length) lista[lista.indexOf(mismo)] = { ...s, publicado: Math.max(s.publicado, mismo.publicado) }
  }
  return lista
}

const estado = { lista: null, hasta: 0, cargando: null, error: null }
/** Sismos percibidos de los últimos días, con caché de 2 minutos; nunca lanza (lista vacía si falla). */
export async function sismosPercibidos({ fetchFn = fetch, ahora = Date.now() } = {}) {
  if (estado.lista && ahora < estado.hasta) return estado.lista
  if (estado.cargando) return estado.cargando
  estado.cargando = descargarEventosSismo({ fetchFn, ahora })
    .then((l) => {
      estado.lista = l
      estado.hasta = ahora + CADA_MS
      estado.error = null
      return l
    })
    .catch((e) => {
      estado.error = e.message
      console.error('Intensidades SENAPRED:', e.message)
      estado.hasta = ahora + 60e3
      return estado.lista ?? []
    })
    .finally(() => (estado.cargando = null))
  return estado.cargando
}
export const estadoIntensidades = () => ({ error: estado.error, total: estado.lista?.length ?? null })
