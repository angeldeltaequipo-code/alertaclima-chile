// «Cuida a ZUMI»: un juego en el que cuidar a ZUMI es prepararse de verdad para una emergencia.
// Cada misión es algo útil (un simulacro de sismo, revisar la mochila, tomar agua con calor, saber tu punto
// de encuentro) y da experiencia (XP), sube niveles y gana medallas.
//
// Reglas que no se rompen:
// - ZUMI nunca se enferma, sufre ni se muere. Si pasas días sin venir, solo tiene sueño y se alegra al verte.
// - Nada de lo que protege la vida (alertas, SOS, mapa) depende de este juego.
// - Todo se gana jugando; nada se compra.
// Se guarda solo en el teléfono (no necesita cuenta ni la base de datos).
import { leer, guardar } from './almacen.js'

const CLAVE = 'zumi:cuidado'

/** Niveles: XP necesaria para llegar a cada uno y su título. */
export const NIVELES = [
  { xp: 0, titulo: 'Cachorro' },
  { xp: 60, titulo: 'Aprendiz' },
  { xp: 150, titulo: 'Vecino atento' },
  { xp: 280, titulo: 'Explorador' },
  { xp: 450, titulo: 'Guardián' },
  { xp: 680, titulo: 'Brigadista' },
  { xp: 980, titulo: 'Líder de familia' },
  { xp: 1350, titulo: 'Héroe ZUMI' },
]

/**
 * Misiones. `cada`: 'dia' (una vez al día), 'semana' (una vez cada 7 días) o 'una' (una sola vez).
 * `clip`: el gesto de ZUMI al cumplirla. `frase`: lo que dice ZUMI.
 */
export const MISIONES = [
  { id: 'saludar', titulo: 'Saluda a ZUMI', sub: 'Tócalo y dile hola', xp: 10, energia: 10, animo: 15, cada: 'dia', clip: 'deportivo-hola', frase: '¡Hola! Qué bueno verte. Hoy nos preparamos juntos.' },
  { id: 'simulacro', titulo: 'Simulacro de sismo', sub: 'Agáchate, cúbrete y afírmate a tiempo', xp: 35, energia: 15, animo: 10, cada: 'dia', clip: 'elegante-sismo', frase: '¡Excelente! Así se hace: agáchate, cúbrete y afírmate. Cuando pase, avisa a tu familia.' },
  { id: 'quiz', titulo: 'Pregunta del día', sub: 'Una pregunta sobre cómo cuidarte', xp: 20, energia: 5, animo: 15, cada: 'dia', clip: 'urbano-asiente', frase: '¡Bien! Cada cosa que aprendes te deja más preparado.' },
  { id: 'agua', titulo: 'Toma agua con ZUMI', sub: 'Un vaso de agua para los dos', xp: 10, energia: 20, animo: 5, cada: 'dia', clip: 'deportivo-agua', frase: '¡Ah, qué rica! Tomar agua es clave, sobre todo con calor.' },
  { id: 'mochila', titulo: 'Revisa la mochila de emergencia', sub: 'Marca lo que ya tienes en casa', xp: 45, energia: 10, animo: 20, cada: 'semana', clip: 'explorador-dato', frase: '¡Mochila revisada! Si pasa algo, tú y tu familia están listos.' },
  { id: 'encuentro', titulo: 'Elige tu punto de encuentro', sub: 'Dónde se juntan si la familia se separa', xp: 40, energia: 5, animo: 20, cada: 'una', clip: 'natural-celebra', frase: 'Perfecto. Cuéntale a tu familia cuál es el punto de encuentro.' },
  { id: 'familia', titulo: 'Invita a tu familia', sub: 'Que vean en el mapa que estás bien', xp: 50, energia: 5, animo: 25, cada: 'una', clip: 'natural-celebra', frase: '¡Familia unida! Ahora se cuidan entre todos.' },
  // Misiones del clima: aparecen solo cuando el pronóstico de tu comuna lo pide
  { id: 'lluvia', titulo: 'Se viene lluvia: prepárate', sub: 'Limpia canaletas y desagües, y entra lo que pueda volarse', xp: 25, energia: 10, animo: 10, cada: 'dia', clima: 'lluvia', clip: 'urbano-lluvia', frase: '¡Bien hecho! Con canaletas limpias el agua corre y no se inunda.' },
  { id: 'frio', titulo: 'Noche helada: abrígate', sub: 'Si usas estufa, ventila un poco: el monóxido no se siente', xp: 25, energia: 10, animo: 10, cada: 'dia', clima: 'frio', clip: 'bufanda-escucha', frase: 'Abrigado y con la pieza ventilada. Así se pasa el frío seguro.' },
]

