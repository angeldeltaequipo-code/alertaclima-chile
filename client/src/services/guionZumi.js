// El guion de ZUMI: TODO lo que dice por iniciativa propia, desde que abres la app hasta que la cierras.
// Este archivo solo decide QUÉ decir (frases, gesto, sonido); el director (hooks/useGuionZumi) decide
// CUÁNDO, y el narrador se encarga de que nunca se corte a sí mismo.
//
// Momentos:
//   1. Apertura      al abrir: saludo con la hora y tu nombre, el clima en una frase, un consejo, un dato de
//                    tu comuna (historia, nombre, cultura) y una pregunta
//   2. Conversación  mientras miras a ZUMI: un turno cada 20–40 s, siguiendo una ronda fija
//                    (clima → sonido → pregunta → sonido → tu lugar → ropa → sonido → pronóstico → ZUMI se
//                     recomienda → pregunta → sonido → tu lugar → dato útil → sonido → escena)
//   3. Retorno       si sales y vuelves después de un rato: te saluda y te dice si cambió el tiempo
//   4. Pestañas      la primera vez que entras a Mapa, Riesgos, Chat o Ajustes: qué puedes hacer ahí
//   5. Alerta        con alerta Amarilla o mayor solo habla de eso (y con calma)
//   6. Noche         después de las 23 h baja el ritmo, bosteza y te desea buenas noches
// Todas las frases son cortas (una idea cada una), terminan en pregunta cuando conversa, y se repiten lo
// menos posible en la misma sesión. Las frases con números se guardan en el servidor una sola vez.
import { NIVELES, alertaPrincipal } from './alertas'
import { queHacer } from './queHacer'
import { esDeDia, saludoDelMomento } from './momento'

const r = Math.round
const minus = (t) => String(t ?? '').toLowerCase()
const azar = (l) => l[Math.floor(Math.random() * l.length)]

/** Todo lo que el guion necesita saber del momento, ya masticado. */
export function contextoGuion(datos, { quien = '', hora = new Date().getHours(), animo = null, historia = [], propios = [], negocio = datos.negocio ?? {} } = {}) {
  const ahora = datos.ahora ?? null
  const horas = datos.horas ?? []
  const dias = datos.dias ?? []
  const p = datos.alertas?.alertas ? alertaPrincipal(datos.alertas.alertas) : null
  const gravedad = p ? (NIVELES[p.nivel]?.gravedad ?? 0) : 0
  const lluviaProx = horas.slice(0, 6).find((h) => (h.lluvia ?? 0) >= 0.3)
  return {
    quien,
    hora,
    animo,
    lugar: datos.comuna?.nombre ?? datos.nombreComuna ?? 'tu comuna',
    t: ahora?.temperatura != null ? r(ahora.temperatura) : null,
    sens: ahora?.sensacion != null ? r(ahora.sensacion) : null,
    cielo: minus(ahora?.texto),
    // el UV de este momento (el máximo del día no sirve de noche ni al atardecer)
    uv: ahora?.uv ?? null,
    deDia: ahora?.esDeDia ?? esDeDia(),
    rafagas: ahora?.rafagas != null ? r(ahora.rafagas) : null,
    hoy: dias[0] ?? null,
    manana: dias[1] ?? null,
    horas,
    lloviendo: (ahora?.lluvia ?? 0) >= 0.2 || /lluv|llovizna|chubasco|tormenta/.test(minus(ahora?.texto)),
    lluviaProx,
    alerta: p,
    gravedad,
    urgente: gravedad >= 2 ? p : null,
    noche: hora >= 23 || hora < 6,
    historia, // historia y cultura de la comuna (Wikipedia)
    propios, // región, altura, puesta de sol
    negocio, // { cobro, plan, precios, avisos, familia }: para que ZUMI se recomiende con datos ciertos
  }
}

// el saludo sigue la luz real (salida y puesta de sol), igual en toda la app
const saludoHora = () => saludoDelMomento()
const conNombre = (c) => (c.quien ? `, ${c.quien}` : '')
const estaCielo = (c) => (!c.cielo ? '' : /^(lluvia|llovizna|chubasco|tormenta|nieve|niebla|neblina)/.test(c.cielo) ? ` con ${c.cielo}` : ` y está ${c.cielo}`)

