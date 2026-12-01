// Conversación natural de ZUMI: lo que una persona dice en una llamada de verdad.
// Va antes que la memoria de frases, porque en voz la gente habla corto y en contexto:
// «y mañana», «sí», «no sé», «hace frío», «voy a Viña el sábado». Aquí ZUMI entiende eso con
// los datos en vivo de la comuna y lo que se venía conversando, y siempre deja una pregunta abierta.
import { describir } from './clima'

const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const limpio = (t) => sinTildes(String(t ?? '')).replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim()
const azar = (l) => l[Math.floor(Math.random() * l.length)]
const g = (n) => `${Math.round(n)} grados`
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']

/** ¿De qué día habla? Devuelve una lista de días del pronóstico con su nombre hablado. */
export function diasPedidos(t, dias) {
  if (!dias?.length) return null
  if (/pasado manana/.test(t) && dias[2]) return [{ d: dias[2], nombre: 'pasado mañana' }]
  if (/\bmanana\b/.test(t) && !/en la manana|por la manana|esta manana/.test(t) && dias[1]) return [{ d: dias[1], nombre: 'mañana' }]
  if (/fin de semana|finde/.test(t)) {
    const fs = dias.slice(0, 7).filter((x) => [6, 0].includes(x.fecha.getDay()))
    if (fs.length) return fs.map((x) => ({ d: x, nombre: `el ${NOMBRES_DIA[x.fecha.getDay()].replace('sabado', 'sábado')}` }))
  }
  for (let i = 1; i < Math.min(dias.length, 7); i++) {
    const n = NOMBRES_DIA[dias[i].fecha.getDay()]
    if (new RegExp(`\\b${n}\\b`).test(t)) return [{ d: dias[i], nombre: `el ${n.replace('sabado', 'sábado').replace('miercoles', 'miércoles')}` }]
  }
  if (/\bhoy\b|ahora|esta tarde|esta noche/.test(t) && dias[0]) return [{ d: dias[0], nombre: 'hoy' }]
  return null
}

const CONOCIDO = (c) => describir(c).texto !== 'Sin dato'
const NIEVA = (c) => [71, 73, 75, 77, 85, 86].includes(c)
function resumenDia({ d, nombre }, lugar) {
  const cielo = d.codigo != null && CONOCIDO(d.codigo) ? describir(d.codigo).texto.toLowerCase() : null
  const agua = NIEVA(d.codigo) ? 'podría nevar' : d.lluvia >= 1 ? `con lluvia (unos ${Math.round(d.lluvia)} milímetros)` : null
  return `${mayus(nombre)} en ${lugar}: ${[cielo, agua].filter(Boolean).join(', ') || 'sin lluvia'}, máxima de ${g(d.max)} y mínima de ${g(d.min)}.`
}

// Lo que pregunta del clima (en palabras de la casa)
const TEMA = [
  ['nieve', /\bneva|nieve|nevaz/],
  ['paraguas', /paragua/],
  ['lluvia', /llov|lluvi|llueve|chubasc|aguacero|temporal/],
  ['frio', /\bfrio|helad|abrig|congel/],
  ['calor', /calor|caluroso|bochorno|sofoc/],
  ['viento', /viento|ventolera|rafaga/],
  ['clima', /\bclima\b|\btiempo\b|pronostico|como (va a estar|estara|viene|esta el dia)/],
]
const temaDe = (t) => TEMA.find(([, re]) => re.test(t))?.[0] ?? null

