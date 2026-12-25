// ZUMI, el narrador de la app: arma un reporte hablado con los datos del momento y lo
// lee con la voz en español del teléfono (funciona incluso sin internet). Pensado para personas
// ciegas o con baja visión, y para quien prefiere escuchar en vez de leer.
//
// La voz se puede cambiar más adelante por una voz de personaje (por ejemplo, ElevenLabs)
// sin tocar el resto: basta con reemplazar `hablar`.
import { guardar, leer } from './almacen'
import { NIVELES, alertaPrincipal } from './alertas'
import { riesgoAluvion } from './aluvion'
import { faseLunar } from './cielo'
import { direccionViento } from './clima'
import * as labios from './labios'
import {
  audioDesbloqueado,
  elementoAudio,
  guardarEnMemoria,
  guardarPendiente,
  pedirFrase,
  frasEnMemoria,
  guardarAudioFijo,
  vozDescansa,
  vozPropiaDisponible,
} from './vozZumi'
import { API_URL } from './reportes'
import { esDeDia, saludoDelMomento } from './momento'

export const NOMBRE = 'ZUMI'

const sintesis = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
export const vozDisponible = () => Boolean(sintesis())

// Preferencias de la persona
export const nombrePreferido = () => leer('zumi:nombre', '')
export const guardarNombre = (n) =>
  guardar(
    'zumi:nombre',
    String(n ?? '')
      .trim()
      .slice(0, 30),
  )
export const leerAlertasEnVoz = () => leer('zumi:alertas', true)
export const guardarLeerAlertas = (v) => guardar('zumi:alertas', Boolean(v))
export const modoNarrador = () => leer('zumi:modo', false) // lee el reporte solo al abrir la app
export const guardarModoNarrador = (v) => guardar('zumi:modo', Boolean(v))

/** Elige la mejor voz en español latino disponible en el dispositivo. */
export function elegirVoz() {
  const s = sintesis()
  if (!s) return null
  const voces = s.getVoices().filter((v) => /^es/i.test(v.lang))
  if (!voces.length) return null
  const puntaje = (v) => {
    const lang = v.lang.toLowerCase().replace('_', '-')
    let p = 0
    if (
      lang === 'es-419' ||
      lang === 'es-mx' ||
      lang === 'es-us' ||
      lang === 'es-cl' ||
      lang === 'es-co' ||
      lang === 'es-ar'
    )
      p += 10
    if (lang === 'es-es') p -= 5
    if (/google|natural|neural|premium|enhanced|mejorad/i.test(v.name)) p += 4
    if (/paulina|sabina|juan|diego|francisca|camila|soledad|valeria/i.test(v.name)) p += 2
    if (v.localService) p += 1
    return p
  }
  return voces.sort((a, b) => puntaje(b) - puntaje(a))[0]
}

/** Las voces se cargan de forma asíncrona en algunos navegadores. */
export function cuandoHayVoces() {
  const s = sintesis()
  if (!s) return Promise.resolve([])
  const v = s.getVoices()
  if (v.length) return Promise.resolve(v)
  return new Promise((ok) => {
    const t = setTimeout(() => ok(s.getVoices()), 1500)
    s.addEventListener?.(
      'voiceschanged',
      () => {
        clearTimeout(t)
        ok(s.getVoices())
      },
      { once: true },
    )
  })
}

// Pronunciación: los números y símbolos se escriben como se dicen.
/** Deja lista la voz de una frase (queda guardada en el teléfono): para calzarla con un clip de ZUMI. */
export async function prepararVoz(texto, ms = 12000, audio = null) {
  try {
    // doblaje fijo del clip (archivo de la app): no depende del servidor y siempre dura lo mismo
    if (audio && (await guardarAudioFijo(paraVoz(texto), audio))) return true
    if (!API_URL || !(await vozPropiaDisponible())) return false
    const r = await pedirFrase(paraVoz(texto), { signal: AbortSignal.timeout(ms) })
    URL.revokeObjectURL(r.url)
    return true
  } catch {
    return false
  }
}