// ---------------------------------------------------------------- Ropa (según temperatura, lluvia, sol y viento)
export function consejoRopa(c) {
  const t = c.t
  if (t == null) return null
  if (c.lloviendo || c.lluviaProx) return 'Si sales, lleva paraguas o capa, y zapatos cerrados que no se mojen.'
  const minNoche = c.hoy?.min != null ? r(c.hoy.min) : null
  if (t >= 30) return 'Con este calor: ropa clara y liviana, gorro, y una botella de agua siempre a mano.'
  if (t >= 24) return c.uv >= 7 && c.deDia ? 'Polera liviana está perfecto. Y bloqueador, que el sol pega fuerte.' : 'Polera liviana está perfecto para hoy.'
  if (t >= 15) return minNoche != null && minNoche <= 10 ? `Ahora está rico, pero en la noche baja a ${minNoche}°: lleva un chaleco.` : 'Hoy anda bien una polera con un chaleco liviano, por si refresca.'
  if (t >= 8) return (c.rafagas ?? 0) >= 35 ? 'Chaqueta cortaviento y algo abrigado: está fresco y sopla harto.' : 'Una chaqueta y algo abrigado: está fresquito.'
  return 'Ropa bien abrigada: parka, gorro y guantes si sales.'
}

// ---------------------------------------------------------------- Comentarios del clima de ahora
function lineasClima(c) {
  const t = c.t
  if (t == null) return []
  const l = []
  if (c.animo === 'calor') {
    l.push(`Sigue el calor: ya vamos en ${t}°.`, `Uf, ${t}° en ${c.lugar}. Está para estar a la sombrita.`)
    if (c.sens != null && c.sens - t >= 2) l.push(`Hay ${t}°, pero se siente como ${c.sens}°.`)
    if (c.alerta && /calor/i.test(c.alerta.amenaza)) l.push(`Sigue la alerta preventiva por calor. ${queHacer('calor')}.`)
  } else if (c.animo === 'frio') {
    l.push(`Hace frío: ${t}°. Si sales, abrígate bien.`, `${t}° nomás. Yo ya me puse mi gorrito.`)
    if (c.sens != null && t - c.sens >= 2) l.push(`Hay ${t}°, pero con el viento se siente como ${c.sens}°.`)
  } else if (c.lloviendo) {
    l.push(`Sigue lloviendo en ${c.lugar}. Ojo con las calles mojadas.`, 'Me encanta el ruido de la lluvia. Pero ojo si tienes que salir.')
  } else if (c.animo === 'viento') {
    l.push(`Está soplando harto: ráfagas de ${c.rafagas} kilómetros por hora.`, 'Uy, cómo corre el viento. Cuidado con lo que vuela.')
  } else {
    l.push(`Ahora hay ${t}°${estaCielo(c)}.`, t >= 18 ? `Está agradable en ${c.lugar}: ${t}°.` : `Está fresquito en ${c.lugar}: ${t}°.`)
  }
  if (c.lluviaProx && !c.lloviendo) l.unshift(`Ojo: viene lluvia a las ${c.lluviaProx.hora.getHours()} horas.`)
  return l
}

// ---------------------------------------------------------------- Lo que viene (hoy más tarde, esta noche, mañana)
function lineasPronostico(c) {
  const l = []
  const h = c.hora
  const futuras = c.horas.filter((x) => x.hora?.getHours && x.hora > new Date())
  if (h < 15 && c.hoy?.max != null && c.t != null && r(c.hoy.max) - c.t >= 3) l.push(`En la tarde va a llegar a ${r(c.hoy.max)}°.`)
  if (h >= 15 && h < 22) {
    const noche = futuras.find((x) => x.hora.getHours() === 23)
    if (noche?.temperatura != null) l.push(`Esta noche baja a ${r(noche.temperatura)}°.`)
  }
  const m = c.manana
  if (m) {
    const lluvia = (m.lluvia ?? 0) >= 1 ? ', con lluvia' : ''
    l.push(`Mañana: máxima de ${r(m.max)}° y mínima de ${r(m.min)}°${lluvia}.`)
    if (c.t != null && m.max - (c.hoy?.max ?? m.max) >= 4) l.push('Mañana va a hacer más calor que hoy.')
    if (c.t != null && (c.hoy?.max ?? m.max) - m.max >= 4) l.push('Mañana refresca harto: ten a mano algo para abrigarte.')
  }
  return l
}