/** Lo que pide el clima de hoy en tu comuna: calor (agua vale doble), lluvia que viene o una noche helada. */
export function climaDelDia({ ahora, horas } = {}) {
  const prox = (horas ?? []).slice(0, 12)
  const max = Math.max(ahora?.temperatura ?? -99, ...prox.map((h) => h.temperatura ?? -99))
  const min = Math.min(ahora?.temperatura ?? 99, ...prox.map((h) => h.temperatura ?? 99))
  const lluvia = prox.reduce((a, h) => a + (h.lluvia ?? 0), 0)
  return { calor: max >= 28, lluvia: lluvia >= 1, frio: min <= 3, max, min }
}

/** Misiones que se muestran hoy (las del clima solo si el clima las pide). */
export const misionesDeHoy = (c = {}) => MISIONES.filter((m) => !m.clima || c[m.clima])

/** Lo que va en la mochila de emergencia (SENAPRED recomienda tenerla lista en casa). */
export const MOCHILA = [
  'Agua embotellada',
  'Comida que no se eche a perder',
  'Linterna con pilas',
  'Radio a pilas',
  'Botiquín y tus remedios',
  'Copia de documentos',
  'Batería para el celular',
  'Silbato',
]

/** Preguntas del día: cada una con una sola respuesta correcta y la explicación. */
export const PREGUNTAS = [
  { p: '¿Qué haces si empieza a temblar fuerte?', ops: ['Agacharme, cubrirme y afirmarme', 'Correr a la calle', 'Usar el ascensor'], ok: 0, por: 'Agáchate, cúbrete bajo algo firme y afírmate, lejos de ventanas.' },
  { p: '¿A qué número llamas para una ambulancia?', ops: ['131', '132', '133'], ok: 0, por: '131 es SAMU (ambulancia), 132 Bomberos y 133 Carabineros.' },
  { p: '¿A qué número llamas a Bomberos?', ops: ['133', '132', '131'], ok: 1, por: '132 es Bomberos. Las llamadas de emergencia son gratis.' },
  { p: 'Estás en la costa y el sismo no te dejó mantenerte en pie. ¿Qué haces?', ops: ['Espero la alarma', 'Evacúo a una zona alta', 'Voy a mirar el mar'], ok: 1, por: 'Si no puedes mantenerte en pie, evacúa a una zona alta sin esperar la alarma.' },
  { p: '¿Cuál es la alerta más grave de SENAPRED?', ops: ['Temprana preventiva', 'Amarilla', 'Roja'], ok: 2, por: 'La roja es la más alta: la amenaza es grave y hay que seguir las instrucciones.' },
  { p: '¿Qué NO va en la mochila de emergencia?', ops: ['Linterna con pilas', 'Una consola de videojuegos', 'Agua embotellada'], ok: 1, por: 'La mochila lleva lo que necesitas para pasar unos días: agua, comida, linterna, radio y botiquín.' },
  { p: 'Hay humo de incendio cerca. ¿Qué es mejor?', ops: ['Cerrar puertas y ventanas', 'Abrir todo para ventilar', 'Salir a mirar'], ok: 0, por: 'Cierra puertas y ventanas para que no entre el humo, y sigue las indicaciones si piden evacuar.' },
  { p: 'Durante un temblor, ¿qué conviene evitar?', ops: ['Las ventanas y lo que pueda caer', 'Las mesas firmes', 'Los muros interiores'], ok: 0, por: 'Aléjate de ventanas, estantes y cosas que puedan caer.' },
  { p: 'Después de un sismo fuerte, ¿qué revisas primero?', ops: ['Que no haya olor a gas', 'Las redes sociales', 'La tele'], ok: 0, por: 'Si sientes olor a gas, no enciendas nada, sal y avisa.' },
  { p: '¿Para qué sirve el punto de encuentro familiar?', ops: ['Para juntarse si se separan', 'Para guardar la mochila', 'Para ver el clima'], ok: 0, por: 'Si la familia se separa en una emergencia, todos saben dónde reunirse.' },
  { p: 'Viene una lluvia fuerte. ¿Qué haces antes?', ops: ['Limpio canaletas y desagües', 'Nada', 'Dejo cosas sueltas en el patio'], ok: 0, por: 'Limpia canaletas y desagües y asegura lo que el viento pueda botar.' },
  { p: 'Un río crece mucho con la lluvia. ¿Qué haces?', ops: ['Me alejo del cauce', 'Lo cruzo rápido', 'Me acerco a ver'], ok: 0, por: 'Nunca cruces un río crecido: aléjate del cauce y de las quebradas.' },
]

