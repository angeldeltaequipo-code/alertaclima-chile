// La portada de la app es ZUMI en persona: vive en su escenario (su casa de día, de noche o con lluvia;
// el estudio en rojo si hay alerta), te saluda al llegar, reacciona cuando lo tocas y está a un toque
// de una conversación por voz. El clima de ahora va encima, para leerlo de un vistazo.
import { useEffect, useMemo, useRef, useState } from 'react'
import ZumiCine from './ZumiCine'
import ZumiCharm from './ZumiCharm'
import ZumiLooks from './ZumiLooks'
import SaludoZumi, { yaSaludo } from './SaludoZumi'
import { abrirFuncion } from './Funciones'
import { alCambiarNarrador, escenasReporte, nombrePreferido, paraVoz, hablar, callar, vozSilenciada } from '../services/narrador'
import { precargarFrases } from '../services/vozZumi'
import { PELICULAS, RUTA_CINE, consejoDelDia, marcarVista } from '../services/cine'
import { alertaPrincipal, NIVELES } from '../services/alertas'
import { fraseDeReencuentro, registrarVisita } from '../services/zumiMemoria'
import { viajar } from '../services/viajes'
import { compartirClima } from '../services/compartir'
import { activarMusica, alCambiarMusica } from '../services/musica'

// La visita de hoy se anota una sola vez por sesión (para saber si vuelves después de días).
let visitaDeHoy = null
const visita = () => (visitaDeHoy ??= registrarVisita())

const grados = (v) => `${Math.round(v)}°`

// Preguntas que se pueden hacer con un toque (ZUMI las responde hablando).
const PREGUNTAS = ['¿Va a llover mañana?', '¿Qué me pongo hoy?', '¿Hay alguna alerta?', '¿Cómo estará el fin de semana?']

// Franja de la escena que siempre se ve: de sus orejas a sus pies (con un poco de aire)
const ENCUADRE = [0.17, 0.72]

// Lo que dice cuando lo tocas (sin gastar voz: solo el globo y el gesto).
const REACCIONES = [
  ['¡Jaja, cosquillas no!', 'celebrar'],
  ['¡Aquí estoy! ¿Conversamos?', 'saludo'],
  ['¡Mira mi pelota!', 'pelota'],
  ['¡Pa\' la plaza! ¡A bailar cueca!', 'cueca'],
  ['Mmm… ¿qué quieres saber?', 'pensar'],
  ['¡Toca «Hablar con ZUMI» y pregúntame lo que quieras!', 'senalar'],
]

export function escenaDeZumi({ alertas, horas, ahora }, hora = new Date().getHours()) {
  // Escenario de emergencia solo con alerta Amarilla o mayor (la Temprana Preventiva es monitoreo)
  const p = alertas?.alertas && alertaPrincipal(alertas.alertas)
  if (p && NIVELES[p.nivel].gravedad >= 2) return 'alerta'
  const llueve = (horas ?? []).slice(0, 3).some((h) => (h.lluvia ?? 0) >= 0.5) || /lluv|chubas|tormenta|llovizna/i.test(ahora?.texto ?? '')
  if (llueve) return 'lluvia'
  return hora >= 20 || hora < 7 ? 'noche' : 'sala'
}

// El ánimo de ZUMI según el tiempo que hace ahora: cambia lo que dice al tocarlo, los gestos que hace
// solo y una capa suave sobre su escena (sol que quema, escarcha, viento, sueño de noche).
export function animoDeZumi({ ahora, dias }, escena, hora = new Date().getHours()) {
  if (escena === 'alerta') return null
  if (escena === 'lluvia') return 'lluvia'
  const t = ahora?.temperatura
  if (escena === 'noche') return hora >= 23 || hora < 6 ? 'sueno' : t != null && t <= 6 ? 'frio' : null
  if (t != null && (t >= 27 || (t >= 24 && (dias?.[0]?.max ?? 0) >= 29))) return 'calor'
  if (t != null && t <= 8) return 'frio'
  if ((ahora?.rafagas ?? ahora?.viento ?? 0) >= 40) return 'viento'
  return null
}