// ---------------------------------------------------------------- Preguntas (ZUMI pregunta y espera tu audio)
function lineasPregunta(c) {
  const h = c.hora
  const l = []
  if (c.animo === 'calor') l.push('¿Estás tomando harta agua?', '¿Tienes ventilador o algo para refrescarte en la casa?')
  if (c.animo === 'frio') l.push('¿Tienes cómo calefaccionarte bien en la casa?', '¿Te tomaste algo calentito hoy?')
  if (c.lloviendo || c.lluviaProx) l.push('¿Tienes que salir con esta lluvia?')
  if (c.manana?.lluvia >= 1) l.push('Mañana viene lluvia. ¿Tienes que salir temprano?')
  if (c.noche) l.push('¿Ya te vas a dormir?')
  else if (h < 11) l.push('¿Ya tomaste desayuno?', '¿Qué vas a hacer hoy?')
  else if (h < 15) l.push('¿Ya almorzaste?')
  else if (h < 20) l.push('¿Cómo va tu día?')
  else l.push('¿Cómo estuvo tu día?')
  l.push(
    '¿Vas a salir hoy? Dime para dónde y te digo qué ponerte.',
    '¿Tu familia vive en otra comuna? Dime cuál y te cuento cómo está allá.',
    '¿Tienes tu mochila de emergencia lista?',
    '¿Sabes qué hacer si tiembla?',
    '¿Tienes algún viaje pronto? Dime a dónde y te digo cómo estará el camino.',
  )
  return l
}

// ---------------------------------------------------------------- Datos útiles de Chile (verificables)
const DATOS = [
  'Los números de emergencia: ambulancia 131, Bomberos 132 y Carabineros 133.',
  'Si tiembla fuerte y estás en la costa, no esperes la alarma: sube a un lugar alto.',
  'En la mochila de emergencia: agua, linterna, radio a pilas, remedios y copia de tus documentos.',
  'Chile tiene unos 90 volcanes activos. Yo los vigilo por ti en Riesgos.',
  'Chile es uno de los países con más sismos del mundo. Por eso vigilo los temblores todo el día, por ti.',
  'Si quedas atrapado, golpea paredes o tubos y usa la alarma de auxilio de ZUMI: gritar cansa y gasta aire.',
  'Si tiembla, agáchate, cúbrete y afírmate. Lejos de las ventanas.',
  'Con calor extremo, cuida a los abuelitos, a las guaguas y a las mascotas.',
  'Con la estufa prendida, deja una ventana un poquito abierta.',
]

// ---------------------------------------------------------------- Tu lugar: historia, cultura y geografía de la comuna
const datoLugar = (c, d) => (d.startsWith(c.lugar) || /^(Estás|Hoy)/.test(d) ? d : `Un dato de ${c.lugar}: ${d}`)
function lineasLugar(c) {
  return [...c.historia.map((d) => datoLugar(c, d)), ...c.propios]
}