const DIA = 86400e3
/** Número del día en la hora del teléfono (sirve para comparar días sin depender del formato de fecha). */
const diaDe = (t) => {
  const d = new Date(t)
  return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DIA)
}
const diasEntre = (a, b) => diaDe(b) - diaDe(a)

export function estadoInicial(ahora = Date.now()) {
  return { xp: 0, energia: 70, animo: 70, racha: 0, ultimaVisita: ahora, ultimoDiaJugado: null, hechas: {}, medallas: [], quizBien: 0, encuentro: '', mochila: [] }
}

/** Lee el estado guardado y aplica el paso del tiempo: sin castigos, solo sueño (nunca baja de 40). */
export function cargar(ahora = Date.now(), guardado = leer(CLAVE, null)) {
  const e = { ...estadoInicial(ahora), ...(guardado ?? {}) }
  const dias = Math.max(0, diasEntre(e.ultimaVisita, ahora))
  if (dias > 0) {
    e.energia = Math.max(40, e.energia - 12 * dias)
    e.animo = Math.max(40, e.animo - 10 * dias)
  }
  e.volviste = dias >= 2
  e.ultimaVisita = ahora
  return e
}

export const guardarEstado = (e) => guardar(CLAVE, { ...e, volviste: undefined })

export function nivelDe(xp) {
  let i = 0
  for (let k = 0; k < NIVELES.length; k++) if (xp >= NIVELES[k].xp) i = k
  const sig = NIVELES[i + 1]
  return {
    numero: i + 1,
    titulo: NIVELES[i].titulo,
    desde: NIVELES[i].xp,
    hasta: sig?.xp ?? null,
    progreso: sig ? (xp - NIVELES[i].xp) / (sig.xp - NIVELES[i].xp) : 1,
  }
}

/** ¿Se puede hacer la misión ahora? Devuelve true o el tiempo de espera en texto. */
export function disponible(e, m, ahora = Date.now()) {
  const t = e.hechas[m.id]
  if (!t) return true
  if (m.cada === 'una') return false
  if (m.cada === 'dia') return diaDe(t) !== diaDe(ahora)
  return ahora - t >= 7 * DIA
}

export function textoEspera(e, m, ahora = Date.now()) {
  if (m.cada === 'una') return 'Lista'
  if (m.cada === 'dia') return 'Mañana otra vez'
  const dias = Math.ceil((7 * DIA - (ahora - e.hechas[m.id])) / DIA)
  return `En ${dias} ${dias === 1 ? 'día' : 'días'}`
}