function responderClima(tema, t, datos) {
  const { comuna, ahora, dias, horas } = datos
  const lugar = comuna?.nombre ?? 'tu comuna'
  if (!dias?.length && !ahora) return 'Estoy cargando el pronóstico, dame un segundito y me preguntas de nuevo, ¿ya?'
  const pedidos = diasPedidos(t, dias)
  const hoy = dias?.[0]
  const lista = pedidos ?? (hoy ? [{ d: hoy, nombre: 'hoy' }] : [])
  const uno = lista[0]
  switch (tema) {
    case 'nieve': {
      const con = lista.filter((x) => NIEVA(x.d.codigo))
      if (con.length) return `Sí, ${con.map((x) => x.nombre).join(' y ')} podría nevar en ${lugar}. Abrígate harto y ojo con el hielo en la calle.`
      const minimo = Math.min(...lista.map((x) => x.d.min))
      return `No, ${uno ? uno.nombre : 'por ahora'} no se espera nieve en ${lugar}. ${minimo <= 2 ? `Eso sí, la mínima baja a ${g(minimo)}, así que puede helar.` : `La mínima será de ${g(minimo)}.`}`
    }
    case 'paraguas':
    case 'lluvia': {
      const proximas = (horas ?? []).slice(0, 12)
      if (!pedidos) {
        const primera = proximas.find((h) => (h.lluvia ?? 0) >= 0.2)
        if (primera) return `Sí, lleva paraguas: va a llover desde las ${primera.hora.getHours()}:00 en ${lugar}.`
        const man = dias?.[1]
        return `No, en las próximas horas no va a llover en ${lugar}, así que deja el paraguas tranquilo.${man && man.lluvia >= 1 ? ` Pero ojo: mañana sí se espera lluvia, unos ${Math.round(man.lluvia)} milímetros.` : ''}`
      }
      const llueve = lista.filter((x) => x.d.lluvia >= 1 || (x.d.probabilidad ?? 0) >= 60)
      if (!llueve.length) return `No, ${lista.map((x) => x.nombre).join(' ni ')} no se espera lluvia en ${lugar}. ${tema === 'paraguas' ? 'Puedes dejar el paraguas en la casa.' : CONOCIDO(uno.d.codigo) ? `Va a estar ${describir(uno.d.codigo).texto.toLowerCase()}.` : ''}`
      return `Sí, ${llueve.map((x) => `${x.nombre} se esperan unos ${Math.round(x.d.lluvia)} milímetros${x.d.probabilidad != null ? ` (${x.d.probabilidad} % de probabilidad)` : ''}`).join(', y ')} en ${lugar}. ${tema === 'paraguas' ? 'Sí, llévalo.' : 'No olvides el paraguas.'}`
    }
    case 'frio': {
      if (!pedidos && ahora) {
        const f = ahora.sensacion ?? ahora.temperatura
        return f <= 10
          ? `Sí, está helado: hay ${g(ahora.temperatura)}${Math.abs(f - ahora.temperatura) >= 3 ? ` y se sienten como ${g(f)}` : ''}. Abrígate bien.${hoy ? ` En la noche baja a ${g(hoy.min)}.` : ''}`
          : f <= 16
            ? `Está fresquito: ${g(ahora.temperatura)} ahora. Una chaqueta basta.${hoy ? ` En la noche baja a ${g(hoy.min)}.` : ''}`
            : `No mucho, ahora hay ${g(ahora.temperatura)} en ${lugar}.${hoy ? ` Eso sí, en la noche baja a ${g(hoy.min)}, así que lleva algo para abrigarte.` : ''}`
      }
      return `${mayus(uno.nombre)} la mínima en ${lugar} será de ${g(uno.d.min)}${uno.d.min <= 5 ? ': va a estar helado, abrígate harto' : uno.d.min <= 11 ? ': fresco en la mañana y la noche, lleva chaqueta' : ''}, y la máxima de ${g(uno.d.max)}.`
    }
    case 'calor': {
      if (!pedidos && ahora) return `Ahora hay ${g(ahora.temperatura)} en ${lugar}${hoy ? ` y la máxima de hoy llega a ${g(hoy.max)}` : ''}.${(hoy?.max ?? ahora.temperatura) >= 30 ? ' Va a hacer harto calor: toma agua y busca sombra al mediodía.' : (hoy?.max ?? 0) >= 25 ? ' Un día agradable, con calorcito en la tarde.' : ' No va a hacer mucho calor.'}`
      return `${mayus(uno.nombre)} la máxima en ${lugar} será de ${g(uno.d.max)}${uno.d.max >= 30 ? ': mucho calor, ojo con el sol' : uno.d.max >= 25 ? ': calorcito rico' : ': no tanto calor'}.`
    }
    case 'viento': {
      if (!pedidos && ahora) return `Ahora corre viento de ${Math.round(ahora.viento)} kilómetros por hora en ${lugar}${(ahora.rafagas ?? 0) >= 50 ? `, con ráfagas fuertes de ${Math.round(ahora.rafagas)}: cuidado con lo que esté suelto` : ahora.viento < 15 ? ', bien tranquilo' : ''}.`
      return `${mayus(uno.nombre)} el viento llegará a unos ${Math.round(uno.d.viento ?? 0)} kilómetros por hora${(uno.d.rafagas ?? 0) >= 50 ? `, con ráfagas de ${Math.round(uno.d.rafagas)}` : ''}.`
    }
    default:
      return lista.map((x) => resumenDia(x, lugar)).join(' ')
  }
}