// ---------------------------------------------------------------- ZUMI se recomienda a sí mismo
// De vez en cuando (un turno de cada catorce, nunca con alerta ni de noche) ZUMI cuenta algo que sabe
// hacer y que la persona quizás no conoce, invita a la familia o, si el cobro está activo y la persona
// está en el plan gratis, presenta ZUMI+ con su precio real. Todo lo que dice es cierto en la app.
const PLATA = (n) => `$${Number(n).toLocaleString('es-CL')}`
function lineasVenta(c) {
  const n = c.negocio ?? {}
  const l = [
    '¿Sabías que te llevo a cualquier lugar? Escribe arriba del mapa una dirección o «farmacia», y te muestro el camino con el clima.',
    'Si tiembla fuerte, te digo al tiro qué hacer. Y con un botón le avisas a tu familia que estás bien.',
    'Vigilo los temblores, los volcanes y las alertas del Gobierno las veinticuatro horas, para que tú no tengas que estar pendiente.',
    'Me puedes pedir cosas con la voz: mantén apretado el botón ZUMI y dime «llévame a» y una dirección, o pregúntame si tembló.',
    'Si alguna vez quedas atrapado, en «Emergencia» hay una alarma de auxilio: tu teléfono suena fuerte para que los rescatistas te escuchen.',
    'Si alguien de tu familia tiene ZUMI y se pierde, en «Mi familia» ves dónde está, o el último lugar que compartió.',
    'Si te gusto, compárteme con tus amigos y vecinos. Mientras más vecinos me usen, mejores son los avisos del barrio.',
  ]
  if (!n.familia) l.unshift('¿Tus hijos o nietos ya me tienen? Invítalos en «Mi familia»: si pasa algo, sabrán al tiro que estás bien.')
  if (n.avisos === false) l.unshift('Si me das permiso de avisarte, te aviso de las alertas aunque tengas el teléfono guardado en el bolsillo.')
  // con el cobro activo: crear la cuenta regala 3 meses de ZUMI Familia
  if (n.cobro && !n.conCuenta && !n.yaOfrecioHoy && (n.precios?.bienvenidaDias ?? 0) > 0) {
    const meses = Math.round(n.precios.bienvenidaDias / 30)
    l.splice(1, 0, `Si creas tu cuenta en Ajustes, te regalo ${meses} meses de ZUMI Familia: conversamos todo lo que quieras y cuido a tu familia completa.`)
  }
  // el regalo de bienvenida se acaba: aviso con tiempo y con el precio real (una vez al día como máximo)
  if (n.cobro && n.regaloDias != null && n.regaloDias <= 10 && !n.yaOfrecioHoy) {
    const p = n.precios?.planes ?? {}
    const cuando = n.regaloDias <= 1 ? 'Mañana se termina' : `En ${n.regaloDias} días se termina`
    if (p.zumi?.mensual) l.unshift(`${cuando} tu regalo de ZUMI Familia. Las alertas, el SOS y tu familia siguen gratis siempre. Si quieres seguir conversando harto conmigo, ZUMI+ cuesta ${PLATA(p.zumi.mensual)} al mes.`)
  }
  // prueba gratis sin tarjeta que se acaba: aviso honesto (vuelve sola a Gratis, no se cobra nada)
  if (n.cobro && n.pruebaDias != null && n.pruebaDias <= 2 && !n.yaOfrecioHoy) {
    const p = n.precios?.planes ?? {}
    const cuando = n.pruebaDias <= 1 ? 'Mañana termina' : 'En dos días termina'
    l.unshift(`${cuando} tu prueba gratis. No se te va a cobrar nada: vuelves solo al plan Gratis, con las alertas y el SOS de siempre.${p.zumi?.mensual ? ` Si quieres seguir conversando harto conmigo, ZUMI+ cuesta ${PLATA(p.zumi.mensual)} al mes.` : ''}`)
  }
  // el plan pagado: solo si el cobro está activo, la persona está en gratis, y una vez al día como máximo
  if (n.cobro && n.plan === 'gratis' && !n.yaOfrecioHoy) {
    const p = n.precios?.planes ?? {}
    const prueba = n.pruebaDisponible && n.precios?.pruebaDias ? ` Lo puedes probar ${n.precios.pruebaDias} días gratis, sin tarjeta.` : ''
    // primero ZUMI cuenta qué sabe hacer; la oferta llega recién en la tercera recomendación
    if (p.zumi?.mensual) l.splice(2, 0, `Con ZUMI+ me puedes hacer hasta 150 preguntas al día y te aviso de hasta 5 comunas, por ejemplo donde viven tus hijos. Son ${PLATA(p.zumi.mensual)} al mes.${prueba}`)
    if (p.familia?.mensual) l.push(`Con ZUMI Familia cuido a hasta 5 personas de tu familia, cada una con sus avisos. Son ${PLATA(p.familia.mensual)} al mes para todos.`)
  }
  return l
}

// ---------------------------------------------------------------- Sonidos (sin palabras: gesto + sonido + globo)
function sonidoDelMomento(c) {
  if (c.urgente) return { sonido: null, globo: null, gesto: 'calma' }
  if (c.noche) return azar([{ sonido: 'bostezo', globo: 'Aaaah… (bosteza)', gesto: 'pensar' }, { sonido: 'tararea', globo: '♪ Mm-mm-mmm ♪', gesto: 'curioso' }])
  if (c.animo === 'calor') return azar([{ sonido: 'uf', globo: '¡Uf! (se abanica)', gesto: 'curioso' }, { sonido: 'tararea', globo: '♪ Mm-mm-mmm ♪', gesto: 'curioso' }])
  if (c.animo === 'frio') return azar([{ sonido: 'brrr', globo: '¡Brrr!', gesto: 'curioso' }, { sonido: 'tararea', globo: '♪ Mm-mm-mmm ♪', gesto: 'saludo' }])
  if (c.lloviendo || c.lluviaProx) return { sonido: 'olfatea', globo: 'Snif, snif… huele a lluvia.', gesto: 'curioso' }
  return azar([
    { sonido: 'tararea', globo: '♪ Mm-mm-mmm ♪', gesto: 'curioso' },
    { sonido: 'risa', globo: 'Jiji.', gesto: 'celebrar' },
    { sonido: 'oh', globo: '¿Oh? (mira por la ventana)', gesto: 'senalar' },
    { sonido: 'olfatea', globo: 'Snif, snif…', gesto: 'curioso' },
  ])
}