export const pendientesHoy = (e, ahora = Date.now(), c = {}) => misionesDeHoy(c).filter((m) => disponible(e, m, ahora)).length

/** El cofre del día se abre al cumplir todas las misiones diarias de hoy. */
export function cofre(e, ahora = Date.now(), c = {}) {
  const diarias = misionesDeHoy(c).filter((m) => m.cada === 'dia')
  const hechas = diarias.filter((m) => !disponible(e, m, ahora)).length
  const abierto = e.cofre === diaDe(ahora)
  return { hechas, total: diarias.length, listo: hechas === diarias.length && !abierto, abierto }
}

/** Abre el cofre: XP extra y quizás una medalla. */
export function abrirCofre(e, ahora = Date.now(), c = {}) {
  if (!cofre(e, ahora, c).listo) return null
  const antes = nivelDe(e.xp)
  const xp = 30 + Math.min(30, 5 * (e.racha ?? 0)) // la racha hace el cofre más grande
  const n = { ...e, xp: e.xp + xp, cofre: diaDe(ahora), cofres: (e.cofres ?? 0) + 1, medallas: [...e.medallas] }
  const nuevas = []
  if (!n.medallas.includes('cofre')) (n.medallas.push('cofre'), nuevas.push('cofre'))
  const despues = nivelDe(n.xp)
  return { estado: n, ganado: { xp, subioNivel: despues.numero > antes.numero, nivel: despues, medallas: nuevas, mision: { clip: 'natural-celebra', frase: `¡Cofre del día! Ganaste ${xp} puntos extra.` } } }
}

const MEDALLAS = {
  'primer-simulacro': { titulo: 'Primer simulacro', icono: '🛡️' },
  'mochila-lista': { titulo: 'Mochila lista', icono: '🎒' },
  'familia-unida': { titulo: 'Familia unida', icono: '❤️' },
  'racha-3': { titulo: '3 días seguidos', icono: '🔥' },
  'racha-7': { titulo: '7 días seguidos', icono: '🏆' },
  sabelotodo: { titulo: '5 preguntas bien', icono: '🧠' },
  cofre: { titulo: 'Primer cofre', icono: '🎁' },
  semanal: { titulo: 'Desafío de la semana', icono: '⭐' },
}
export const medalla = (id) => MEDALLAS[id]
export const TODAS_LAS_MEDALLAS = Object.keys(MEDALLAS)

/**
 * Cumple una misión: suma XP, energía y ánimo, lleva la racha de días y entrega medallas.
 * Devuelve { estado, ganado: { xp, subioNivel, nivel, medallas: [...] } } o null si no estaba disponible.
 */
export function cumplir(e, id, ahora = Date.now(), extra = {}) {
  const m = MISIONES.find((x) => x.id === id)
  if (!m || !disponible(e, m, ahora)) return null
  const antes = nivelDe(e.xp)
  const xp = m.xp + (extra.bonoXp ?? 0)
  const n = { ...e, hechas: { ...e.hechas, [id]: ahora }, medallas: [...e.medallas] }
  n.xp = e.xp + xp
  n.energia = Math.min(100, e.energia + m.energia)
  n.animo = Math.min(100, e.animo + m.animo)
  // racha: días seguidos con al menos una misión
  const hoy = diaDe(ahora)
  if (e.ultimoDiaJugado !== hoy) {
    const seguido = e.ultimoDiaJugado != null && hoy - e.ultimoDiaJugado === 1
    n.racha = seguido ? e.racha + 1 : 1
    n.ultimoDiaJugado = hoy
  }
  if (id === 'quiz' && extra.acerto) n.quizBien = (e.quizBien ?? 0) + 1
  sumarDesafio(n, id, ahora)
  const nuevas = []
  const dar = (k, cond) => cond && !n.medallas.includes(k) && (n.medallas.push(k), nuevas.push(k))
  dar('primer-simulacro', id === 'simulacro')
  dar('mochila-lista', id === 'mochila' && extra.completa)
  dar('familia-unida', id === 'familia')
  dar('racha-3', n.racha >= 3)
  dar('racha-7', n.racha >= 7)
  dar('sabelotodo', n.quizBien >= 5)
  const despues = nivelDe(n.xp)
  return { estado: n, ganado: { xp, subioNivel: despues.numero > antes.numero, nivel: despues, medallas: nuevas, mision: m } }
}