// Respuestas cortas en una conversación
const SI = /^(si|sip|si po|claro|dale|ya|ya po|bueno|ok|okay|obvio|por favor|porfa|me parece|de una|perfecto|ya bueno)( zumi)?$/
const NO = /^(no|nop|no gracias|nada|nada mas|eso es todo|eso seria|no por ahora|todavia no)( zumi)?$/
const DUDA = /^((eh+|em+|mm+|este|bueno|a ver) ?)*(eh+|em+|mm+|no se|ni idea|no se que preguntar|que te pregunto|cualquier cosa|lo que sea|sorprendeme|no se que decir|vamos a ver|veamos|a ver)?( zumi)?$/
const Y_TU = /^(bien|muy bien|mas o menos|maso|regular|todo bien|aqui|bien bien)?\s*(y tu|y vos|y usted|tu como estas|y tu como estas)$/

function ultimaDeZumi(historial) {
  return [...(historial ?? [])].reverse().find((h) => h.rol === 'zumi')?.texto ?? ''
}
function ultimaPersonaClima(historial) {
  return [...(historial ?? [])].reverse().find((h) => h.rol === 'persona' && temaDe(limpio(h.texto)))?.texto ?? null
}

/**
 * Responde lo que es conversación (no una consulta de su memoria). Devuelve texto o null.
 * @param {(texto: string) => any} comunaPedida para entender «voy a Viña»
 */