// ---------------------------------------------------------------- Escenas (películas) que calzan con el día
export function escenasDelDia(c, disponibles) {
  const llueve = c.lloviendo || c.lluviaProx || (c.manana?.lluvia ?? 0) >= 1
  const calor = c.animo === 'calor' || (c.hoy?.max ?? 0) >= 27 || (c.t ?? 0) >= 26
  // la del tiempo que hace va primero (con calor, ZUMI sale a contar cómo cuidarse del sol)
  return [...(calor ? ['calor'] : []), ...(llueve ? ['lluvia'] : []), 'hola', 'pronostico', 'mochila', 'iglesia', 'sismo'].filter((id) => disponibles[id])
}

// ================================================================ Momentos

/** 1. Al abrir la app. */
// Fechas que un chileno celebra: ZUMI las nota antes que nadie. Día de la Madre (2.º domingo de mayo),
// del Padre (3.º de junio), del Niño (2.º de agosto), Fiestas Patrias, Navidad, Año Nuevo, y tu cumpleaños.
const nDomingo = (anio, mes, n) => {
  const d = new Date(anio, mes, 1)
  const primero = (7 - d.getDay()) % 7 + 1
  return primero + 7 * (n - 1)
}
export function fechaEspecial(fecha = new Date(), { cumple = null, nombre = '' } = {}) {
  const dia = fecha.getDate()
  const mes = fecha.getMonth()
  const anio = fecha.getFullYear()
  const nom = nombre ? `, ${nombre}` : ''
  if (cumple && /^\d{2}-\d{2}$/.test(cumple) && cumple === `${String(dia).padStart(2, '0')}-${String(mes + 1).padStart(2, '0')}`) return { clave: 'cumple', frase: `¡Feliz cumpleaños${nom}! Hoy el cielo es tuyo. Que lo pases increíble.`, gesto: 'celebrar' }
  if (mes === 11 && dia === 24) return { clave: 'nochebuena', frase: `¡Feliz Nochebuena${nom}! Que la pasen lindo en familia.`, gesto: 'celebrar' }
  if (mes === 11 && dia === 25) return { clave: 'navidad', frase: `¡Feliz Navidad${nom}! Ojalá hayas amanecido con los tuyos.`, gesto: 'celebrar' }
  if (mes === 11 && dia === 31) return { clave: 'anonuevo-vispera', frase: `¡Último día del año${nom}! Si vas a ver fuegos artificiales, llega temprano y cuida a los niños.`, gesto: 'celebrar' }
  if (mes === 0 && dia === 1) return { clave: 'anonuevo', frase: `¡Feliz Año Nuevo${nom}! Aquí sigo, cuidándote el cielo un año más.`, gesto: 'celebrar' }
  if (mes === 8 && (dia === 18 || dia === 19)) return { clave: 'dieciocho', frase: `¡Felices Fiestas Patrias${nom}! Que no falte la empanada. Y si manejas, nada de alcohol.`, gesto: 'celebrar' }
  if (mes === 4 && dia === nDomingo(anio, 4, 2)) return { clave: 'madre', frase: `Hoy es el Día de la Madre${nom}. Si tienes a la tuya cerca, dale un abrazo de mi parte.`, gesto: 'corazon' }
  if (mes === 5 && dia === nDomingo(anio, 5, 3)) return { clave: 'padre', frase: `Hoy es el Día del Padre${nom}. Un buen día para llamarlo.`, gesto: 'corazon' }
  if (mes === 7 && dia === nDomingo(anio, 7, 2)) return { clave: 'nino', frase: `¡Feliz Día del Niño${nom}! Hoy se juega.`, gesto: 'celebrar' }
  return null
}