/** La pregunta del día (la misma durante todo el día, distinta cada día). */
export function preguntaDelDia(ahora = Date.now()) {
  const n = diaDe(ahora)
  return PREGUNTAS[((n % PREGUNTAS.length) + PREGUNTAS.length) % PREGUNTAS.length]
}

/** Cómo está ZUMI ahora, en una palabra y su clip de espera. */
export function animoDeZumi(e) {
  const p = (e.energia + e.animo) / 2
  if (p >= 85) return { texto: 'Feliz', clip: 'casual-rie' }
  if (p >= 60) return { texto: 'Contento', clip: 'casual-respira' }
  return { texto: 'Con sueño', clip: 'elegante-bosteza' }
}

// ---------------- Desafío de la semana ----------------
// Cada semana (de lunes a domingo) un reto distinto, que se repite en ciclo. Cumplirlo da un premio grande.
export const DESAFIOS = [
  { id: 'simulacros', titulo: 'Semana del simulacro', sub: 'Haz 3 simulacros de sismo esta semana', mision: 'simulacro', meta: 3, xp: 80 },
  { id: 'agua', titulo: 'Semana del agua', sub: 'Toma agua con ZUMI 5 días esta semana', mision: 'agua', meta: 5, xp: 70 },
  { id: 'saber', titulo: 'Semana del saber', sub: 'Responde 5 preguntas del día esta semana', mision: 'quiz', meta: 5, xp: 80 },
  { id: 'compania', titulo: 'Semana de la compañía', sub: 'Saluda a ZUMI 5 días esta semana', mision: 'saludar', meta: 5, xp: 70 },
]
/** Número de la semana (empieza el lunes). */
export const semanaDe = (t) => Math.floor((diaDe(t) + 3) / 7)
export const desafioDe = (t = Date.now()) => DESAFIOS[((semanaDe(t) % DESAFIOS.length) + DESAFIOS.length) % DESAFIOS.length]

/** Cómo va el desafío de esta semana. */
export function desafio(e, ahora = Date.now()) {
  const d = desafioDe(ahora)
  const s = e.semana?.num === semanaDe(ahora) ? e.semana : { num: semanaDe(ahora), cuenta: 0, reclamado: false }
  return { ...d, cuenta: Math.min(d.meta, s.cuenta), listo: s.cuenta >= d.meta && !s.reclamado, reclamado: s.reclamado }
}

/** Suma al desafío si la misión cumplida es la de esta semana (se llama dentro de cumplir). */
function sumarDesafio(n, id, ahora) {
  const d = desafioDe(ahora)
  if (d.mision !== id) return
  const s = n.semana?.num === semanaDe(ahora) ? n.semana : { num: semanaDe(ahora), cuenta: 0, reclamado: false }
  n.semana = { ...s, cuenta: s.cuenta + 1 }
}

export function reclamarDesafio(e, ahora = Date.now()) {
  const d = desafio(e, ahora)
  if (!d.listo) return null
  const antes = nivelDe(e.xp)
  const n = { ...e, xp: e.xp + d.xp, semana: { ...e.semana, reclamado: true }, medallas: [...e.medallas] }
  const nuevas = []
  if (!n.medallas.includes('semanal')) (n.medallas.push('semanal'), nuevas.push('semanal'))
  const despues = nivelDe(n.xp)
  return { estado: n, ganado: { xp: d.xp, subioNivel: despues.numero > antes.numero, nivel: despues, medallas: nuevas, mision: { clip: 'natural-celebra', frase: `¡Cumpliste el desafío ${d.titulo}! Ganaste ${d.xp} puntos.` } } }
}