export function responderConversacion(pregunta, datos, historial = [], { comunaPedida } = {}) {
  const t = limpio(pregunta).replace(/^(oye |hola |ya |bueno |ok )?(zumi )?/, '').trim()
  if (!t) return null
  const antes = limpio(ultimaDeZumi(historial))
  const nombre = datos.nombre ? `, ${datos.nombre}` : ''

  // «y mañana?», «¿y el sábado?», «y para el fin de semana» → sigue el tema del clima que venían hablando
  if (/^(y )?(para |el |en |pa )*(hoy|manana|pasado manana|el fin de semana|fin de semana|finde|(el )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo))$/.test(t) || /^y (para |el |en )?(manana|el fin|fin de semana|hoy|el (lunes|martes|miercoles|jueves|viernes|sabado|domingo))/.test(t)) {
    const previa = ultimaPersonaClima(historial)
    const tema = previa ? temaDe(limpio(previa)) : 'clima'
    return responderClima(tema, t, datos)
  }

  // «bien, ¿y tú?»
  if (Y_TU.test(t)) return azar([`¡Yo feliz${nombre}! Mirando el cielo por ti, como siempre. ¿Quieres que te cuente cómo viene mañana?`, '¡Bacán, con las orejas paradas y atento a todo! ¿Te cuento cómo está el clima hoy?'])

  // «sí» / «no» / «no sé»: responde a lo último que preguntó ZUMI
  if (SI.test(t) && antes) {
    if (/manana|como viene|clima|pronostico|recuerde el pronostico/.test(antes)) return responderClima('clima', /hoy/.test(antes) && !/manana/.test(antes) ? 'hoy' : 'manana', datos)
    if (/avise si se larga a llover|te avise/.test(antes)) return '¡Hecho! Si SENAPRED publica una alerta en tu comuna o hay un sismo fuerte cerca, te aviso al tiro aunque tengas el teléfono en el bolsillo, y cada vez que me abras te digo si viene lluvia. Revisa que los avisos estén activados en Ajustes.'
    if (/salir|sales temprano|para donde vas/.test(antes)) return `¡Buena! Entonces te recomiendo esto: ${responderClima('frio', 'hoy', datos)} ¿Para dónde vas?`
    if (/familia/.test(antes)) return 'Perfecto: abre «Mi familia» bajo mí, toca «Crear mi familia» e invita a los tuyos con un enlace. Cuando acepten, te aviso si hay alerta donde ellos estén.'
    if (/temblor|sismo/.test(antes)) return 'Si tiembla: agáchate, cúbrete bajo una mesa firme y afírmate. Lejos de ventanas. Si estás en la costa y es tan fuerte que no puedes estar de pie, sube a zona segura apenas termine. ¿Quieres que te diga qué llevar en la mochila de emergencia?'
    if (/mochila/.test(antes)) return 'En tu mochila: agua y comida para tres días, linterna, radio a pilas, botiquín, tus remedios, copia de documentos, algo de efectivo, cargador portátil y ropa de abrigo. ¿Algo más?'
    return azar(['¡Dale! ¿Qué quieres saber? Te puedo contar si va a llover, qué ponerte o si hay alertas.', '¡Buenísimo! Pregúntame lo que quieras: el clima de mañana, alertas o qué hacer en un sismo.'])
  }
  if (NO.test(t)) return azar([`¡Dale${nombre}! Aquí estoy cuando me necesites. Si pasa algo en tu comuna, te aviso yo.`, '¡Perfecto! Cualquier cosa, me llamas. Yo sigo mirando el cielo por ti.'])
  if (DUDA.test(t)) return azar(['Tranqui, sin apuro. ¿Te cuento cómo viene mañana?', 'Mmm… ¿y si te cuento cómo va a estar el clima mañana? ¿Te digo?', 'No te preocupes, conversemos. ¿Quieres que te diga qué ponerte hoy?'])

  // «¿qué me recomiendas?», «¿qué hago hoy?» → un consejo con el clima del día
  if (/recomiend|panorama|que (hago|puedo hacer) hoy|que hacemos|plan para hoy/.test(t)) {
    const hoy = datos.dias?.[0]
    if (!hoy) return null
    const llueve = hoy.lluvia >= 1
    return `${llueve ? 'Hoy viene lluvia, así que algo bajo techo: un museo, el cine o un tecito en la casa.' : hoy.max >= 27 ? 'Hoy está para aire libre, pero temprano o al atardecer, con agua y bloqueador.' : 'Hoy está rico para salir a caminar o a un parque.'} ${responderClima('clima', 'hoy', datos)} ¿Quieres que te diga qué ponerte?`
  }

  // «voy a Viña el sábado», «viajo a Temuco» → clima allá y la ruta
  const viaje = t.match(/\b(voy|vamos|viajo|viajamos|me voy|nos vamos|ir|viajar)( a viajar)? (a|para|pa) (.+)$/)
  if (viaje && comunaPedida) {
    const destino = viaje[4].replace(/\b(el|este|esta|manana|hoy|pasado|fin de semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|en auto|en bus|con mi familia)\b.*$/, '').trim()
    const alias = { vina: 'vina del mar', valpo: 'valparaiso', conce: 'concepcion', stgo: 'santiago', 'la sere': 'la serena', pucon: 'pucon', puerto: 'puerto montt' }
    const c = destino && (comunaPedida(`como esta el clima en ${alias[destino] ?? destino}`) ?? comunaPedida(`como esta el clima en ${destino}`))
    if (c) return { viajeA: c, t }
  }

  // Clima con palabras de la casa («hace frío», «va a nevar», «necesito paraguas», «¿y el fin de semana?»)
  const tema = temaDe(t)
  if (tema && !/\b(en|de|para) [a-z]/.test(t.replace(/\b(en|de|para) (la |el )?(manana|tarde|noche|hoy|semana|fin de semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo|casa|mi casa)\b/g, ''))) return responderClima(tema, t, datos)

  // Calidad del aire
  if (/calidad del aire|\bsmog\b|contaminacion|preemergencia|aire esta/.test(t))
    return 'La calidad del aire la ves en «El aire de hoy», en la lista de funciones bajo mí. Si hay preemergencia o mucho smog, evita hacer ejercicio fuerte al aire libre. ¿Te ayudo con algo más?'

  // Cómo agregar a la familia
  if (/(agreg|invit|sum|anad|meter|poner).*(famil|hij|mama|papa|abuel|herman|pareja|nieto)/.test(t))
    return 'Fácil: abre «Mi familia» bajo mí, toca «Crear mi familia» y comparte el enlace por WhatsApp. Cuando lo acepten en su teléfono, los ves en el mapa y te aviso si hay alerta donde estén. ¿Quieres saber algo más?'

  return null
}

/** Cuando ZUMI no sabe: corto, honesto y con una pregunta para seguir conversando (nunca un listado). */
export function noSe(nombre) {
  return azar([
    `Mmm… de eso no sé mucho todavía${nombre ? `, ${nombre}` : ''}, ¡pero estoy aprendiendo! Lo mío es el clima, los sismos y las alertas. ¿Te cuento cómo viene mañana?`,
    '¡Uf, me pillaste! Eso no lo sé. Pero sí te puedo decir si va a llover o qué ponerte. ¿Te cuento cómo viene mañana?',
    'Jaja, esa no me la sé. Pregúntame del clima, de un temblor o de las alertas, que ahí sí soy experto. ¿Te digo cómo estará mañana?',
  ])
}