export function paraVoz(texto) {
  return (
    texto
      .replace(/(\d+),(\d+)\s*mm/g, '$1 coma $2 milímetros')
      .replace(/(\d+)\s*mm/g, '$1 milímetros')
      .replace(/(\d+)\s*km\/h/g, '$1 kilómetros por hora')
      .replace(/(-?\d+)°/g, '$1 grados')
      .replace(/(\d+)\s*%/g, '$1 por ciento')
      .replace(/(\d{1,2}):00/g, '$1 horas')
      .replace(/(\d{1,2}):(\d{2})/g, '$1 y $2')
      .replace(/(\d+(?:,\d+)?)\s*km\b/g, '$1 kilómetros')
      .replace(/(\d+(?:,\d+)?)\s*m\b(?!\w)/g, '$1 metros')
      .replace(/\*(\d{3,5})/g, 'asterisco $1')
      .replace(/ZUMI\+/g, 'ZUMI plus')
      .replace(/\bUV\b/g, 'u ve')
      .replace(/SENAPRED/g, 'Senapred')
      .replace(/SERNAGEOMIN/g, 'Sernageomin')
      .replace(/\bCONAF\b/g, 'Conaf')
      .replace(/\bSHOA\b/g, 'Shoa')
      .replace(/\bSAMU\b/g, 'Samu')
      .replace(/\bCSN\b/g, 'Centro Sismológico')
      .replace(/[«»"]/g, '')
      // los emojis no se leen en voz alta («cara sonriente…»)
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
  )
}

const oyentes = new Set()
let estado = { hablando: false, sonando: false, frase: -1, frases: [] }
const avisar = () => {
  if (typeof window !== 'undefined')
    (window.__zumiNarrador ??= []).push({
      t: Date.now(),
      hablando: estado.hablando,
      sonando: estado.sonando,
      frase: estado.frase,
      n: estado.frases?.length ?? 0,
    }) // pruebas automáticas
  oyentes.forEach((f) => f(estado))
}
// «sonando»: la voz realmente está sonando (no mientras se prepara la frase). ZUMI solo mueve la boca entonces.
const sonar = (v) => {
  if (estado.sonando === v) return
  estado = { ...estado, sonando: v }
  avisar()
}
const empezarBoca = (...a) => {
  sonar(true)
  labios.empezar(...a)
}
const terminarBoca = () => {
  sonar(false)
  labios.terminar()
}
export function alCambiarNarrador(fn) {
  oyentes.add(fn)
  fn(estado)
  return () => oyentes.delete(fn)
}

/**
 * Lee las frases una por una (los navegadores cortan textos largos). Tono algo agudo y ritmo
 * pausado: amable, como un personaje animado.
 */
export const vozSilenciada = () => leer('zumi:silencio', false)
export const guardarVozSilenciada = (v) => guardar('zumi:silencio', Boolean(v))

// Películas de ZUMI: el escenario donde aparece (estudio, bienvenida) registra cómo reproducirlas.
// Una frase puede ser texto o { texto, pelicula }: ZUMI la «dice» actuando su película.
let reproductorPelicula = null
export function registrarPelicula(fn) {
  reproductorPelicula = fn
  return () => {
    if (reproductorPelicula === fn) reproductorPelicula = null
  }
}
let cortarPelicula = null
let detenerPelicula = null
/** El escenario avisa cómo detener la película si la persona interrumpe. */
export const alDetenerPelicula = (fn) => (detenerPelicula = fn)
const textoDe = (f) => (typeof f === 'string' ? f : (f?.texto ?? ''))

// Frase que está sonando con la voz propia (para poder cortarla)
let cortarAudio = null
function reproducirFrase(f, dicho, alSonar) {
  const a = elementoAudio()
  return new Promise((ok) => {
    let listo = false
    const fin = () => {
      if (listo) return
      listo = true
      cortarAudio = null
      a.onended = a.onerror = null
      terminarBoca()
      ok()
    }
    cortarAudio = () => {
      a.pause()
      fin()
    }
    a.onended = fin
    a.onerror = fin
    const sonar = () =>
      a
        .play()
        .then(() => {
          // el texto (globo, subtítulo, panel) cambia en el mismo instante en que la voz empieza
          alSonar?.()
          empezarBoca(dicho, {
            duracionMs: f.ms ?? a.duration * 1000,
            reloj: () => a.currentTime * 1000,
            energia: f.env,
          })
        })
    a.src = f.url
    sonar().catch((e) => {
      // iPhone todavía no deja sonar (falta un toque): la frase espera ese toque en vez de perderse.
      if (e?.name === 'NotAllowedError' && !audioDesbloqueado()) {
        guardarPendiente(() => {
          if (listo) return
          a.src = f.url
          sonar().catch(fin)
        })
        setTimeout(() => !listo && fin(), 12000)
      } else fin()
    })
  })
}

// ---- Turnos: ZUMI nunca se corta a sí mismo ----
// «ambiente»: lo que dice por iniciativa propia (saludo, comentarios, preguntas). Nunca interrumpe: si ya
//   está hablando o hay una pantalla ocupada (llamada, paseo, ruta…), no dice nada.
// «respuesta»: lo que la persona pidió (tocar un botón, preguntar). Corta lo de ambiente, pero espera a
//   que termine una alerta.
// «urgente»: alertas oficiales. Corta todo.
const RANGO = { ambiente: 0, respuesta: 1, urgente: 2 }
let enCurso = null // { prioridad, terminado, fin }
let ultimaVoz = 0
const ocupantes = new Set()
/** Una pantalla que conversa por su cuenta (llamada, paseo, ruta…) pide que ZUMI no comente encima. */
export function ocupar(nombre) {
  ocupantes.add(nombre)
  return () => ocupantes.delete(nombre)
}
export const ocupado = () => ocupantes.size > 0
/** Milisegundos desde que ZUMI dejó de hablar por última vez (0 si está hablando). */
export const msDesdeUltimaVoz = () => (estado.hablando ? 0 : Date.now() - ultimaVoz)
const esperarMs = (ms) => new Promise((ok) => setTimeout(ok, ms))

export async function hablar(frases, { silencio = vozSilenciada(), prioridad = 'respuesta', esperar = false } = {}) {
  if (!frases?.length) return false
  if (prioridad === 'ambiente' && (estado.hablando || ocupado())) return false
  // Algo más importante está sonando (una alerta): se espera el turno en vez de cortarlo
  if (estado.hablando && enCurso && RANGO[enCurso.prioridad] > RANGO[prioridad]) await enCurso.terminado
  // «esperar»: termina tu frase y después sigo (p. ej. la respuesta después del «Mmm… a ver»)
  else if (esperar && estado.hablando && enCurso) await Promise.race([enCurso.terminado, esperarMs(9000)])
  if (prioridad === 'ambiente' && (estado.hablando || ocupado())) return false
  let fin
  const mio = { prioridad, terminado: new Promise((ok) => (fin = ok)), fin: () => fin() }
  enCurso?.fin()
  enCurso = mio
  try {
    return await decir(frases, silencio)
  } finally {
    mio.fin()
    if (enCurso === mio) {
      enCurso = null
      ultimaVoz = Date.now()
    }
  }
}

let turno = 0
async function decir(frases, silencio) {
  const yo = ++turno
  // ZUMI tiene una sola voz (la del servidor). La voz del teléfono solo se usa si la app no tiene servidor.
  // ZUMI tiene UNA sola voz, la suya (del servidor). La del teléfono queda solo de respaldo para cuando
  // la suya se quedó sin cupo por hoy (ver más abajo) o la app no tiene servidor.
  const s = silencio || API_URL ? null : sintesis()
  sintesis()?.cancel()
  cortarAudio?.()
  estado = { hablando: true, frase: 0, frases }
  avisar()
  // Voz propia de ZUMI (servidor); si no está o falla, la voz del teléfono.
  // una frase con doblaje fijo ya guardado suena aunque el servidor de voz no esté
  const propia = !silencio && (frasEnMemoria(paraVoz(textoDe(frases[0]))) || (await vozPropiaDisponible()))
  if (s) await cuandoHayVoces()
  const voz = s ? elegirVoz() : null
  const pedidos = []
  const pedir = (i) =>
    (pedidos[i] ??=
      i < frases.length && !frases[i]?.pelicula
        ? pedirFrase(paraVoz(textoDe(frases[i]))).catch(() => null)
        : Promise.resolve(null))
  for (let i = 0; i < frases.length; i++) {
    if (turno !== yo) return false // se interrumpió
    // El texto de la frase aparece cuando la voz la empieza a decir, no antes (mientras se prepara el
    // audio sigue a la vista la frase anterior). La primera se muestra al tiro: ZUMI ya va a hablar.
    const mostrar = () => {
      if (turno !== yo || estado.frase === i) return
      estado = { ...estado, frase: i }
      avisar()
    }
    if (i === 0) mostrar()
    // Película: ZUMI la actúa con su voz; si no se puede (sin escenario o sin sonido), la dice normal.
    if (frases[i]?.pelicula && reproductorPelicula) {
      // ZUMI actúa la escena (video sin su audio) y la dice con SU voz de siempre, a ritmo normal:
      // el audio grabado en las películas era otra voz y sonaba lento.
      pedir(i + 1)
      const linea = paraVoz(textoDe(frases[i]))
      // «audioPropio»: la película no tiene diálogo (ruido real de un temblor): se oye tal cual
      const f = propia && !silencio && !frases[i].audioPropio ? await pedirFrase(linea).catch(() => null) : null
      if (turno !== yo) return false
      mostrar()
      const hecho = await new Promise((ok) => {
        cortarPelicula = () => ok(true)
        // sin la voz de ZUMI disponible, la película usa su propio audio (mejor que quedar mudo)
        const video = reproductorPelicula(frases[i].pelicula, { silencio: silencio || Boolean(f) })
        if (!f) return video.then(ok, () => ok(false))
        reproducirFrase(f, linea, mostrar).then(() => {
          URL.revokeObjectURL(f.url)
          ok(true)
        })
      })
      cortarPelicula = null
      if (turno !== yo) return false
      if (hecho) continue
      // No se pudo actuar: la dice con su voz de narrador
      if (propia) pedidos[i] = pedirFrase(paraVoz(textoDe(frases[i]))).catch(() => null)
    }
    if (propia) {
      pedir(i + 1) // la siguiente frase se va preparando mientras ZUMI habla
      let f = await pedir(i)
      if (turno !== yo) return false
      if (!f && !vozDescansa()) {
        // un reintento con calma (a veces la primera vez la frase tarda en generarse)
        await new Promise((ok) => setTimeout(ok, 1200))
        if (turno === yo) f = await pedirFrase(paraVoz(textoDe(frases[i]))).catch(() => null)
      }
      if (turno !== yo) return false
      if (f) {
        if (i === 0) import('./rastro').then((m) => m.rastro('voz', 'habla')).catch(() => {})
        await reproducirFrase(f, paraVoz(textoDe(frases[i])), mostrar)
        mostrar() // por si no alcanzó a sonar (error): igual avanza el texto
        URL.revokeObjectURL(f.url)
        continue
      }
      if (i === 0 && propia) import('./rastro').then((m) => m.rastro('voz', 'sin-voz')).catch(() => {})
    }
    // Sin voz (silenciado o navegador sin lectura): avanza al ritmo de lectura de los subtítulos.
    mostrar()
    // La voz de ZUMI se quedó sin cupo por hoy: antes que quedar mudo (en una conversación parece que no
    // contesta), responde con la voz del teléfono. Apenas vuelve su voz, se usa la suya otra vez.
    const sv = s ?? (!silencio && vozDescansa() ? sintesis() : null)
    if (sv && !s) await cuandoHayVoces()
    const vozTel = s ? voz : sv ? elegirVoz() : null
    if (!sv) {
      const t = textoDe(frases[i])
      const ms = Math.max(2200, t.length * 62)
      empezarBoca(t, { cps: (t.length / ms) * 1000 * 0.92 })
      await new Promise((ok) => setTimeout(ok, ms))
      terminarBoca()
      continue
    }
    await new Promise((ok) => {
      const dicho = paraVoz(textoDe(frases[i]))
      const u = new SpeechSynthesisUtterance(dicho)
      // La boca de ZUMI sigue lo que dice: arranca con la voz y se ajusta en cada palabra.
      let partio = false
      u.onstart = () => {
        partio = true
        empezarBoca(dicho, { cps: 14.5 })
      }
      // Algunas voces no avisan el inicio: se arranca igual tras un instante.
      setTimeout(() => !partio && estado.frases === frases && empezarBoca(dicho, { cps: 14.5 }), 450)
      u.onboundary = (ev) => (ev.name === 'word' || ev.name == null) && labios.sincronizar(ev.charIndex)
      if (vozTel) u.voice = vozTel
      u.lang = vozTel?.lang ?? 'es-419'
      u.pitch = 1.35
      u.rate = 0.98
      u.onend = () => (terminarBoca(), ok())
      u.onerror = () => (terminarBoca(), ok())
      sv.speak(u)
    })
  }
  if (turno === yo) {
    estado = { hablando: false, frase: -1, frases }
    avisar()
  }
  return true
}

export function callar() {
  turno++
  enCurso?.fin()
  enCurso = null
  ultimaVoz = Date.now()
  sintesis()?.cancel()
  cortarAudio?.()
  cortarPelicula?.()
  detenerPelicula?.()
  terminarBoca()
  estado = { hablando: false, frase: -1, frases: [] }
  avisar()
}

/** «y está despejado» / «con lluvia moderada»: concuerda con el estado del cielo. */
export function comoEsta(texto) {
  const t = texto.toLowerCase()
  return /^(lluvia|llovizna|chubasco|tormenta|nieve|niebla|neblina|granizo)/.test(t) ? `con ${t}` : `y está ${t}`
}

const saludoHora = () => saludoDelMomento()

/**
 * Reporte completo como «escenas»: cada frase trae la tarjeta holográfica que se muestra mientras
 * ZUMI la dice y el clip del estudio que la acompaña. Orden de importancia: primero lo que puede
 * poner en riesgo a la persona, después el clima y al final algo amable.
 */
export function escenasReporte({ nombre, comuna, ahora, horas, dias, alertas, reportes, sismos }) {
  const f = []
  const di = (texto, tarjeta = null, clip = 'pronostico') => f.push({ texto, tarjeta, clip })
  const quien = nombre ? `, ${nombre}` : ''
  di(
    `¡${saludoHora()}${quien}! Soy ${NOMBRE}, y te cuento cómo está ${comuna?.nombre ?? 'tu comuna'}.`,
    { tipo: 'saludo', comuna: comuna?.nombre },
    'cerca',
  )

  const p = alertas?.alertas ? alertaPrincipal(alertas.alertas) : null
  if (p) {
    di(
      `Atención: hay ${NIVELES[p.nivel].etiqueta} por ${p.amenaza.toLowerCase()}.`,
      { tipo: 'alerta', nivel: p.nivel, titulo: NIVELES[p.nivel].etiqueta, texto: p.amenaza },
      'alerta',
    )
    if (p.instrucciones)
      di(
        `${p.fuente_nombre ?? 'La autoridad'} indica: ${p.instrucciones}`,
        { tipo: 'alerta', nivel: p.nivel, titulo: 'Qué hacer', texto: p.fuente_nombre ?? 'Autoridad' },
        'alerta',
      )
  } else if (alertas?.tipo === 'ok') {
    di('No hay alertas oficiales en tu comuna.', { tipo: 'ok', texto: 'Sin alertas oficiales' }, 'estudio')
  }

  const s = sismos?.[0]
  if (s && s.magnitud >= 5 && Date.now() - s.hora < 6 * 3600e3) {
    di(
      `Hubo un sismo de magnitud ${s.magnitud.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${s.lugar ? (/^a \d/.test(s.lugar) ? s.lugar : `cerca de ${s.lugar}`) : ''}.`,
      { tipo: 'sismo', magnitud: s.magnitud, texto: s.lugar },
      'alerta',
    )
  }

  if (ahora) {
    di(
      `Ahora hay ${Math.round(ahora.temperatura)}° ${comoEsta(ahora.texto)}.`,
      { tipo: 'temp', valor: Math.round(ahora.temperatura), texto: ahora.texto, icono: ahora.icono },
      'estudio',
    )
    if (Math.abs(ahora.sensacion - ahora.temperatura) >= 3)
      di(
        `Pero se siente como ${Math.round(ahora.sensacion)}°.`,
        { tipo: 'temp', valor: Math.round(ahora.sensacion), texto: 'Sensación térmica', icono: ahora.icono },
        'estudio',
      )
    if (ahora.viento >= 30)
      di(
        `Hay viento fuerte, de ${Math.round(ahora.viento)} km/h${ahora.direccion != null ? ` desde el ${direccionViento(ahora.direccion)}` : ''}.`,
        { tipo: 'viento', valor: Math.round(ahora.viento), grados: ahora.direccion },
        'pronostico',
      )
  }

  const prox = horas?.slice(0, 12) ?? []
  const primera = prox.find((h) => h.lluvia >= 0.2)
  if (!prox.length);
  else if (!primera)
    di(
      'No se espera lluvia en las próximas doce horas.',
      { tipo: 'lluvia', mm: 0, barras: prox.map((h) => h.lluvia) },
      'pronostico',
    )
  else {
    const total = prox.reduce((a, h) => a + h.lluvia, 0)
    const hh = primera.hora.getHours()
    di(
      `${primera === prox[0] ? 'Está lloviendo' : `Va a llover desde las ${hh}:00`}, y se esperan unos ${Math.round(total)} mm.`,
      { tipo: 'lluvia', mm: total, barras: prox.map((h) => h.lluvia) },
      'pronostico',
    )
  }

  const r = riesgoAluvion(horas)
  if (r?.nivel === 'alto')
    di(
      'El riesgo de aluviones y desbordes es alto. Aléjate de quebradas y cauces, y no cruces ríos.',
      { tipo: 'aluvion', nivel: 'alto' },
      'alerta',
    )
  else if (r?.nivel === 'atencion')
    di(
      'Pon atención: hay riesgo de aluviones o desbordes. Revisa por dónde pasan las quebradas cerca de ti.',
      { tipo: 'aluvion', nivel: 'atencion' },
      'alerta',
    )

  const hoy = dias?.[0]
  if (hoy)
    di(
      `Hoy la máxima será de ${Math.round(hoy.max)}° y la mínima de ${Math.round(hoy.min)}°.`,
      { tipo: 'minmax', max: Math.round(hoy.max), min: Math.round(hoy.min) },
      'pronostico',
    )

  if (reportes?.length)
    di(
      `Tus vecinos hicieron ${reportes.length} ${reportes.length === 1 ? 'reporte' : 'reportes'} en la comuna. Puedes verlos en el mapa.`,
      { tipo: 'vecinos', n: reportes.length },
      'estudio',
    )

  const luna = faseLunar()
  if (ahora && !ahora.esDeDia)
    di(
      `Y si miras al cielo, hoy hay ${luna.nombre.toLowerCase()}.`,
      { tipo: 'luna', texto: luna.nombre, fraccion: luna.iluminacion },
      'cerca',
    )

  const h = new Date().getHours()
  di(
    p || r?.nivel === 'alto'
      ? 'Cuídate mucho. Estoy aquí para avisarte si algo cambia.'
      : !esDeDia() && (h >= 20 || h < 6)
        ? '¡Que descanses! Aquí estaré si me necesitas.'
        : '¡Que tengas un lindo día! Aquí estaré si me necesitas.',
    null,
    'cerca',
  )
  return f
}

/** El mismo reporte, solo el texto de cada frase. */
export const guionReporte = (datos) => escenasReporte(datos).map((e) => e.texto)

/**
 * Traje de ZUMI según el momento (como un personaje que se cambia de ropa):
 * alerta → casco de emergencia, lluvia → paraguas, frío → gorro y bufanda, sol fuerte → lentes,
 * noche despejada → casco de astronauta, y si no, audífonos de presentador.
 */
export function elegirTraje({ ahora, alertas, hoy, vista } = {}) {
  const p = alertas?.alertas ? alertaPrincipal(alertas.alertas) : null
  if (p || vista === 'riesgos') return 'casco'
  if (!ahora) return 'presentador'
  if (['lluvia', 'lluvia-fuerte', 'llovizna', 'tormenta'].includes(ahora.icono)) return 'paraguas'
  if (ahora.temperatura <= 8) return 'gorro'
  if (!ahora.esDeDia && ['despejado', 'parcial'].includes(ahora.icono)) return 'astronauta'
  if (
    ahora.esDeDia &&
    (ahora.temperatura >= 24 || (ahora.uv ?? hoy?.uv ?? 0) >= 7) &&
    ['despejado', 'parcial'].includes(ahora.icono)
  )
    return 'lentes'
  return 'presentador'
}

export const TRAJES = {
  presentador: 'Presentador',
  paraguas: 'Para la lluvia',
  gorro: 'Para el frío',
  lentes: 'Para el sol',
  astronauta: 'Astronauta',
  casco: 'Emergencias',
}

/** Lectura de una alerta oficial, para el aviso a pantalla completa. */
export function guionAlerta(alerta, comuna, nombre) {
  const f = [`${nombre ? `${nombre}, ` : ''}soy ${NOMBRE} y tengo un aviso importante.`]
  f.push(`${NIVELES[alerta.nivel].etiqueta} por ${alerta.amenaza.toLowerCase()} en ${comuna?.nombre ?? 'tu comuna'}.`)
  if (alerta.titulo) f.push(alerta.titulo)
  if (alerta.instrucciones) f.push(alerta.instrucciones)
  f.push('Sigue las indicaciones de Senapred. Si estás en peligro, llama al 133.')
  return f
}

/** Deja listas en memoria, con la voz de ZUMI, frases que tiene que poder decir al instante. */
export const prepararFrasesAlInstante = (textos) => guardarEnMemoria(textos.map((t) => paraVoz(t))).catch(() => {})