const CHARLA_ANIMO = {
  calor: [['¡Uf, qué calor! ¿Tomaste agua?', 'verano'], ['Yo me pongo a la sombra. ¿Tú también?', 'verano'], ['Gorro y bloqueador si sales, ¿ya?', 'senalar']],
  frio: [['¡Brrr! Abrígate bien hoy.', 'invierno'], ['Si prendes la estufa, ventila un poquito.', 'senalar'], ['¿Un tecito calentito?', 'invierno']],
  lluvia: [['¡Qué lluvia! ¿Tienes paraguas a mano?', 'saludo'], ['Ojo con las calles mojadas al caminar.', 'saludo']],
  viento: [['¡Uy, cómo sopla! Cuidado con lo que vuela.', 'curioso'], ['Amarra lo que tengas suelto en el patio.', 'senalar']],
  sueno: [['Aaah… ya es tarde. Yo vigilo el cielo mientras duermes.', 'saludo'], ['Buenas noches. Si pasa algo, te aviso.', 'saludo']],
}

export default function EscenarioZumi({ datos, hoy, onLlamar, onEscuchar, onPreguntar, onPelicula, puedeLlamar = true }) {
  const escena = escenaDeZumi(datos)
  const animo = animoDeZumi(datos, escena)
  const principal = datos.alertas?.alertas && alertaPrincipal(datos.alertas.alertas)
  // Solo Amarilla o mayor cambia el ánimo de ZUMI; la Temprana Preventiva (meses de «calor») no lo hace insistir.
  const urgente = principal && NIVELES[principal.nivel]?.gravedad >= 2 ? principal : null
  const quien = nombrePreferido() || datos.nombre?.split(' ')[0]

  // Lo que ZUMI cuenta del día, en frases cortas que van pasando en su globo.
  const frases = useMemo(() => {
    const e = escenasReporte({ ...datos, nombre: quien })
    const h = new Date().getHours()
    const hola = h >= 6 && h < 12 ? '¡Buenos días' : h >= 12 && h < 20 ? '¡Buenas tardes' : '¡Buenas noches'
    const cuerpo = e
      .slice(1, -1)
      .filter((x) => x.tarjeta?.tipo !== 'luna' && x.tarjeta?.tipo !== 'vecinos')
      .slice(0, 3)
      .map((x) => x.texto)
    const reencuentro = fraseDeReencuentro(visita(), { nombre: quien })
    return [`${hola}${quien ? `, ${quien}` : ''}!${visita().total > 1 ? '' : ' Soy ZUMI.'}`, ...(reencuentro ? [reencuentro] : []), ...cuerpo]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.ahora?.temperatura, datos.ahora?.texto, datos.horas, datos.alertas, quien])

  const [musica, setMusica] = useState(true)
  useEffect(() => alCambiarMusica(setMusica), [])
  const [k, setK] = useState(0)
  const [reaccion, setReaccion] = useState(null) // texto del globo cuando lo tocas
  // Al llegar saluda; si hace mucho calor o frío, se cambia de ropa delante tuyo
  const tempAhora = datos.ahora?.temperatura
  const [gesto, setGesto] = useState(() => (escena === 'sala' && new Date().getMonth() === 8 && new Date().getDate() <= 20 ? 'cueca:inicio' : escena === 'sala' && tempAhora >= 27 ? 'verano:inicio' : escena === 'sala' && tempAhora <= 8 ? 'invierno:inicio' : 'saludo:inicio'))
  const toques = useRef(0)
  // Cuando ZUMI habla en voz alta aquí, se le ve hablar (toma con la boca moviéndose)
  const [suena, setSuena] = useState(false)
  useEffect(() => alCambiarNarrador((e) => setSuena(Boolean(e.sonando))), [])
  // Profundidad: la escena se mueve un poquito con el dedo, el mouse o al inclinar el teléfono, y
  // respira. Así ZUMI no parece una foto pegada en la pantalla.
  const respiro = useRef(null)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let x = 0
    let y = 0
    let tx = 0
    let ty = 0
    let raf = 0
    const mover = () => {
      x += (tx - x) * 0.06
      y += (ty - y) * 0.06
      if (respiro.current) respiro.current.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(mover) : 0
    }
    const apuntar = (nx, ny) => {
      tx = Math.max(-1, Math.min(1, nx)) * -9
      ty = Math.max(-1, Math.min(1, ny)) * -6
      if (!raf) raf = requestAnimationFrame(mover)
    }
    const puntero = (e) => apuntar((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
    const inclinar = (e) => e.gamma != null && apuntar(e.gamma / 25, (e.beta - 45) / 25)
    window.addEventListener('pointermove', puntero, { passive: true })
    window.addEventListener('deviceorientation', inclinar, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', puntero)
      window.removeEventListener('deviceorientation', inclinar)
    }
  }, [])

  // «Mira a ZUMI»: sus películas se ven aquí mismo, en su escenario. Sin su voz (todavía no tienen la
  // voz definitiva de ZUMI), con subtítulos y la música de fondo de la app.
  const [pelicula, setPelicula] = useState(null)
  useEffect(() => {
    const f = (e) => {
      if (!PELICULAS[e.detail]) return
      marcarVista(e.detail)
      setPelicula(e.detail)
      raiz.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    }
    window.addEventListener('ac:pelicula-portada', f)
    return () => window.removeEventListener('ac:pelicula-portada', f)
  }, [])

  // Si te fuiste un rato y vuelves, ZUMI se alegra de verte.
  useEffect(() => {
    let fuera = 0
    const f = () => {
      if (document.hidden) fuera = Date.now()
      else if (fuera && Date.now() - fuera > 90_000) {
        setReaccion(['¡Volviste! Te estaba esperando.', '¡Hola de nuevo! Sigo atento al cielo por ti.', '¡Qué bueno verte otra vez!'][Math.floor(Math.random() * 3)])
        setGesto(`saludo:${Date.now()}`)
      }
    }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])
  // Saludo conversado del día (ZUMI pregunta cómo estás): mientras dura, el globo de frases se calla
  const [conversando, setConversando] = useState(() => !yaSaludo())

  // El globo avanza solo; con alerta se queda en lo importante.
  useEffect(() => {
    if (reaccion) return
    const t = setTimeout(() => setK((x) => (x + 1) % frases.length), k === 0 ? 3500 : 6500)
    return () => clearTimeout(t)
  }, [k, frases.length, reaccion])
  useEffect(() => {
    if (!reaccion) return
    const t = setTimeout(() => setReaccion(null), 3200)
    return () => clearTimeout(t)
  }, [reaccion])

  // Lluvia en minutos: ZUMI lo dice en su globo y señala la ventana (una vez por aviso).
  useEffect(() => {
    let avisado = null
    const f = (e) => {
      const r = e.detail
      const clave = `${r.estado}:${r.minutos}`
      if (avisado === clave) return
      avisado = clave
      setReaccion(r.estado === 'empieza' ? `¡Ojo! Empieza a llover en ${r.minutos} minutos. Lluvia ${r.intensidad}: lleva paraguas.` : `Está lloviendo${r.minutos ? ` y para en unos ${r.minutos} minutos` : ''}. ¡Abrígate!`)
      setGesto(`senalar:${Date.now()}`)
    }
    window.addEventListener('ac:lluvia-pronto', f)
    return () => window.removeEventListener('ac:lluvia-pronto', f)
  }, [])

  // Al llegar, ZUMI saluda; cada tanto hace algo con el cuerpo para sentirse vivo.
  useEffect(() => {
    let n = 0
    const id = setInterval(() => {
      n += 1
      // cada quinto gesto (unos 2 minutos) es del clima: con calor se pone ropa de verano, con frío se abriga
      const delClima = escena === 'sala' && n % 5 === 0 ? { calor: 'verano', frio: 'invierno' }[animo] : null
      setGesto(`${delClima ?? ['curioso', 'senalar', 'saludo', 'pensar', 'curioso'][Math.floor(Math.random() * 5)]}:${Date.now()}`)
    }, 22000)
    return () => clearInterval(id)
  }, [escena, animo])

  // La voz del reporte se prepara en segundo plano: al tocar «Escuchar», habla de inmediato.
  const claveVoz = frases.join('|')
  useEffect(() => {
    const t = setTimeout(() => precargarFrases(escenasReporte({ ...datos, nombre: quien }).map((x) => paraVoz(x.texto)), 2), 4000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveVoz])

  const tocarZumi = () => {
    // con un clima que se nota, uno de cada dos toques habla de eso
    const charla = animo && toques.current % 2 === 0 ? CHARLA_ANIMO[animo] : null
    const [texto, g] = charla ? charla[Math.floor(toques.current / 2) % charla.length] : REACCIONES[toques.current % REACCIONES.length]
    toques.current += 1
    setReaccion(texto)
    // con alerta, ZUMI no festeja: tranquiliza
    setGesto(`${escena === 'alerta' ? 'calma' : g}:${Date.now()}`)
    navigator.vibrate?.(12)
  }

  // Mientras ZUMI está en pantalla, el botón flotante sobra; aparece cuando bajas y él queda atrás.
  const raiz = useRef(null)
  useEffect(() => {
    const el = raiz.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => window.dispatchEvent(new CustomEvent('zumi-escenario', { detail: e.isIntersecting && e.intersectionRatio > 0.25 })), { threshold: [0, 0.25, 0.5] })
    io.observe(el)
    return () => {
      io.disconnect()
      window.dispatchEvent(new CustomEvent('zumi-escenario', { detail: false }))
    }
  }, [])

  // Alto exacto de la pantalla disponible: ZUMI ocupa todo lo que se ve, y al deslizar aparecen las funciones.
  const [alto, setAlto] = useState(0)
  useEffect(() => {
    const cont = raiz.current?.closest('#vista-ahora')
    if (!cont) return
    // el tamaño de letra «Grande» usa zoom: el alto se divide por ese zoom para calzar exacto
    const zoom = () => {
      let z = 1
      for (let x = raiz.current?.parentElement; x && x !== cont; x = x.parentElement) z *= parseFloat(getComputedStyle(x).zoom) || 1
      return z
    }
    const medir = () => cont.clientHeight && setAlto(Math.floor(cont.clientHeight / zoom()))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(cont)
    return () => ro.disconnect()
  }, [])
  const bajar = () => raiz.current?.closest('#vista-ahora')?.scrollTo({ top: (alto || 600) - 8, behavior: 'smooth' })

  // Cine (ZUMI en video, el protagonista) por defecto; también Charm (dibujado) y Looks. Se recuerda la elección.
  const [presencia, setPresencia] = useState(() => {
    try {
      return localStorage.getItem('ac:presencia-ahora') ?? 'cine'
    } catch {
      return 'cine'
    }
  })
  const charm = presencia === 'charm'

  // ---- Responderle con un audio: mantén apretado el micrófono (como en WhatsApp) ----
  const SRZ = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null
  const [grabando, setGrabando] = useState(false)
  const [pregunta, setPregunta] = useState(null) // lo último que ZUMI te preguntó
  const preguntaRef = useRef(null)
  preguntaRef.current = pregunta
  const [oido, setOido] = useState('')
  const rec = useRef(null)
  const dicho = useRef('')
  const empezarAudio = (e) => {
    e?.preventDefault?.()
    if (!SRZ || rec.current) return
    callar()
    const r = new SRZ()
    r.lang = 'es-CL'
    r.interimResults = true
    r.continuous = true
    dicho.current = ''
    r.onresult = (ev) => {
      dicho.current = Array.from(ev.results).map((x) => x[0].transcript).join(' ').trim()
      setOido(dicho.current)
    }
    r.onend = () => {
      rec.current = null
      setGrabando(false)
      setOido('')
      const t = dicho.current.trim()
      if (t) onPreguntar?.(t, true, preguntaRef.current)
    }
    r.onerror = () => {}
    rec.current = r
    setGrabando(true)
    navigator.vibrate?.(15)
    try {
      r.start()
    } catch {
      rec.current = null
      setGrabando(false)
    }
  }
  const soltarAudio = () => rec.current?.stop()

  // ---- ZUMI conversa solo: cada tanto te hace una pregunta en voz alta (después de que tocaste la app) ----
  const PREGUNTAS_ZUMI = useMemo(() => {
    const man = datos.dias?.[1]
    const l = [
      '¿Vas a salir hoy? Dime para dónde y te digo qué ponerte.',
      '¿Cómo estás? Cuéntame, te escucho.',
      '¿Quieres que te cuente cómo viene mañana?',
      '¿Tu familia vive en otra comuna? Dime cuál y te cuento cómo está el clima allá.',
      '¿Tienes tu mochila de emergencia lista? Si quieres te ayudo a armarla.',
      '¿Sabes qué hacer si tiembla? Pregúntame y te explico.',
      '¿Tienes algún viaje pronto? Dime a dónde y te digo cómo estará el camino.',
    ]
    if (man?.lluvia >= 1) l.unshift('Ojo, mañana viene lluvia. ¿Tienes que salir temprano?')
    if ((datos.dias?.[0]?.max ?? 0) >= 30) l.unshift('Hoy va a hacer harto calor. ¿Vas a estar al sol?')
    return l
  }, [datos.dias])
  const toco = useRef(false)
  useEffect(() => {
    const f = () => (toco.current = true)
    window.addEventListener('pointerdown', f, { once: true })
    return () => window.removeEventListener('pointerdown', f)
  }, [])
  useEffect(() => {
    if (charm || conversando || pelicula || urgente || grabando) return
    let i = 0
    let t = setTimeout(function otra() {
      if (toco.current && !document.hidden && window.scrollY < 200) {
        const q = PREGUNTAS_ZUMI[i++ % PREGUNTAS_ZUMI.length]
        setPregunta(q)
        setGesto(`${['curioso', 'senalar', 'saludo'][Math.floor(Math.random() * 3)]}:${Date.now()}`)
        if (!vozSilenciada()) hablar([paraVoz ? paraVoz(q) : q]).catch(() => {})
      }
      t = setTimeout(otra, 32000 + Math.random() * 14000)
    }, 14000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [charm, conversando, pelicula, urgente, grabando, PREGUNTAS_ZUMI])

  // Sus escenas pasan solas en el escenario, cada tanto (sin voz, con subtítulos), mientras nadie conversa.
  useEffect(() => {
    if (charm || conversando || pelicula || urgente) return
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if (calma) return
    // Solo escenas que calzan con el clima de hoy (nunca «se viene la lluvia» con 28°) y nunca las que asustan
    const llueve = (datos.horas ?? []).slice(0, 24).some((h) => (h.lluvia ?? 0) >= 0.5) || (datos.dias?.[1]?.lluvia ?? 0) >= 1
    const calor = (datos.dias?.[0]?.max ?? 0) >= 27
    const ids = ['hola', 'sismo', 'mochila', 'iglesia', ...(llueve ? ['lluvia'] : []), ...(calor ? ['calor'] : [])].filter((id) => PELICULAS[id])
    const t = setTimeout(() => {
      if (document.hidden || window.scrollY > 200) return
      const vistas = (() => {
        try {
          return JSON.parse(sessionStorage.getItem('ac:escenas') ?? '[]')
        } catch {
          return []
        }
      })()
      const quedan = ids.filter((id) => !vistas.includes(id))
      const id = (quedan.length ? quedan : ids)[Math.floor(Math.random() * (quedan.length || ids.length))]
      try {
        sessionStorage.setItem('ac:escenas', JSON.stringify(quedan.length ? [...vistas, id] : [id]))
      } catch {
        /* sin almacenamiento */
      }
      setPelicula(id)
    }, 9000 + Math.random() * 8000)
    return () => clearTimeout(t)
  }, [charm, conversando, pelicula, urgente, datos.dias, datos.horas])
  const cambiarPresencia = (v) => {
    setPresencia(v)
    try {
      localStorage.setItem('ac:presencia-ahora', v)
    } catch {
      /* sin almacenamiento */
    }
  }
  const hudRef = useRef(null)
  const [hud, setHud] = useState(0)
  useEffect(() => {
    const el = hudRef.current
    if (!el) return
    const medir = () => setHud(el.offsetHeight)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const tocarCharm = () => {
    if (principal && NIVELES[principal.nivel]?.gravedad >= 2) return 'Estoy atento a la alerta. Toca «Hablar con ZUMI» y te explico qué hacer.'
    const [texto] = REACCIONES[toques.current % REACCIONES.length]
    toques.current += 1
    return texto
  }

  const consejo = consejoDelDia(datos)
  const ahora = datos.ahora
  const globo = (grabando ? (oido ? `«${oido}»` : 'Te escucho… habla y suelta cuando termines.') : null) ?? reaccion ?? (urgente ?  `${NIVELES[urgente.nivel].etiqueta}: ${urgente.amenaza}. Tócame y te explico qué hacer.` : (pregunta ?? frases[k % frases.length]))

  return (
    <section
      ref={raiz}
      aria-label="ZUMI, tu amigo del clima"
      className={`portada-zumi inmersiva relative -mx-4 -mt-3 overflow-hidden ${urgente ? 'con-alerta' : ''} ${charm ? 'modo-charm' : ''}`}
      // Charm: el alto mínimo es la pantalla; en celulares bajos crece (nunca se superpone nada).
      style={charm ? { minHeight: alto ? `${alto}px` : 'calc(100svh - 9rem)', display: 'flex', flexDirection: 'column' } : { height: alto ? `${alto}px` : 'calc(100svh - 9rem)' }}
    >
      {charm ? (
        <div className="relative z-[2] flex flex-1 flex-col" style={alto && hud ? { '--cabe': `${alto - hud}px` } : undefined}>
          <ZumiCharm
            temperatura={ahora?.temperatura}
            llueve={escena === 'lluvia'}
            alerta={escena === 'alerta'}
            globo={globo}
            onTocar={tocarCharm}
            onPreguntar={onPreguntar}
            onAbrir={(f) => abrirFuncion(f)}
            onLlamar={onLlamar}
          />
        </div>
      ) : presencia === 'looks' ? (
        <ZumiLooks onTocar={tocarCharm} />
      ) : (
        <>
          {/* ZUMI a pantalla completa, cara a cara: la cámara se acerca y los controles van sobre el video */}
          <div ref={respiro} className="zumi-respira absolute inset-0">
            <ZumiCine escena={escena} estado={suena && !pelicula ? 'hablando' : 'reposo'} gesto={gesto} posicion={[0.5, 0.45]} encuadre={ENCUADRE} zoom={1.1} zona={0.66} className="escenario-zumi-lienzo" />
          </div>
          {animo && (
            <div className="animo-zumi pointer-events-none absolute inset-0" data-animo={animo} aria-hidden="true">
              {animo === 'sueno' && (
                <span className="animo-zzz">
                  <i>z</i>
                  <i>z</i>
                  <i>Z</i>
                </span>
              )}
              {animo === 'viento' && (
                <span className="animo-hojas">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </div>
          )}
          <div className="escenario-velo pointer-events-none absolute inset-0" aria-hidden="true" />
        </>
      )}

      {pelicula && (
        <div className="pelicula-portada absolute inset-0 z-[4] bg-black">
          <video
            key={pelicula}
            src={`${RUTA_CINE}${pelicula}.mp4`}
            poster={`${RUTA_CINE}${pelicula}.webp`}
            autoPlay
            muted
            playsInline
            onEnded={() => setPelicula(null)}
            onError={() => setPelicula(null)}
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 40%' }}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pt-24 pb-7">
            <p className="text-[13px] font-semibold text-white/70">{PELICULAS[pelicula].titulo}</p>
            <p className="pelicula-subtitulo mt-1 text-[19px] leading-snug font-bold text-white">{PELICULAS[pelicula].texto}</p>
          </div>
          <button type="button" onClick={() => setPelicula(null)} aria-label="Cerrar el video" className="vidrio absolute top-3 right-3 grid size-11 place-items-center rounded-full">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}

      {/* Cómo ver a ZUMI: Charm (vivo, dibujado en tiempo real) o Cine (videos) */}
      <div role="group" aria-label="Cómo ver a ZUMI" className="vidrio absolute top-3 left-[3.6rem] z-10 flex rounded-full p-1 text-[12.5px] font-semibold">
        {[
          ['charm', 'Charm'],
          ['cine', 'Cine'],
          ['looks', 'Looks'],
        ].map(([v, t]) => (
          <button key={v} type="button" aria-pressed={presencia === v} onClick={() => cambiarPresencia(v)} className={`min-h-9 rounded-full px-3 ${presencia === v ? 'bg-white text-black' : 'text-white/80'}`}>
            {t}
          </button>
        ))}
      </div>

      {/* Música de fondo: encender / apagar */}
      <button
        type="button"
        onClick={() => activarMusica(!musica)}
        aria-pressed={musica}
        aria-label={musica ? 'Apagar la música de fondo' : 'Encender la música de fondo'}
        className="vidrio absolute top-3 left-3 z-10 grid size-11 place-items-center rounded-full active:scale-95"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 18V5l11-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="17" cy="16" r="3" />
          {!musica && <path d="M3 3l18 18" />}
        </svg>
        {musica && <span className="nota-viva absolute -top-0.5 -right-0.5 size-2 rounded-full bg-vivo" aria-hidden="true" />}
      </button>

      {/* Tocar a ZUMI */}
      {!charm && <button type="button" onClick={tocarZumi} aria-label="Tocar a ZUMI" className="absolute inset-x-[20%] top-[14%] bottom-[44%] z-[1] rounded-[40%] focus-visible:outline-4" />}

      {/* Lo que dice ZUMI */}
      {!charm && presencia !== 'looks' && !conversando && <button
        type="button"
        onClick={() => (urgente ? onLlamar() : reaccion ? setReaccion(null) : pregunta ? setPregunta(null) : setK((x) => (x + 1) % frases.length))}
        className={`globo-escenario absolute top-[3.7rem] left-[28%] z-[2] rounded-3xl rounded-bl-md px-3.5 py-2 text-left text-[15px] leading-snug ${SRZ ? 'right-[4.6rem]' : 'right-3'}`}
        aria-live="polite"
      >
        <span key={globo} className="globo-texto block">{globo}</span>
      </button>}
      {!charm && presencia !== 'looks' && !conversando && SRZ && (
        <button
          type="button"
          onPointerDown={empezarAudio}
          onPointerUp={soltarAudio}
          onPointerLeave={soltarAudio}
          onPointerCancel={soltarAudio}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Responder a ZUMI con un audio (mantén apretado)"
          className={`boton-audio absolute top-[3.7rem] right-3 z-[3] grid size-[3.25rem] touch-none place-items-center rounded-full select-none ${grabando ? 'grabando' : ''}`}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
        </button>
      )}

      {/* Telemetría y acciones, sobre el video */}
      <div ref={hudRef} className={`portada-acciones hud-zumi ${charm ? 'relative' : 'absolute inset-x-0 bottom-0'} z-[3] px-4 pb-1 text-white`}>
        {conversando && (
          <SaludoZumi
            datos={datos}
            quien={quien}
            onPreguntar={onPreguntar}
            onEscuchar={onEscuchar}
            onGesto={(paso) => setGesto(`${{ hola: 'saludo', bien: 'celebra', preocupado: 'explica', avisos: 'explica', listo: 'celebra' }[paso] ?? 'saludo'}:${Date.now()}`)}
            onCerrar={() => setConversando(false)}
            onFamilia={() => abrirFuncion('familia')}
          />
        )}
        {/* El clima ya está arriba (en la barra): aquí solo una línea discreta, para que ZUMI se vea entero */}
        {!conversando && ahora?.texto && (
          <p className="mb-2 flex items-center gap-2 text-[14.5px] font-semibold text-white/85 [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">
            <span className="punto-vivo" aria-hidden="true" />
            <span className="truncate">
              {ahora.texto}
              {hoy ? ` · ↑${grados(hoy.max)} ↓${grados(hoy.min)}` : ''}
            </span>
          </p>
        )}
        {!conversando && (<>
        <div className="-mx-4 mb-2.5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <button type="button" onClick={() => viajar()} className="chip-escenario chip-viaje shrink-0">
            Viaja con ZUMI ↗
          </button>
          <button
            type="button"
            onClick={() => compartirClima({ escena, comuna: datos.comuna?.nombre ?? datos.nombreComuna, temperatura: ahora?.temperatura, texto: ahora?.texto, max: hoy?.max, min: hoy?.min, frase: frases[1] ?? frases[0] }).catch(() => {})}
            className="chip-escenario shrink-0"
          >
            Compartir
          </button>
          {consejo && onPelicula && (
            <button type="button" onClick={() => onPelicula(consejo)} className="chip-escenario shrink-0">
              ▶ {PELICULAS[consejo].titulo}
            </button>
          )}
          {PREGUNTAS.slice(0, 2).map((p) => (
            <button key={p} type="button" onClick={() => onPreguntar(p)} className="chip-escenario shrink-0">
              {p}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {puedeLlamar && (
            <button type="button" onClick={onLlamar} className="boton-primario flex-1 px-3 text-[17px] whitespace-nowrap">
              <span className="onda-zumi" aria-hidden="true">
                <i /><i /><i /><i />
              </span>
              Hablar con ZUMI
            </button>
          )}
          <button
            type="button"
            onClick={onEscuchar}
            aria-label="Escuchar el reporte de ZUMI"
            className={`boton-linea px-5 text-[16px] ${puedeLlamar ? '' : 'flex-1'}`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
            </svg>
            {puedeLlamar ? 'Reporte' : 'Escuchar a ZUMI'}
          </button>
        </div>
        </>)}
        <button type="button" onClick={bajar} className="rotulo mx-auto mt-1 flex min-h-7 items-center gap-1.5 !text-white/65" aria-label="Ver las funciones">
          Funciones
          <svg width="12" height="12" viewBox="0 0 12 12" className="flecha-baja" aria-hidden="true">
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </section>
  )
}