export function leerCumple() {
  try {
    return localStorage.getItem('ac:cumple')
  } catch {
    return null
  }
}

export function apertura(c) {
  if (c.urgente) {
    const q = queHacer(c.urgente.amenaza)
    return {
      frases: [`${saludoHora(c.hora)}${conNombre(c)}. Soy ZUMI y tengo un aviso importante.`, `Hay ${NIVELES[c.urgente.nivel].etiqueta} por ${minus(c.urgente.amenaza)} en ${c.lugar}.`, ...(q ? [`${q}.`] : []), 'Toca «Hablar con ZUMI» y te explico qué hacer.'],
      gesto: 'calma',
    }
  }
  const especial = fechaEspecial(new Date(), { cumple: leerCumple(), nombre: c.quien })
  const f = especial ? [especial.frase] : [`¡${saludoHora(c.hora)}${conNombre(c)}!`]
  if (c.t != null) f.push(`En ${c.lugar} hay ${c.t}°${estaCielo(c)}.`)
  if (c.alerta) {
    const q = queHacer(c.alerta.amenaza)
    // un consejo del sol («evita el sol de 11 a 17 h») no se da con el sol ya puesto
    const sirve = q && !c.noche && !(!c.deDia && /\bsol\b|bloqueador/i.test(q))
    f.push(`Hay alerta preventiva por ${minus(c.alerta.amenaza)}${sirve ? `: ${q.charAt(0).toLowerCase()}${q.slice(1)}` : ''}.`)
  } else {
    const ropa = consejoRopa(c)
    if (ropa && !c.noche) f.push(ropa)
  }
  // Desde el primer momento, algo de su lugar: historia, nombre o cultura de la comuna
  const lugar = lineasLugar(c)[0]
  if (lugar) f.push(lugar)
  f.push(c.noche ? '¿Todavía despierto? Yo sigo vigilando el cielo.' : c.hora < 12 ? '¿Cómo amaneciste?' : '¿Cómo estás?')
  return { frases: f, gesto: 'saludo', pregunta: f[f.length - 1], usadas: lugar ? [lugar] : [] }
}

/** 3. Al volver a la app después de un rato. `antes` es la temperatura de cuando te fuiste. */
export function retorno(c, antes) {
  const f = [azar(['¡Volviste!', '¡Hola de nuevo!', '¡Qué bueno verte otra vez!'])]
  if (c.t != null && antes != null && Math.abs(c.t - antes) >= 2) f.push(c.t > antes ? `Subió la temperatura: ahora hay ${c.t}°.` : `Bajó la temperatura: ahora hay ${c.t}°.`)
  else if (c.lluviaProx && !c.lloviendo) f.push(`Ojo: viene lluvia a las ${c.lluviaProx.hora.getHours()} horas.`)
  // con una alerta vigente no puede decir «todo tranquilo»
  else if (c.alerta) f.push(`Sigue vigente la alerta por ${minus(c.alerta.amenaza)}.`)
  else f.push('Todo tranquilo por aquí.')
  return { frases: f, gesto: 'saludo', sonido: 'oh' }
}

/** 4. La primera vez que entras a cada pestaña en la sesión. */
export function guiaPestana(vista, c) {
  if (vista === 'radar') return 'Este es el mapa de tu comuna. Escribe arriba a dónde vas y te llevo.'
  if (vista === 'riesgos') return c.alerta ? `Aquí vigilo sismos, volcanes y alertas. Hoy hay ${NIVELES[c.alerta.nivel].etiqueta.toLowerCase()} por ${minus(c.alerta.amenaza)}.` : 'Aquí vigilo sismos, volcanes y alertas oficiales. Hoy está todo tranquilo.'
  if (vista === 'chat') return 'Aquí conversas con tus vecinos. Sé amable, ¿ya?'
  if (vista === 'ajustes') return 'Aquí cambias la letra, mi voz y los avisos.'
  return null
}

/** Cuando ZUMI preguntó algo y no hubo respuesta: enseña cómo responderle (una vez por sesión). */
export const ensenarMicrofono = (hayMicrofono) =>
  hayMicrofono ? 'Si quieres responderme, mantén apretado el botón ZUMI de abajo y háblame, como un audio de WhatsApp.' : 'Si quieres responderme, toca «Hablar con ZUMI».'

