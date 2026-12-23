// «Looks» de ZUMI: sus estilos (creados con Google Flow / Gemini). Desliza o toca las flechas para
// cambiarle la ropa; el que elijas queda guardado y ZUMI te saluda con él.
import { useEffect, useRef, useState } from 'react'
import { useMundoTactil } from '../hooks/useMundoTactil'
import { useBocaDeVideo } from '../hooks/useBocaDeVideo'
import { nombrePreferido, prepararVoz, vozSilenciada } from '../services/narrador'
import ZumiCaraViva from './ZumiCaraViva'
import { esDeDia } from '../services/momento'
import VOCES from '../data/vocesClips.json'

// Doblaje: lo que ZUMI dice en cada clip (src/data/vocesClips.json), con su voz ya grabada y calzada con
// su boca (public/zumi/looks/voces, hecho por scripts/voces-clips.py). `desde` es el instante del video
// en que abre la boca; ahí entra la voz.
// Saludos grabados diciendo un nombre: [clip, ms en que abre la boca]. Si te llamas así, ZUMI usa TU toma
// (la boca dice exactamente tu nombre); con otro nombre usa una cualquiera, que calza parecido.
const COMO = ' ¿Cómo estás?'
const SALUDOS_NOMBRE = {
  ignacia: ['deportivo-hola-ignacia', 3950],
  ignacio: ['deportivo-hola-ignacio', 1150],
  daniel: ['deportivo-hola-daniel', 1700],
  daniela: ['deportivo-hola-daniela', 1300],
  juanita: ['deportivo-hola-juanita', 800],
  carlos: ['deportivo-hola-carlos', 800],
  karla: ['deportivo-hola-karla', 1300],
  carla: ['deportivo-hola-karla', 1300],
  // en esta sigue conversando después del saludo: lleva una frase más
  juan: ['deportivo-hola-juan', 1300, ' ¿Cómo estás? Qué bueno verte.'],
  // tanda del 21-dic: en estas dice «Hola, …, ¿cómo estás?» (nombre de cada toma sacado de su audio original)
  trinidad: ['deportivo-hola-trinidad', 3400, COMO],
  maximiliano: ['deportivo-hola-maximiliano', 4700, COMO],
  maria: ['deportivo-hola-maria', 3100, COMO],
  francisco: ['deportivo-hola-francisco', 4400, COMO],
  jose: ['deportivo-hola-jose', 2000, COMO],
  constanza: ['deportivo-hola-constanza', 2900, COMO],
  nicolas: ['deportivo-hola-nicolas', 2800, COMO],
  camila: ['deportivo-hola-camila', 4900, COMO],
  benjamin: ['deportivo-hola-benjamin', 4900, COMO],
  martina: ['deportivo-hola-martina', 4200, COMO],
  florencia: ['deportivo-hola-florencia', 3800, COMO],
  agustin: ['deportivo-hola-agustin', 3000, COMO],
  // las tres tomas del saludo sin nombre se grabaron diciendo estos
  oscar: ['deportivo-hola-a', 4600, COMO],
  julieta: ['deportivo-hola-b', 4600, COMO],
  emilia: ['deportivo-hola-c', 4900, COMO],
}
function saludoConNombre(nombre) {
  const k = nombre.trim().split(/\s+/)[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const todos = Object.values(SALUDOS_NOMBRE)
  return SALUDOS_NOMBRE[k] ?? todos[Math.floor(Math.random() * todos.length)]
}
// Historias: conversaciones con ZUMI. Hace una pregunta (clip), la persona toca una respuesta y se
// reproduce el clip que corresponde. Por look y momento del día (las tomas son de esa sala y esa luz).
const HISTORIAS = {
  invierno: {
    noche: {
      alAbrir: true, // empieza sola al llegar al look (en vez del saludo)
      pregunta: 'historia1-pregunta',
      opciones: [
        { texto: 'Bien', clip: 'historia1-bien' },
        { texto: 'Más o menos', clip: 'historia1-masomenos' },
        { texto: 'Mal', clip: 'historia1-mal' },
      ],
    },
  },
  // Deportivo saluda primero (por tu nombre); su conversación empieza al tocarlo
  deportivo: {
    noche: {
      pregunta: 'historia2-pregunta',
      opciones: [
        { texto: 'Sí', clip: 'historia2-si' },
        { texto: 'No', clip: 'historia2-no' },
        { texto: 'No sé', clip: 'historia2-nose' },
      ],
    },
  },
}
const BASE_VOCES = `${import.meta.env.BASE_URL}zumi/looks/voces/`
function linea(clave) {
  const v = VOCES[clave]
  if (!v) return { clip: clave }
  return {
    clip: v.clip ?? clave,
    frase: v.partes.map((p) => p.t).join(' '),
    desde: Math.round(v.partes[0].ini * 1000),
    audio: `${BASE_VOCES}${clave.replace('@', '--')}.mp3`,
  }
}

// videos: momentos en que ZUMI se mueve (cada tanto, solo); toque: lo que hace cuando lo tocas.
// De día y de noche pueden ser distintos (la ventana de la sala cambia).
export const LOOKS = [
  // Clips de look: los gestos sueltos no hablan. Los clips donde ZUMI conversa se usan como «habla»: el
  // tramo hablando corre mientras suena su voz y su boca sigue a la voz (useBocaDeVideo, bocas.json).
  // saludo: la única excepción a «no habla»: en el clip ZUMI dice exactamente esa frase, y la app la
  // dice con su voz de verdad (la del servidor) en el momento en que mueve la boca (`desde`, en ms).
  {
    id: 'invierno',
    habla: {
      dia: { clip: 'mezclilla-dia-habla', desde: 0.3, hasta: 3.9 },
      noche: { clip: 'mezclilla-buenas-noches', desde: 0.3, hasta: 3.5 },
    },
    nombre: 'Mezclilla',
    // de noche, cada tanto se le ve cocinando ramen (toma ancha: la cámara lo sigue, ver PANEOS)
    videos: { noche: ['mezclilla-ramen'] },
    // de noche pregunta qué vas a comer… y un rato después se le ve cocinando su ramen (SIGUE)
    // …y otras noches está de asado con sus amigos en la cancha
    // de día sale a caminar por el campo
    dichosDia: [linea('mezclilla-campo')],
    // (una noche cocina, la otra hace asado: no las dos el mismo día)
    dichosNoche: [linea(new Date().getDate() % 2 ? 'mezclilla-comer' : 'mezclilla-asado')],
    fotoDia: 'mezclilla-dia',
    saludo: { dia: linea('mezclilla-dia-habla'), noche: linea('mezclilla-buenas-noches') },
  },
  // Clips «respira» y «asiente»: ZUMI respira, parpadea y mira a la cámara (4 s); empiezan y terminan en
  // la misma pose que la foto del look, así el cambio no se nota. Estos looks tienen una sola foto (la de
  // la sala de noche), por eso sus clips valen de día y de noche.
  { id: 'lector', nombre: 'Lector', fotoDia: 'lector-dia' },
  {
    id: 'elegante',
    fotoDia: 'elegante-dia',
    nombre: 'Elegante',
    videos: { dia: ['elegante-respira'], noche: ['elegante-respira'] },
    dichosNoche: [linea('elegante-bosteza')],
    // habla con boca de verdad: el tramo hablando de su clip, sincronizado con su voz (cualquier frase)
    habla: { clip: 'elegante-hola', desde: 1.5, hasta: 3.4 },
    // se presenta con el clip de Angel (horizontal: la foto se acomoda al encuadre del video)
    saludo: { dia: linea('elegante-hola'), noche: linea('elegante-hola') },
    // solo con un sismo de verdad cerca (lo avisa la app), nunca al azar
    especiales: { sismo: linea('elegante-sismo') },
  },
  {
    id: 'urbano',
    fotoDia: 'urbano-dia',
    habla: { clip: 'urbano-lluvia', desde: 0.9, hasta: 2.4 },
    nombre: 'Urbano',
    videos: { dia: ['urbano-asiente'], noche: ['urbano-asiente'] },
    // cuando el pronóstico trae lluvia pronto
    especiales: { lluvia: linea('urbano-lluvia') },
  },
  {
    id: 'campamento',
    nombre: 'Campamento',
    videos: {
      noche: ['campamento-escucha', 'campamento-escucha2'],
      dia: ['campamento-escucha', 'campamento-escucha2'],
    },
    toque: 'campamento-rie',
    habla: [
      { clip: 'campamento-fuego-piedras', desde: 0.3, hasta: 7.6 },
      { clip: 'campamento-hola', desde: 1.6, hasta: 3.6 },
    ],
    saludo: { dia: linea('campamento-hola'), noche: linea('campamento-hola') },
    dichos: [linea('campamento-apaga-fuego'), linea('campamento-fuego-piedras')],
    especiales: { adios: linea('campamento-adios') },
  },
  {
    id: 'explorador',
    habla: { clip: 'explorador-dato', desde: 0.3, hasta: 4.0 },
    nombre: 'Explorador',
    dichos: [linea('explorador-dato')],
  },
  {
    id: 'montana',
    habla: { clip: 'montana-universo', desde: 0.1, hasta: 2.8 },
    nombre: 'Montaña',
    dichos: [linea('montana-universo')],
  },
  // (Los looks «Natural» y «Bufanda», donde ZUMI salía sin ropa, se quitaron a pedido de Angel.)
  { id: 'impermeable', nombre: 'Impermeable', videos: { dia: ['impermeable-lluvia'], noche: ['impermeable-lluvia'] } },
  {
    id: 'deportivo',
    fotoDia: 'deportivo-dia',
    nombre: 'Deportivo',
    // de noche, cada tanto se le ve comiendo humitas (sin hablar: está comiendo)
    // …o caminando por la casa hacia ti (la cámara lo sigue)
    videos: { noche: ['deportivo-humitas', 'deportivo-camina', 'deportivo-mochila'] },
    // al tocarlo, celebra con confeti
    toque: 'deportivo-celebra',
    habla: { clip: 'deportivo-hola', desde: 1.0, hasta: 3.3 },
    // se presenta al elegirlo (clip de Angel, 15-dic: dice «Hola, vamos a conocernos. Yo soy ZUMI»)
    // De noche saluda por tu nombre: entra caminando, levanta la mano y dice «¡Hola, …!» (el clip se grabó
    // diciendo «Hola, Ignacia»; con otro nombre la boca calza casi igual). Sin nombre guardado, el saludo de siempre.
    saludo: {
      dia: linea('deportivo-hola'),
      get noche() {
        const n = nombrePreferido()
        // sin nombre guardado: una de sus tres tomas saludando («¡Hola! ¿Cómo estás?»)
        if (!n) return linea(`deportivo-hola-${'abc'[Math.floor(Math.random() * 3)]}`)
        const [clip, desde, mas = ''] = saludoConNombre(n)
        return { clip, frase: `¡Hola, ${n}!${mas}`, desde }
      },
    },
    // te recuerda tomar agua: al tocarlo o de vez en cuando, y siempre que hace calor
    dichos: [linea('deportivo-agua')],
    // de noche, a veces da un consejo mirando a cámara
    dichosNoche: [linea('deportivo-consejo'), linea('deportivo-escucha'), linea('deportivo-piensa')],
    // sismo: solo con un sismo de verdad cerca (lo avisa la app). Se mete bajo la mesa y lo dice.
    especiales: { calor: linea('deportivo-agua@calor'), sismo: linea('deportivo-sismo') },
  },
]
const RUTA = `${import.meta.env.BASE_URL}zumi/looks/`
// Clips de la sala con versión de día (la ventana con cielo de día en vez de la luna): de día se usan esos,
// así ZUMI no aparece de noche a las 3 de la tarde.
const CLIPS_DIA = new Set([
  'deportivo-hola',
  'deportivo-agua',
  'elegante-respira',
  'elegante-sismo',
  'elegante-hola',
  'urbano-asiente',
  'urbano-lluvia',
])
// Clips grabados en horizontal (1280×720): ZUMI sale del mismo tamaño que en su foto, pero en otro encuadre.
// Medido con la foto: punto del video = punto de la foto × s + (dx, dy). Al empezar el clip, la foto se mueve
// y escala hasta que ZUMI queda justo donde estará en el video (en cualquier pantalla), y el clip entra encima.
const DE_CERCA = {
  'elegante-hola': { s: 0.96, dx: 292, dy: -220 },
  'campamento-hola': { s: 0.96, dx: 296, dy: -251 },
}
// Tomas anchas (1280×720) vistas en pantalla vertical: solo cabe una franja, así que la cámara hace un
// paneo siguiendo la acción. Cada punto: [avance del clip 0-1, posición horizontal del encuadre en %].
// Continuidad: después de un clip viene otro que cuenta lo que sigue (pregunta qué vas a comer → cocina).
const SIGUE = {
  'mezclilla-comer': 'mezclilla-ramen',
  // después del sismo sale de la mesa y recuerda avisar a la familia
  'deportivo-sismo': 'deportivo-sismo-despues',
}
const PANEOS = {
  'mezclilla-asado': [
    [0, 22], // parte mostrando a los amigos en la cancha
    [0.45, 48], // llega a ZUMI y la parrilla
    [1, 50],
  ],
  'mezclilla-campo': [
    [0, 47], // lo sigue mientras camina hacia la cámara
    [1, 56],
  ],
  'deportivo-camina': [
    [0, 15], // parte al fondo de la sala, a la izquierda
    [0.5, 38],
    [1, 50], // termina de frente, cerca de la cámara
  ],
  'deportivo-sismo': [
    [0, 57], // de pie cuando empieza a temblar
    [0.35, 43], // lo sigue mientras gatea hacia la mesa
    [0.5, 50], // bajo la mesa, de frente
    [1, 50],
  ],
  'deportivo-sismo-despues': [
    [0, 35], // sale de debajo de la mesa
    [0.2, 58], // se para
    [0.3, 50],
    [0.5, 38], // busca el teléfono en el escritorio
    [0.65, 50], // llama, de frente
    [1, 50],
  ],
  'deportivo-hola-a': [
    [0, 57],
    [0.5, 50],
    [1, 50],
  ],
  'deportivo-mochila': [
    [0, 55],
    [1, 55],
  ],
  'mezclilla-ramen': [
    [0, 44], // parte en la olla y los fideos
    [0.4, 59], // sigue a ZUMI hasta su plato
    [1, 59],
  ],
}
const FOTO = [720, 1291]
const VIDEO_ANCHO = [1280, 720]
// transformación de la capa de la foto para calzar con el video (object-cover, posición 50% 38% en ambos)
function calceConVideo(caja, m) {
  if (!caja || !m) return null
  const { width: W, height: H } = caja.getBoundingClientRect()
  if (!W || !H) return null
  const sp = Math.max(W / FOTO[0], H / FOTO[1])
  const sv = Math.max(W / VIDEO_ANCHO[0], H / VIDEO_ANCHO[1])
  const opx = (W - FOTO[0] * sp) * 0.5
  const opy = (H - FOTO[1] * sp) * 0.38
  const ovx = (W - VIDEO_ANCHO[0] * sv) * 0.5
  const ovy = (H - VIDEO_ANCHO[1] * sv) * 0.38
  const k = (m.s * sv) / sp
  return `translate(${ovx + m.dx * sv - k * opx}px, ${ovy + m.dy * sv - k * opy}px) scale(${k})`
}
const K = 'ac:zumi-look'

export function lookGuardado() {
  try {
    return localStorage.getItem(K)
  } catch {
    return null
  }
}

export default function ZumiLooks({ onTocar, hablando = false, modo = null, lookId = null, onCambiar, onDecir }) {
  const [i, setI] = useState(() => {
    try {
      const g = localStorage.getItem(K)
      const v = g === 'casual' ? 'deportivo' : g // Casual era el mismo look que Deportivo: quedó uno solo
      return Math.max(
        0,
        LOOKS.findIndex((l) => l.id === v),
      )
    } catch {
      return 0
    }
  })
  const [dicho, setDicho] = useState(null)
  const [viva, setViva] = useState(false) // la foto del look está animada en tiempo real (WebGL)
  useEffect(() => {
    if (!lookId) return
    const n = LOOKS.findIndex((x) => x.id === lookId)
    if (n >= 0 && n !== i) {
      setI(n)
      setDicho(`¿Te gusta mi look ${LOOKS[n].nombre.toLowerCase()}?`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookId])
  const [clip, setClip] = useState(null) // video que se está viendo encima de la foto
  const [dia, setDia] = useState(() => esDeDia())
  const archivo = (n) => `${RUTA}videos/${dia && CLIPS_DIA.has(n) ? `${n}-dia` : n}.mp4`
  const hablandoRef = useRef(hablando)
  hablandoRef.current = hablando
  // Si la app queda abierta al salir o ponerse el sol, el look cambia a día o noche junto con el resto de
  // la app (solo cuando ZUMI no está hablando, para no cambiar la imagen a mitad de una frase).
  useEffect(() => {
    const id = setInterval(() => {
      if (!hablandoRef.current) setDia(esDeDia())
    }, 60_000)
    return () => clearInterval(id)
  }, [])
  const clipConVoz = useRef(false) // el clip de saludo sí va con su voz: no se corta al hablar
  // si empieza a hablar, el clip suelto se corta para que no hable encima del video
  useEffect(() => {
    if (hablando && !clipConVoz.current) setClip(null)
  }, [hablando])
  const video = useRef(null)
  const caja = useRef(null)
  const mundo = useRef(null)
  const lk = LOOKS[i]
  const lkRef = useRef(lk)
  lkRef.current = lk
  const clipsDe = (x) => x.videos?.[dia ? 'dia' : 'noche'] ?? []
  const reproducir = (nombre) => {
    if (!nombre) return
    // si en ese clip ZUMI abre la boca (ríe, celebra, habla), va con su voz; sin voz lista, un gesto mudo
    if (VOCES[nombre]) {
      decirConClip(linea(nombre)).then((ok) => {
        const mudos = clipsDe(lk).filter((n) => !VOCES[n])
        if (!ok && mudos.length && !hablandoRef.current) {
          clipConVoz.current = false
          setClip(`${mudos[Math.floor(Math.random() * mudos.length)]}:${Date.now()}`)
        }
      })
      return
    }
    clipConVoz.current = false
    setClip(`${nombre}:${Date.now()}`)
  }
  // Clip donde ZUMI habla: primero se deja lista su voz (si no llega, no se muestra el clip: nunca una boca
  // moviéndose sin voz); después corre el clip y la frase entra justo cuando abre la boca (`desde`).
  const tDecir = useRef(null)
  const porDecir = useRef(null)
  const turnoEscena = useRef(0)
  // Historia en curso: `historia` son las respuestas a la vista (o null); `trasClip` es lo que pasa al
  // terminar el clip que se está viendo (mostrar las respuestas después de la pregunta).
  const [historia, setHistoria] = useState(null)
  const trasClip = useRef(null)
  const historiaRef = useRef(null)
  historiaRef.current = historia
  // si nadie responde en 40 s, las respuestas se retiran solas (no quedan pegadas sobre ZUMI)
  useEffect(() => {
    if (!historia) return
    const t = setTimeout(() => setHistoria(null), 40_000)
    return () => clearTimeout(t)
  }, [historia])
  const audioPropio = useRef(false) // el próximo clip suena con su audio original
  const fraseEscrita = useRef(false) // el clip corre sin voz, con su frase escrita: se borra al terminar
  const historiaDe = (x) => HISTORIAS[x.id]?.[dia ? 'dia' : 'noche'] ?? null
  const empezarHistoria = async (x = lk) => {
    const h = historiaDe(x)
    if (!h) return false
    setHistoria(null)
    const ok = await conPaciencia(linea(h.pregunta), x.id)
    if (ok) trasClip.current = () => setHistoria(h)
    return ok
  }
  // Si ZUMI está diciendo otra cosa (su saludo, lo que dice al tocarlo), la pieza espera su turno
  // en vez de perderse: reintenta unos segundos mientras siga en el mismo look.
  const conPaciencia = async (d, lookDe) => {
    for (let n = 0; n < 14; n++) {
      if (lkRef.current.id !== lookDe) return false
      if (!hablandoRef.current && !ocupadoClip.current && !document.hidden) {
        if (await decirConClip(d, true)) return true
      }
      await new Promise((ok) => setTimeout(ok, 900))
    }
    return false
  }
  const responder = (o) => {
    setHistoria(null)
    solos.current = 0
    conPaciencia(linea(o.clip), lk.id)
  }
  const ocupadoClip = useRef(false)
  const solos = useRef(0) // gestos sueltos seguidos sin que nadie interactúe
  if (hablando) solos.current = 0
  // `igual`: si su voz no está disponible, el clip corre de todos modos con la frase escrita (historias)
  const decirConClip = async (d, igual = false) => {
    if (!d?.clip || ocupadoClip.current || hablandoRef.current) return false
    if (!d.frase) {
      clipConVoz.current = true
      setClip(`${d.clip}:${Date.now()}`)
      return true
    }
    if (!onDecir) return false
    ocupadoClip.current = true
    // en una historia no se hace esperar: si la voz no llega en 3,5 s, corre con la frase escrita
    const lista = await prepararVoz(d.frase, igual ? 3500 : 12000, d.audio)
    ocupadoClip.current = false
    if (hablandoRef.current || document.hidden) return false
    if (!lista) {
      if (!igual) return false
      clipConVoz.current = true
      porDecir.current = null
      fraseEscrita.current = true
      // sin la voz de ZUMI, el clip suena con su propio audio (mejor que mover la boca en silencio)
      audioPropio.current = !vozSilenciada()
      setDicho(d.frase)
      setClip(`${d.clip}:${Date.now()}`)
      return true
    }
    clipConVoz.current = true
    // la frase entra cuando el VIDEO llega al momento en que abre la boca (no por reloj: si el clip tarda
    // en partir, la voz lo espera). Ver el efecto que reproduce el clip.
    porDecir.current = d
    setClip(`${d.clip}:${Date.now()}`)
    return true
  }
  useEffect(() => () => clearTimeout(tDecir.current), [])
  // Dichos: cada uno una vez por sesión, para que no repita lo mismo
  const dichoNuevo = (x) =>
    [...(x.dichos ?? []), ...((dia ? x.dichosDia : x.dichosNoche) ?? [])].find((d) => {
      try {
        return sessionStorage.getItem(`ac:dicho:${d.clip}`) !== '1'
      } catch {
        return true
      }
    })
  const marcarDicho = (d) => {
    try {
      sessionStorage.setItem(`ac:dicho:${d.clip}`, '1')
    } catch {
      /* sin almacenamiento */
    }
  }
  const toqueDe = (x) => (Array.isArray(x.toque) ? x.toque[Math.floor(Math.random() * x.toque.length)] : x.toque)
  // Momentos que avisa la app: sismo cerca, lluvia que viene, te escucha, se despide (solo si el look lo tiene)
  useEffect(() => {
    const f = (ev) => {
      const d = lk.especiales?.[ev.type === 'ac:lluvia-pronto' ? 'lluvia' : ev.detail]
      if (d) decirConClip(d)
    }
    window.addEventListener('ac:zumi-momento', f)
    window.addEventListener('ac:lluvia-pronto', f)
    return () => {
      window.removeEventListener('ac:zumi-momento', f)
      window.removeEventListener('ac:lluvia-pronto', f)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, onDecir])

  // Saludo con voz: al llegar a un look que tiene uno para esta hora (una vez por sesión y por look),
  // corre el clip y, cuando ZUMI abre la boca, dice la frase con su voz real. Al abrir la app ZUMI ya
  // está saludando con su parte del día, así que ahí espera a que termine; al cambiar de look es al tiro.
  const yaMontado = useRef(false)
  useEffect(() => {
    const s = lk.saludo?.[dia ? 'dia' : 'noche']
    const k = `ac:look-saludo:${lk.id}:${dia ? 'dia' : 'noche'}`
    const espera = yaMontado.current ? 600 : 2500
    yaMontado.current = true
    let ya = false
    try {
      ya = sessionStorage.getItem(k) === '1'
    } catch {
      /* sin almacenamiento */
    }
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if ((!s && !historiaDe(lk)) || ya || calma || !onDecir) return
    let t1
    let intentos = 0
    const probar = () => {
      // si ZUMI está hablando (su saludo del día) o la app está de fondo, espera y vuelve a intentar
      if (hablandoRef.current || document.hidden) {
        if (++intentos < 20) t1 = setTimeout(probar, 1500)
        return
      }
      try {
        sessionStorage.setItem(k, '1')
      } catch {
        /* sin almacenamiento */
      }
      if (historiaDe(lk)?.alAbrir || !s) empezarHistoria(lk)
      else decirConClip(s)
    }
    t1 = setTimeout(probar, espera)
    return () => {
      clearTimeout(t1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  // ZUMI se mueve solo cada 3 a 6 segundos (si el look tiene videos y no ahorras datos). Antes del
  // primero, precalienta los clips del look en segundo plano, así el primer movimiento no espera la red.
  useEffect(() => {
    setClip(null)
    setHistoria(null)
    trasClip.current = null
    const lista = clipsDe(lk)
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if ((!lista.length && !lk.dichos?.length && !lk.dichosNoche?.length && !lk.dichosDia?.length) || calma) return
    const extra = [
      lk.toque,
      ...(Array.isArray(lk.habla) ? lk.habla : lk.habla?.clip ? [lk.habla] : Object.values(lk.habla ?? {})).map(
        (t) => t.clip,
      ),
      lk.saludo?.[dia ? 'dia' : 'noche']?.clip,
      ...(lk.dichos ?? []).map((d) => d.clip),
    ]
      .flat()
      .filter(Boolean)
    const pre = [...new Set([...lista, ...extra])].slice(0, 5).map((n) => {
      const v = document.createElement('video')
      v.muted = true
      v.preload = 'auto'
      v.src = archivo(n)
      v.load()
      return v
    })
    let ultimoDicho = Date.now()
    let ultimo = null
    // Gestos sueltos con calma (antes cada 3–6 s y se veía como un loop): el primero a los 8–12 s, después
    // cada 20–35 s, nunca el mismo dos veces seguidas y máximo 3 sin que nadie lo toque o le hable.
    // Entre medio queda la foto viva (respira, parpadea, mira).
    solos.current = 0
    let t = setTimeout(
      function otro() {
        if (
          !document.hidden &&
          !hablandoRef.current &&
          !clipConVoz.current &&
          !ocupadoClip.current &&
          solos.current < 3 &&
          !historiaRef.current
        ) {
          // de vez en cuando (máx. uno cada 2 min) cuenta algo con su voz; si no, se mueve en silencio
          const d = onDecir && Date.now() - ultimoDicho > 120e3 && Math.random() < 0.3 ? dichoNuevo(lk) : null
          if (d) {
            ultimoDicho = Date.now()
            solos.current += 1
            decirConClip(d).then((ok) => ok && marcarDicho(d))
          } else if (lista.length) {
            const opciones = lista.length > 1 ? lista.filter((n) => n !== ultimo) : lista
            ultimo = opciones[Math.floor(Math.random() * opciones.length)]
            solos.current += 1
            reproducir(ultimo)
          }
        }
        t = setTimeout(otro, 20000 + Math.random() * 15000)
      },
      8000 + Math.random() * 4000,
    )
    return () => {
      clearTimeout(t)
      pre.forEach((v) => {
        v.removeAttribute('src')
        v.load()
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  useEffect(() => {
    const v = video.current
    if (!v || !clip) return
    v.currentTime = 0
    v.muted = !audioPropio.current
    audioPropio.current = false
    v.play().catch(() => {
      // el navegador no deja sonar sin un toque previo: corre igual, en silencio
      v.muted = true
      v.play().catch(() => setClip(null))
    })
    const paneo = PANEOS[clip.split(':')[0]]
    let anim = null
    const panear = () => {
      if (!paneo || !v.animate || anim || !Number.isFinite(v.duration) || !v.duration) return
      // el paneo dura lo mismo que el clip (antes, si el video aún no había cargado, se asumían 4 s y la
      // cámara llegaba al final a mitad de un clip de 8 s)
      anim = v.animate(
        paneo.map(([offset, x]) => ({ offset, objectPosition: `${x}% 38%` })),
        { duration: v.duration * 1000, easing: 'ease-in-out', fill: 'both' },
      )
      anim.currentTime = v.currentTime * 1000
    }
    if (paneo) v.style.objectPosition = `${paneo[0][1]}% 38%`
    panear()
    v.addEventListener('loadedmetadata', panear)
    const soltar = () => {
      v.removeEventListener('loadedmetadata', panear)
      anim?.cancel()
    }
    const d = porDecir.current
    porDecir.current = null
    if (!d?.frase) return soltar
    // 70 ms antes: lo que tarda el audio en empezar a sonar desde que se pide
    const cuando = (d.desde ?? 0) / 1000 - 0.07
    let raf = 0
    const mirar = () => {
      if (v.currentTime >= cuando && !v.paused) return onDecir?.(d.frase)
      if (v.ended) return
      raf = requestAnimationFrame(mirar)
    }
    raf = requestAnimationFrame(mirar)
    return () => {
      cancelAnimationFrame(raf)
      soltar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip])
  // Hablando con boca de verdad: si el look tiene un clip hablando, mientras suena su voz se ve ese clip
  // (sin su audio) y la boca sigue a la voz. Sigue un momento entre frase y frase para no parpadear.
  const [conToma, setConToma] = useState(false)
  useEffect(() => {
    if (hablando && lk.habla && !clipConVoz.current) return setConToma(true)
    const t = setTimeout(() => setConToma(false), hablando ? 0 : 700)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hablando, i])
  // el look puede traer una toma, varias (una al azar) o una de día y otra de noche
  const [eleccion, setEleccion] = useState(0)
  useEffect(() => {
    if (conToma) setEleccion(Math.random())
  }, [conToma])
  const tomas = (() => {
    const h = lk.habla
    if (!h) return []
    if (Array.isArray(h)) return h
    if (h.clip) return [h]
    return [h[dia ? 'dia' : 'noche'] ?? h.noche ?? h.dia].filter(Boolean)
  })()
  // Las tomas «hablando» ya no se usan para cualquier frase: la boca del clip decía otra cosa y se notaba.
  // Para frases libres habla la cara viva (su boca sigue la voz de verdad); los clips solo dicen su frase.
  const TOMAS_LIBRES = false
  const toma =
    TOMAS_LIBRES && conToma && !clip && tomas.length ? tomas[Math.floor(eleccion * tomas.length)] : null
  const videoHabla = useRef(null)
  const [bocas, setBocas] = useState(null)
  useEffect(() => {
    if (!lk.habla || bocas) return
    fetch(`${RUTA}videos/bocas.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setBocas(d))
      .catch(() => {})
  }, [lk.habla, bocas])
  useBocaDeVideo(videoHabla, Boolean(toma), {
    pista: toma ? bocas?.[toma.clip] : undefined,
    desde: toma?.desde,
    hasta: toma?.hasta,
  })
  const enPantalla = clip ? clip.split(':')[0] : toma?.clip
  const deCerca = enPantalla ? DE_CERCA[enPantalla] : null
  const calce = deCerca ? calceConVideo(caja.current, deCerca) : null
  const ir = (d) => {
    const n = (i + d + LOOKS.length) % LOOKS.length
    setI(n)
    onCambiar?.(LOOKS[n].id)
    setDicho(`¿Te gusta mi look ${LOOKS[n].nombre.toLowerCase()}?`)
    try {
      localStorage.setItem(K, LOOKS[n].id)
    } catch {
      /* sin almacenamiento */
    }
  }
  // Jugar con la dimensión: arrastrar inclina la escena, pellizcar la acerca, doble toque la devuelve.
  useMundoTactil(caja, mundo, {
    onDeslizar: ir,
    onTocar: () => {
      solos.current = 0
      setDicho(onTocar?.() ?? null)
      const lista = clipsDe(lk)
      // al tocarlo: a veces te cuenta algo (si el look tiene dichos), si no, su reacción
      // si el look tiene una conversación, tocarlo la empieza (una vez sí, una no: entre medio, sus escenas)
      if (historia) return // está esperando tu respuesta: tocarlo no la interrumpe
      if (historiaDe(lk) && !historia && turnoEscena.current % 2 === 0) {
        turnoEscena.current += 1
        empezarHistoria(lk)
        return
      }
      const d = onDecir && Math.random() < 0.5 ? dichoNuevo(lk) : null
      // sus escenas van en orden, una por toque (así se ven todas y no se repite la misma)
      const escena = () => {
        const opciones = [...new Set([toqueDe(lk), ...lista].filter(Boolean))]
        if (opciones.length) reproducir(opciones[turnoEscena.current++ % opciones.length])
      }
      // si su voz no está disponible, en vez de quedarse quieto muestra una escena sin diálogo
      if (d) decirConClip(d).then((ok) => (ok ? marcarDicho(d) : escena()))
      else escena()
    },
  })
  return (
    <div
      ref={caja}
      className={`zumi-looks absolute inset-0 overflow-hidden bg-[#1b1410] ${hablando ? 'zumi-look-habla' : ''} ${viva ? 'cara-viva' : ''}`}
      style={{ touchAction: 'none', perspective: '1100px' }}
    >
      <div
        ref={mundo}
        className="zumi-look-mundo absolute inset-0"
        style={{ transformOrigin: '50% 50%' }}
      >
        {/* Fotos y boca en una misma capa: lo que respira y asiente es la capa, así la boca nunca se despega */}
        <div
          className="zumi-look-capa absolute inset-0"
          style={calce ? { transform: calce, transformOrigin: '0 0' } : undefined}
        >
          {LOOKS.map((x, k) => (
            <img
              key={x.id}
              src={`${RUTA}${dia && x.fotoDia ? x.fotoDia : x.id}.webp`}
              alt={k === i ? `ZUMI con su look ${x.nombre}` : ''}
              loading={k === i ? 'eager' : 'lazy'}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${k === i ? 'opacity-100' : 'opacity-0'}`}
              style={{ objectPosition: '50% 38%' }}
              draggable={false}
            />
          ))}
          <ZumiCaraViva
            foto={dia && lk.fotoDia ? lk.fotoDia : lk.id}
            hablando={hablando}
            modo={modo}
            pausa={Boolean(clip || toma)}
            onListo={setViva}
          />
        </div>
        {clip && (
          <video
            ref={video}
            key={clip.split(':')[0]}
            src={archivo(clip.split(':')[0])}
            muted
            playsInline
            preload="auto"
            onEnded={(e) => {
              // funde de vuelta a la foto (no corta de golpe): el clip se desvanece y recién ahí se quita
              const v = e.currentTarget
              v.classList.add('zumi-look-sale')
              const este = clip
              setTimeout(() => {
                clipConVoz.current = false
                setClip((c) => (c === este ? null : c))
              }, 340)
              if (fraseEscrita.current) {
                fraseEscrita.current = false
                setDicho(null)
              }
              const sigue = trasClip.current
              trasClip.current = null
              if (sigue) {
                setDicho(null)
                sigue()
              }
              const luego = SIGUE[este?.split(':')[0]]
              const lookDe = lk.id
              if (luego)
                setTimeout(() => {
                  if (lkRef.current.id === lookDe && !hablandoRef.current && !ocupadoClip.current && !document.hidden)
                    reproducir(luego)
                }, 3200)
            }}
            onError={() => {
              clipConVoz.current = false
              trasClip.current = null
              if (fraseEscrita.current) {
                fraseEscrita.current = false
                setDicho(null)
              }
              setClip(null)
            }}
            className="zumi-look-video pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 38%' }}
            aria-hidden="true"
          />
        )}
        {toma && (
          <video
            ref={videoHabla}
            key={`habla-${toma.clip}`}
            src={archivo(toma.clip)}
            muted
            playsInline
            preload="auto"
            className="zumi-look-video pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 38%' }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="escenario-velo pointer-events-none absolute inset-0" aria-hidden="true" />
      {historia && !clip && (
        <div className="historia-opciones absolute right-3 bottom-[37%] left-3 z-10 flex flex-wrap justify-center gap-2" role="group" aria-label="Tu respuesta a ZUMI">
          {historia.opciones.map((o) => (
            <button key={o.clip} type="button" onClick={() => responder(o)} className="historia-opcion min-h-12 rounded-full px-5 text-[16px] font-bold active:scale-95">
              {o.texto}
            </button>
          ))}
        </div>
      )}
      {dicho && (
        <p
          className="subtitulo-zumi absolute right-4 bottom-[36%] left-4 mx-auto max-w-sm rounded-2xl px-3 py-1.5 text-center text-[14px] leading-snug"
          aria-live="polite"
        >
          {dicho}
        </p>
      )}
    </div>
  )
}