/** El saludo del día espera tu respuesta (Bien / Preocupado): un recordatorio y, si no, se despide. */
export const insistirSaludo = () => 'Tócame «Bien» o «Preocupado» abajo. O dime «ahora no», sin problema.'
export const soltarSaludo = () => 'Bueno, te dejo tranquilo. Si me necesitas, aquí estoy.'

/** La ronda de conversación (2). */
// Las escenas se intercalan seguido (la primera, al minuto más o menos), para que ZUMI no se quede solo en su sala.
export const RONDA = ['clima', 'sonido', 'escena', 'pregunta', 'sonido', 'lugar', 'ropa', 'escena', 'sonido', 'pronostico', 'venta', 'escena', 'pregunta', 'sonido', 'lugar', 'dato', 'escena']

/**
 * El siguiente turno de la conversación. `memoria` = { paso, dichos:Set } (se modifica).
 * Devuelve { tipo, frases, gesto, sonido, globo, pregunta, escena }.
 */
export function siguienteTurno(c, memoria, { escenas = {} } = {}) {
  if (c.urgente) {
    const q = queHacer(c.urgente.amenaza)
    memoria.paso = (memoria.paso ?? 0) + 1
    if (memoria.paso % 2) return { tipo: 'sonido', ...sonidoDelMomento(c), frases: [] }
    return { tipo: 'alerta', frases: [`Sigue la ${NIVELES[c.urgente.nivel].etiqueta.toLowerCase()} por ${minus(c.urgente.amenaza)}.${q ? ` ${q}.` : ''} Estoy atento.`], gesto: 'calma' }
  }
  for (let intento = 0; intento < RONDA.length; intento++) {
    const tipo = RONDA[(memoria.paso ?? 0) % RONDA.length]
    memoria.paso = (memoria.paso ?? 0) + 1
    if (tipo === 'sonido') return { tipo, ...sonidoDelMomento(c), frases: [] }
    if (tipo === 'escena') {
      if (c.noche) continue
      const todas = escenasDelDia(c, escenas)
      let ids = todas.filter((id) => !memoria.dichos.has(`escena:${id}`))
      // ya pasaron todas: vuelven a rotar (sin repetir la última)
      if (!ids.length && todas.length > 1) {
        todas.forEach((id) => memoria.dichos.delete(`escena:${id}`))
        ids = todas.filter((id) => id !== memoria.ultimaEscena)
      }
      if (!ids.length) continue
      // la del tiempo de hoy primero; después, al azar
      const id = ids[0] === todas[0] && (todas[0] === 'calor' || todas[0] === 'lluvia') ? ids[0] : azar(ids)
      memoria.ultimaEscena = id
      memoria.dichos.add(`escena:${id}`)
      return { tipo, escena: id, frases: [] }
    }
    if (tipo === 'venta' && (c.noche || c.alerta)) continue
    const lista = tipo === 'clima' ? lineasClima(c) : tipo === 'ropa' ? [consejoRopa(c)].filter(Boolean) : tipo === 'pronostico' ? lineasPronostico(c) : tipo === 'pregunta' ? lineasPregunta(c) : tipo === 'lugar' ? lineasLugar(c) : tipo === 'venta' ? lineasVenta(c) : DATOS
    const nuevas = lista.filter((x) => !memoria.dichos.has(x))
    if (!nuevas.length) continue
    const frase = tipo === 'pregunta' || tipo === 'dato' ? azar(nuevas) : nuevas[0] // lugar y venta van en orden: lo más importante primero
    memoria.dichos.add(frase)
    const gesto = tipo === 'venta' ? 'celebrar' : tipo === 'pregunta' ? azar(['curioso', 'saludo']) : tipo === 'dato' || tipo === 'lugar' ? 'senalar' : tipo === 'clima' && c.animo === 'calor' ? 'verano' : tipo === 'clima' && c.animo === 'frio' ? 'invierno' : 'senalar'
    return { tipo, frases: [frase], gesto, pregunta: tipo === 'pregunta' ? frase : null, plan: tipo === 'venta' && /ZUMI\+|ZUMI Familia/.test(frase) }
  }
  // Se acabó lo nuevo: sigue con sonidos y gestos (ZUMI nunca se queda quieto)
  return { tipo: 'sonido', ...sonidoDelMomento(c), frases: [] }
}
