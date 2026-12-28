// «ZUMI: Ciudad Segura» — la pantalla del juego: la presentación (elegir ciudad y luz), el mundo 3D
// (services/ciudad3d.js) con su HUD, las fichas de misión, las preguntas de la brigada, los resultados,
// el joystick, la cámara con el dedo derecho, los sonidos y la voz de ZUMI.
// Los puntos que ganas aquí suman al nivel de ZUMI (services/cuidado.js).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EXPERTAS, MUNDO, crearCiudad, manzanas } from '../services/ciudad3d'
import { CIUDADES, ORDEN_CIUDADES, ciudadDe } from '../services/juego/ciudades'
import { cargar, guardarEstado, nivelDe } from '../services/cuidado'
import { callar, hablar } from '../services/narrador'
import { luzDelDia } from '../services/momento'
import { musicaDeEscena, tocarUnaVez } from '../services/musica'
import { Icono, Medallas } from './juego/Iconos'
import { LIBRE, fichaDe } from './juego/fichas'

const CLAVE = 'ac:zumi:ciudad'
const leer = () => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE)) ?? {}
  } catch {
    return {}
  }
}
const guardar = (d) => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ ...leer(), ...d }))
  } catch {
    /* sin almacenamiento */
  }
}
/** El avance de cada ciudad: { mision, medallas }. Lo jugado antes de que hubiera ciudades queda en Linares. */
const leerProgreso = () => {
  const d = leer()
  return d.progreso ?? { linares: { mision: d.mision ?? 0, medallas: d.medallas ?? {} } }
}
const guardarProgreso = (id, cambio) => {
  const p = leerProgreso()
  p[id] = { ...p[id], ...cambio }
  guardar({ progreso: p })
  return p
}
const sumar = (p) => Object.values(p).reduce((a, c) => a + Object.values(c.medallas ?? {}).reduce((x, y) => x + y, 0), 0)
const vibrar = (p) => {
  try {
    navigator.vibrate?.(p)
  } catch {
    /* sin vibración */
  }
}

// ---- Sonidos (WebAudio, sin archivos)
let ctx = null
const audio = () => {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  } catch {
    return null
  }
}
function tono(notas, { tipo = 'triangle', paso = 0.09, vol = 0.16, largo = 0.26 } = {}) {
  const c = audio()
  if (!c) return
  notas.forEach((f, i) => {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = tipo
    o.frequency.value = f
    const t = c.currentTime + i * paso
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + largo)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + largo + 0.05)
  })
}
/** Retumbo del sismo (ruido grave) y, en el tsunami, sirena. Devuelve cómo apagarlo. */
function alarma(sirena) {
  const c = audio()
  if (!c) return () => {}
  const g = c.createGain()
  g.gain.value = 0.0001
  g.gain.exponentialRampToValueAtTime(sirena ? 0.07 : 0.5, c.currentTime + 0.4)
  g.connect(c.destination)
  const nodos = []
  if (sirena) {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    const l = c.createOscillator()
    const lg = c.createGain()
    l.frequency.value = 0.35
    lg.gain.value = 260
    o.frequency.value = 620
    l.connect(lg).connect(o.frequency)
    o.connect(g)
    o.start()
    l.start()
    nodos.push(o, l)
  } else {
    const n = c.sampleRate * 2
    const b = c.createBuffer(1, n, c.sampleRate)
    const d = b.getChannelData(0)
    let u = 0
    for (let i = 0; i < n; i++) {
      u = (u + 0.02 * (Math.random() * 2 - 1)) / 1.02
      d[i] = u * 3.5
    }
    const f = c.createBufferSource()
    f.buffer = b
    f.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 130
    f.connect(lp).connect(g)
    f.start()
    nodos.push(f)
  }
  return () => {
    try {
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.5)
      setTimeout(() => nodos.forEach((x) => x.stop()), 600)
    } catch {
      /* ya apagado */
    }
  }
}

// colores de la bici: cada uno se abre al juntar esas medallas en total
const BICIS = [['#00b8a9', 0, 'turquesa'], ['#ff5252', 3, 'roja'], ['#ffd23f', 6, 'amarilla'], ['#7c5cff', 10, 'morada'], ['#ff7ab8', 15, 'rosada'], ['#f5f5f5', 20, 'blanca']]
const TACTIL = typeof matchMedia === 'undefined' || matchMedia('(pointer: coarse)').matches
const LUCES = [['auto', 'Como afuera', 'mirar'], ['dia', 'Día', 'sol'], ['atardecer', 'Atardecer', 'ocaso'], ['noche', 'Noche', 'luna']]
const mezclar = (a) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

function Minimapa({ juego, agua }) {
  const lienzo = useRef(null)
  useEffect(() => {
    const cv = lienzo.current
    const g = cv.getContext('2d')
    const L = 132
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = cv.height = L * dpr
    const bloques = manzanas()
    const k = L / (MUNDO.max - MUNDO.min)
    const px = (v) => (v - MUNDO.min) * k
    let raf = 0
    const pintar = () => {
      raf = requestAnimationFrame(pintar)
      const m = juego.current?.mapa()
      if (!m) return
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, L, L)
      g.fillStyle = 'rgb(18 32 24 / 0.82)'
      g.fillRect(0, 0, L, L)
      g.fillStyle = agua
      g.fillRect(0, 0, px(m.ola ?? MUNDO.mar), L)
      g.fillStyle = 'rgb(255 255 255 / 0.2)'
      for (const b of bloques) g.fillRect(px(b.x - 10), px(b.z - 10), 20 * k, 20 * k)
      if (m.fuego != null) {
        g.fillStyle = 'rgb(255 106 26 / 0.8)'
        g.fillRect(px(m.fuego), 0, L - px(m.fuego), L)
      }
      if (m.humo) {
        g.fillStyle = 'rgb(200 200 200 / 0.75)'
        for (const [hx, hz] of m.humo) {
          g.beginPath()
          g.arc(px(hx), px(hz), m.radioHumo * k, 0, 7)
          g.fill()
        }
        g.fillStyle = '#39d98a'
        g.fillRect(px(m.costa) - 1, 0, 2, L)
      }
      if (m.pozas) {
        g.fillStyle = '#7ab8ff'
        for (const [x, z] of m.pozas) {
          g.beginPath()
          g.arc(px(x), px(z), m.radioPoza * k, 0, 7)
          g.fill()
        }
        g.fillStyle = '#ffc400'
        for (const [x, z] of m.cables) g.fillRect(px(x) - 2.5, px(z) - 2.5, 5, 5)
      }
      if (m.pilas) {
        g.fillStyle = '#35b6ff'
        for (const q of m.pilas) {
          g.beginPath()
          g.arc(px(q.x), px(q.z), 3, 0, 7)
          g.fill()
        }
      }
      g.fillStyle = 'rgb(255 255 255 / 0.75)'
      for (const a of m.autos) g.fillRect(px(a.x) - 1, px(a.z) - 1, 2, 2)
      g.fillStyle = 'rgb(57 217 138 / 0.35)'
      g.beginPath()
      g.arc(px(MUNDO.cerro.x), px(MUNDO.cerro.z), MUNDO.cerro.r * k, 0, 7)
      g.arc(px(0), px(0), MUNDO.plaza.r * k, 0, 7)
      g.fill()
      for (const q of m.portales ?? []) {
        g.fillStyle = '#' + q.color.toString(16).padStart(6, '0')
        g.fillRect(px(q.x) - 1.5, px(q.z) - 1.5, 3, 3)
      }
      if (m.bici) {
        g.fillStyle = '#00d6c4'
        g.fillRect(px(m.bici.x) - 2.5, px(m.bici.z) - 2.5, 5, 5)
      }
      const late = 3.2 + Math.sin(performance.now() / 220) * 1.1
      for (const t of m.metas) {
        g.fillStyle = t.c
        g.beginPath()
        g.arc(px(t.x), px(t.z), late, 0, 7)
        g.fill()
      }
      // ZUMI: una flecha que apunta hacia donde camina
      g.save()
      g.translate(px(m.x), px(m.z))
      g.rotate(-m.dir + Math.PI)
      g.fillStyle = '#ff7a3c'
      g.strokeStyle = '#fff'
      g.lineWidth = 1.2
      g.beginPath()
      g.moveTo(0, -6)
      g.lineTo(4.5, 5)
      g.lineTo(0, 2.5)
      g.lineTo(-4.5, 5)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
    }
    raf = requestAnimationFrame(pintar)
    return () => cancelAnimationFrame(raf)
  }, [juego, agua])
  return <canvas ref={lienzo} className="size-[104px] rounded-[20px] ring-2 ring-white/30 sm:size-[132px]" aria-hidden="true" />
}

export default function CiudadZumi({ onCerrar }) {
  const lienzo = useRef(null)
  const juego = useRef(null)
  const [progreso, setProgreso] = useState(leerProgreso)
  const [ciudadId, setCiudadId] = useState(() => {
    const id = leer().ciudad
    return CIUDADES[id] && CIUDADES[id].pide <= sumar(leerProgreso()) ? id : 'linares'
  })
  const [luzElegida, setLuzElegida] = useState(() => leer().luz ?? 'auto')
  const luz = luzElegida === 'auto' ? luzDelDia() : luzElegida
  const [portada, setPortada] = useState(true)
  const [cargando, setCargando] = useState(true)
  const [mision, setMision] = useState({ titulo: '', sub: '', n: 0 })
  const [ficha, setFicha] = useState(null) // número de la misión que se está por empezar
  const [pregunta, setPregunta] = useState(null) // caso de la brigada
  const [elegida, setElegida] = useState(null)
  const [prog, setProg] = useState(null)
  const [seg, setSeg] = useState(null)
  const [cartel, setCartel] = useState(null) // resultado: { tipo: 'logro'|'fallo', texto, xp, … }
  const [cerca, setCerca] = useState(null)
  const [rumbo, setRumbo] = useState(null) // metros a la meta más cercana
  const [aire, setAire] = useState(null) // { v: 0 a 1, rotulo }: aire, batería o frescura según la misión
  const [golpe, setGolpe] = useState(false)
  const [menu, setMenu] = useState(false)
  const [tope, setTope] = useState(() => leer().tope ?? leer().mision ?? 0) // hasta qué misión llegó
  const [cuenta, setCuenta] = useState(null) // 3, 2, 1, ¡ya!
  const [tiempos, setTiempos] = useState(() => leer().tiempos ?? {}) // mejor tiempo de la carrera
  const [bici, setBici] = useState(() => leer().bici ?? BICIS[0][0])
  const [frase, setFrase] = useState(null)
  const [mudo, setMudo] = useState(false)
  const [sinWebgl, setSinWebgl] = useState(false)
  const [xp, setXp] = useState(() => cargar().xp ?? 0)
  const [controles, setControles] = useState(() => !leer().visto)
  const mudoRef = useRef(false)
  mudoRef.current = mudo
  const jugando = useRef(false) // ya tocó «Jugar»: desde ahí suena la música del juego
  const detenido = useRef(false) // hay una ficha o el menú encima: el mundo espera
  const palo = useRef(null)
  const perilla = useRef(null)

  useEffect(() => {
    let apagar = () => {}
    let tFrase = 0
    let tCuenta = 0
    const decir = (texto) => {
      setFrase(texto)
      clearTimeout(tFrase)
      tFrase = setTimeout(() => setFrase(null), Math.max(4000, texto.length * 75))
      if (!mudoRef.current) hablar([texto]).catch(() => {})
    }
    const alEvento = (e) => {
      if (e.tipo === 'mision') {
        setMision(e)
        setCartel(null)
        setPregunta(null)
        // antes de cada misión, su ficha: el reloj no corre mientras se lee
        if (e.n !== LIBRE) {
          setFicha(e.n)
          detenido.current = true
          setTimeout(() => detenido.current && juego.current?.pausar(true), 60)
        }
      } else if (e.tipo === 'pregunta') {
        tono([659, 784])
        setElegida(null)
        setPregunta({ ...e, orden: mezclar([0, 1, 2]) })
        decir(`${e.quien} ${e.que} ¿Qué haces?`)
      }
      else if (e.tipo === 'progreso') setProg(e.n == null ? null : e)
      else if (e.tipo === 'tiempo') {
        setSeg(e.seg)
        // corre el reloj → la música aprieta; se acaba → vuelve el tema del juego
        if (jugando.current && !mudoRef.current) musicaDeEscena(e.seg != null ? 'tension' : 'juego')
        if (e.seg != null && e.seg <= 5 && e.seg > 0) tono([880], { tipo: 'square', vol: 0.08, largo: 0.12 })
      } else if (e.tipo === 'decir') decir(e.texto)
      else if (e.tipo === 'recoger') {
        tono([784, 1047])
        vibrar(30)
      } else if (e.tipo === 'estrella') {
        tono([1047, 1319], { largo: 0.18 })
        vibrar(15)
        if (e.n === e.de) decir('¡Juntaste todas las estrellas! Eres el héroe de la ciudad.')
      } else if (e.tipo === 'bici') tono(e.arriba ? [523, 784] : [784, 523], { largo: 0.15 })
      else if (e.tipo === 'cerca') setCerca(e.que)
      else if (e.tipo === 'rumbo') setRumbo(e.m)
      else if (e.tipo === 'cuenta') {
        clearTimeout(tCuenta)
        setCuenta(e.n)
        if (e.n === 0) tCuenta = setTimeout(() => setCuenta(null), 800)
        if (e.n != null && !mudoRef.current) tono([e.n ? 440 : 880], { tipo: 'square', vol: 0.09, largo: e.n ? 0.15 : 0.45 })
      } else if (e.tipo === 'susto') tono([988, 740, 988], { largo: 0.1, paso: 0.06, vol: 0.1 })
      else if (e.tipo === 'poza') tono([300, 210, 260], { tipo: 'sine', largo: 0.2, paso: 0.05, vol: 0.16 })
      else if (e.tipo === 'aire') {
        setAire(e.v == null ? null : { v: e.v, rotulo: e.rotulo ?? 'Aire' })
        if (e.humo) vibrar(20)
      } else if (e.tipo === 'salto') tono([392, 587], { largo: 0.12, paso: 0.05, vol: 0.1 })
      else if (e.tipo === 'bocina') tono([415, 415], { tipo: 'square', vol: 0.05, largo: 0.16, paso: 0.2 })
      else if (e.tipo === 'caida') e.cerca && tono([110, 82], { tipo: 'sawtooth', vol: 0.12, largo: 0.18, paso: 0.04 })
      else if (e.tipo === 'golpe') {
        tono([196, 147, 98], { tipo: 'square', vol: 0.14, largo: 0.2, paso: 0.07 })
        vibrar([120, 60, 200])
        setGolpe(true)
        setTimeout(() => setGolpe(false), 500)
      } else if (e.tipo === 'guardar') {
        const t = Math.max(leer().tope ?? 0, e.mision)
        guardar({ tope: t })
        setTope(t)
        setProgreso(guardarProgreso(ciudadId, { mision: e.mision }))
      }
      else if (e.tipo === 'temblor') {
        apagar()
        apagar = e.activo && !mudoRef.current ? alarma(e.sirena) : () => {}
        if (e.activo) vibrar([300, 120, 300, 120, 500])
      } else if (e.tipo === 'logro') {
        if (mudoRef.current) tono([523, 659, 784, 1047])
        else tocarUnaVez('victoria')
        if (jugando.current && !mudoRef.current) musicaDeEscena('juego')
        vibrar([40, 60, 120])
        // los puntos suman al nivel de ZUMI
        const c = cargar()
        c.xp = (c.xp ?? 0) + e.xp
        guardarEstado(c)
        setXp(c.xp)
        // se guarda la mejor marca de cada misión en esta ciudad
        const antes = leerProgreso()
        const mm = { ...(antes[ciudadId]?.medallas ?? {}) }
        mm[e.mision] = Math.max(mm[e.mision] ?? 0, e.medallas)
        const ahora = guardarProgreso(ciudadId, { medallas: mm })
        setProgreso(ahora)
        const abre = ORDEN_CIUDADES.find((id) => CIUDADES[id].pide > sumar(antes) && CIUDADES[id].pide <= sumar(ahora))
        let record = false
        if (e.seg != null) {
          const tt = leer().tiempos ?? {}
          record = tt[e.mision] == null || e.seg < tt[e.mision]
          if (record) {
            tt[e.mision] = e.seg
            guardar({ tiempos: tt })
            setTiempos(tt)
          }
        }
        setAire(null)
        setCartel({ tipo: 'logro', n: e.mision, texto: e.texto, xp: e.xp, medallas: e.medallas, record, seg: e.seg, abre })
        decir(e.texto)
      } else if (e.tipo === 'fallo') {
        if (jugando.current && !mudoRef.current) musicaDeEscena('juego')
        tono([330, 262], { tipo: 'sawtooth', vol: 0.1, largo: 0.4, paso: 0.2 })
        setCartel({ tipo: 'fallo', texto: e.texto })
        decir(e.texto)
      }
    }
    setCargando(true)
    // un respiro para que se pinte «preparando la ciudad» antes del trabajo pesado
    const espera = setTimeout(() => {
      try {
        // ZUMI juega con el look que elegiste en la app
        let look = null
        try {
          look = localStorage.getItem('ac:zumi-look')
        } catch {
          /* sin almacenamiento */
        }
        juego.current = crearCiudad(lienzo.current, {
          ciudad: ciudadId,
          momento: luz,
          portada: true,
          fina: (navigator.deviceMemory ?? 8) >= 4,
          guardado: { ...leer(), mision: leerProgreso()[ciudadId]?.mision ?? 0 },
          onEvento: alEvento,
          modelo: `${import.meta.env.BASE_URL}zumi/3d/zumi.glb`,
          look,
        })
        juego.current.pintarBici(leer().bici ?? BICIS[0][0])
        if (location.search.includes('prueba')) window.__ciudad = juego.current
      } catch (e) {
        console.error(e)
        setSinWebgl(true)
      }
      setCargando(false)
    }, 80)
    // teclado (computador): flechas o WASD, Shift corre, Espacio salta, E sube/baja de la bici
    const teclas = new Set()
    const aplicar = () => {
      const x = (teclas.has('d') || teclas.has('arrowright') ? 1 : 0) - (teclas.has('a') || teclas.has('arrowleft') ? 1 : 0)
      const y = (teclas.has('w') || teclas.has('arrowup') ? 1 : 0) - (teclas.has('s') || teclas.has('arrowdown') ? 1 : 0)
      juego.current?.mando(-x, y)
      juego.current?.correr(teclas.has('shift'))
    }
    const baja = (e) => {
      const t = e.key.toLowerCase()
      if (detenido.current || e.target.closest?.('button')) return
      if (t === 'e' || t === ' ') {
        e.preventDefault()
        if (!e.repeat) t === 'e' ? juego.current?.accion() : juego.current?.saltar()
        return
      }
      teclas.add(t)
      aplicar()
    }
    const sube = (e) => {
      teclas.delete(e.key.toLowerCase())
      aplicar()
    }
    window.addEventListener('keydown', baja)
    window.addEventListener('keyup', sube)
    const oculto = () => juego.current?.pausar(document.hidden || detenido.current)
    document.addEventListener('visibilitychange', oculto)
    return () => {
      clearTimeout(espera)
      window.removeEventListener('keydown', baja)
      window.removeEventListener('keyup', sube)
      document.removeEventListener('visibilitychange', oculto)
      clearTimeout(tFrase)
      clearTimeout(tCuenta)
      apagar()
      juego.current?.destruir()
      juego.current = null
    }
  }, [ciudadId, luz])

  useEffect(
    () => () => {
      callar()
      musicaDeEscena(null)
    },
    [],
  )


  // Joystick: aparece donde pones el dedo (mitad izquierda de la pantalla)
  const dedo = useRef(null)
  const alTocar = (e) => {
    if (dedo.current != null) return
    dedo.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    audio()
    if (palo.current) {
      palo.current.style.left = `${e.clientX}px`
      palo.current.style.top = `${e.clientY}px`
      palo.current.style.opacity = '1'
    }
  }
  const alMover = (e) => {
    const d = dedo.current
    if (!d || d.id !== e.pointerId) return
    const R = 56
    let x = (e.clientX - d.x) / R
    let y = (e.clientY - d.y) / R
    const m = Math.hypot(x, y)
    if (m > 1) {
      x /= m
      y /= m
    }
    if (perilla.current) perilla.current.style.transform = `translate(${x * R}px, ${y * R}px)`
    juego.current?.mando(-x, -y)
    juego.current?.correr(m > 0.92)
  }
  const alSoltar = (e) => {
    if (dedo.current?.id !== e.pointerId) return
    dedo.current = null
    juego.current?.mando(0, 0)
    juego.current?.correr(false)
    if (palo.current) palo.current.style.opacity = '0'
    if (perilla.current) perilla.current.style.transform = ''
  }

  // La cámara: arrastrando el dedo (o el mouse) por la derecha se mira alrededor
  const ojo = useRef(null)
  const ojoToca = (e) => {
    if (ojo.current != null) return
    ojo.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const ojoMueve = (e) => {
    const o = ojo.current
    if (!o || o.id !== e.pointerId) return
    juego.current?.girar((e.clientX - o.x) * 0.0075, (e.clientY - o.y) * 0.005)
    o.x = e.clientX
    o.y = e.clientY
  }
  const ojoSuelta = (e) => ojo.current?.id === e.pointerId && (ojo.current = null)

  const ciudad = ciudadDe(ciudadId)
  const nivel = nivelDe(xp)
  const total = sumar(progreso)
  const medallas = progreso[ciudadId]?.medallas ?? {}
  const pendiente = progreso[ciudadId]?.mision ?? 0
  const f = fichaDe(mision.n, ciudad)
  const encima = ficha != null || cartel || pregunta || menu

  const jugar = (n) => {
    audio()
    jugando.current = true
    if (!mudo) musicaDeEscena('juego')
    guardar({ ciudad: ciudadId, luz: luzElegida })
    setPortada(false)
    setMenu(false)
    detenido.current = false
    juego.current?.pausar(false)
    juego.current?.jugar(n)
  }
  const empezar = () => {
    setFicha(null)
    if (controles) {
      setControles(false)
      guardar({ visto: true })
    }
    detenido.current = false
    juego.current?.pausar(false)
  }
  const abrirMenu = (si) => {
    setMenu(si)
    detenido.current = si || portada
    if (!portada) juego.current?.pausar(si)
  }
  const resultado = (que) => {
    setCartel(null)
    callar()
    juego.current?.[que]()
  }
  const responder = () => {
    const bien = elegida === 0
    setPregunta(null)
    juego.current?.responder(bien)
  }
  const elegir = (i) => {
    if (elegida != null) return
    setElegida(i)
    tono(i === 0 ? [659, 784, 1047] : [330, 262], i === 0 ? {} : { tipo: 'sawtooth', vol: 0.08 })
    if (!mudo) hablar([pregunta.porque]).catch(() => {})
  }
  const alternarSonido = () => {
    musicaDeEscena(mudo && jugando.current ? 'juego' : null)
    setMudo((m) => !m)
    callar()
  }

  /** Una fila del menú: la misión, si está abierta y sus medallas en esta ciudad. */
  const fila = (n, abierta, nota) => {
    const q = fichaDe(n, ciudad)
    return (
      <li key={n}>
        <button type="button" disabled={!abierta} onClick={() => jugar(n)} className={`juego-fila ${!portada && n === mision.n ? 'juego-fila-actual' : ''}`} style={{ '--tono': q.color }}>
          <span className="juego-insignia size-11">
            <Icono n={abierta ? q.icono : 'candado'} />
          </span>
          <span className="min-w-0 flex-1">
            {q.nombre}
            {nota && <span className="block text-[14px] leading-snug font-medium text-white/70">{nota}</span>}
          </span>
          {n !== LIBRE && abierta && <Medallas n={medallas[n] ?? 0} tam="size-[18px]" />}
        </button>
      </li>
    )
  }

  return createPortal(
    <div className="ciudad-zumi fixed inset-0 z-[1200] overflow-hidden bg-[#0b1a22] text-white select-none" style={{ '--acento': ciudad.acento }} role="dialog" aria-modal="true" aria-label="ZUMI: Ciudad Segura, el juego">
      {/* cada ciudad estrena lienzo: el anterior suelta su memoria de video */}
      <canvas key={`${ciudadId}-${luz}`} ref={lienzo} className="absolute inset-0 h-full w-full touch-none" />
      {sinWebgl ? (
        <div className="absolute inset-0 grid place-items-center p-8 text-center">
          <div>
            <p className="text-[18px]">Este teléfono no puede mostrar el juego en 3D. Prueba actualizando el navegador.</p>
            <button type="button" onClick={onCerrar} className="juego-principal mt-5 px-8">Volver</button>
          </div>
        </div>
      ) : (
        <>
          {cargando && (
            <div className="absolute inset-0 grid place-items-center bg-[#0b1a22]" role="status">
              <div className="text-center">
                <div className="juego-carga mx-auto" aria-hidden="true" />
                <p className="mt-4 text-[17px] font-semibold text-white/85">Preparando {ciudad.nombre}</p>
              </div>
            </div>
          )}

          {portada && (
            <div className="juego-portada absolute inset-0 flex flex-col">
              <div className="juego-arriba flex items-start justify-between p-4">
                <h1 className="juego-titulo">
                  <span>Ciudad</span>
                  <span>Segura</span>
                </h1>
                <button type="button" onClick={onCerrar} aria-label="Salir del juego" className="juego-redondo">
                  <Icono n="cerrar" />
                </button>
              </div>
              <div className="juego-abajo mt-auto w-full max-w-xl self-center lg:max-w-4xl">
                <div className="flex items-end justify-between px-4">
                  <div>
                    <p className="text-[34px] leading-none font-black">{ciudad.nombre}</p>
                    <p className="mt-1 text-[16px] leading-snug text-white/90">{ciudad.lema}</p>
                  </div>
                  <p className="flex items-center gap-1 text-[18px] font-black tabular-nums" aria-label={`${total} medallas en total`}>
                    <Medallas n={3} tam="size-0 last:size-6" clase="pointer-events-none" />
                    {total}
                  </p>
                </div>
                <ul className="juego-ciudades mt-3" aria-label="Elige una ciudad">
                  {ORDEN_CIUDADES.map((id) => {
                    const c = CIUDADES[id]
                    const abierta = total >= c.pide
                    return (
                      <li key={id} ref={id === ciudadId ? (e) => e?.scrollIntoView({ block: 'nearest', inline: 'center' }) : null}>
                        <button type="button" disabled={!abierta || cargando} aria-pressed={id === ciudadId} onClick={() => setCiudadId(id)} className="juego-ciudad" style={{ '--tono': c.acento }}>
                          {!abierta && <Icono n="candado" clase="size-5" />}
                          <span className="block text-[16px] leading-tight font-bold">{c.nombre}</span>
                          <span className="block text-[13px] leading-tight text-white/75">{abierta ? c.zona.replace('Región de ', '').replace('Región del ', '').replace('Región ', '') : `Con ${c.pide} medallas`}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <div className="mt-3 flex gap-1.5 px-4" role="group" aria-label="Luz de la ciudad">
                  {LUCES.map(([id, nombre, icono]) => (
                    <button key={id} type="button" aria-pressed={luzElegida === id} disabled={cargando} onClick={() => setLuzElegida(id)} className="juego-luz">
                      <Icono n={icono} clase="size-5" />
                      <span>{nombre}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex gap-2.5 px-4">
                  <button type="button" disabled={cargando} onClick={() => jugar()} className="juego-principal flex-1">
                    <span className="block text-[21px] leading-tight font-black">Jugar</span>
                    <span className="block text-[14px] leading-tight font-semibold">{fichaDe(pendiente, ciudad).nombre}</span>
                  </button>
                  <button type="button" disabled={cargando} onClick={() => abrirMenu(true)} className="juego-segundo px-5">
                    Misiones
                  </button>
                </div>
              </div>
            </div>
          )}

          {!portada && (
            <>
              {/* izquierda: joystick donde pongas el dedo. derecha: mirar */}
              <div className="absolute inset-y-0 left-0 w-1/2 touch-none" onPointerDown={alTocar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar} />
              <div className="absolute inset-y-0 right-0 w-1/2 touch-none" onPointerDown={ojoToca} onPointerMove={ojoMueve} onPointerUp={ojoSuelta} onPointerCancel={ojoSuelta} />
              <div ref={palo} className="pointer-events-none fixed size-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 opacity-0 ring-2 ring-white/50 transition-opacity" aria-hidden="true">
                <div ref={perilla} className="absolute top-1/2 left-1/2 -mt-6 -ml-6 size-12 rounded-full bg-white/85" />
              </div>

              <div className="juego-arriba pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
                <div className="flex min-w-0 max-w-sm flex-1 flex-col items-start gap-2">
                  <div className="ciudad-panel flex w-full items-start gap-2.5 rounded-[20px] p-2.5" style={{ '--tono': f.color }}>
                    <span className="juego-insignia size-11">
                      <Icono n={f.icono} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] leading-tight font-black">{mision.titulo}</p>
                      <p className="mt-0.5 text-[14px] leading-snug text-white/85">{mision.sub}</p>
                      {prog && (
                        <div className="mt-2 flex gap-1" role="meter" aria-label="Avance" aria-valuemin={0} aria-valuemax={prog.de} aria-valuenow={prog.n}>
                          {prog.de <= 8 ? (
                            Array.from({ length: prog.de }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-300 ${i < prog.n ? 'bg-[var(--tono)]' : 'bg-white/20'}`} />)
                          ) : (
                            <>
                              <span className="mt-1.5 h-2 flex-1 overflow-hidden rounded-full bg-white/20">
                                <span className="block h-full rounded-full bg-[var(--tono)] transition-[width] duration-300" style={{ width: `${(prog.n / prog.de) * 100}%` }} />
                              </span>
                              <span className="ml-1 text-[14px] font-bold tabular-nums">
                                {prog.n}/{prog.de}
                              </span>
                            </>
                          )}
                        </div>
                      )}
                      {aire && (
                        <div className="mt-2 flex items-center gap-2" role="meter" aria-label={aire.rotulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(aire.v * 100)}>
                          <Icono n={aire.rotulo === 'Batería' ? 'pila' : aire.rotulo === 'Frescura' ? 'gota' : 'viento'} clase="size-5 shrink-0" />
                          <span className="text-[14px] font-bold">{aire.rotulo}</span>
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/20">
                            <div className={`h-full rounded-full transition-[width] duration-200 ${aire.v < 0.35 ? 'bg-[#ff5a4d]' : 'bg-[#7fd4ff]'}`} style={{ width: `${aire.v * 100}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {seg != null && (
                      <div className={`flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[24px] leading-tight font-black tabular-nums ${seg <= 8 ? 'ciudad-late bg-[#e53935]' : 'bg-black/60'}`} role="timer" aria-live="off">
                        <Icono n="reloj" clase="size-5" grosor={2.4} />
                        {seg}
                      </div>
                    )}
                    {rumbo != null && <span className="rounded-full bg-black/60 px-3 py-1.5 text-[15px] font-bold whitespace-nowrap tabular-nums">a {rumbo} m</span>}
                  </div>
                </div>
                <div className="pointer-events-auto flex flex-col items-end gap-2">
                  <div className="flex gap-1.5">
                    <button type="button" onClick={alternarSonido} aria-label={mudo ? 'Activar sonido' : 'Silenciar'} aria-pressed={mudo} className="juego-redondo">
                      <Icono n={mudo ? 'mudo' : 'sonido'} />
                    </button>
                    <button type="button" onClick={() => abrirMenu(true)} aria-label="Pausa y misiones" className="juego-redondo">
                      <Icono n="menu" />
                    </button>
                  </div>
                  <Minimapa juego={juego} agua={`#${ciudad.ola.color.toString(16).padStart(6, '0')}`} />
                </div>
              </div>

              {cuenta != null && ficha == null && (
                <div key={cuenta} className="ciudad-cartel pointer-events-none absolute inset-0 grid place-items-center text-[120px] leading-none font-black text-[#ffd23f] [text-shadow:0_6px_24px_rgb(0_0_0/0.6)]" aria-live="assertive">
                  {cuenta || '¡Ya!'}
                </div>
              )}

              {frase && !encima && (
                <p className="juego-frase pointer-events-none absolute left-1/2 w-[calc(100%-24px)] max-w-lg -translate-x-1/2" style={{ bottom: cerca ? 212 : 132 }} aria-live="polite">
                  {frase}
                </p>
              )}

              {!encima && (
                <div className="juego-abajo absolute right-4 bottom-5 flex flex-col items-end gap-3">
                  {cerca && (
                    <button type="button" onClick={() => juego.current?.accion()} className="ciudad-boton size-[72px] bg-[#0b9c90]">
                      <Icono n={cerca.startsWith('portal') ? fichaDe(Number(cerca.slice(6)), ciudad).icono : 'bici'} clase="size-7" />
                      {cerca.startsWith('portal') ? 'Entrar' : cerca === 'bici' ? 'Subir' : 'Bajar'}
                    </button>
                  )}
                  <div className="flex items-end gap-3">
                    <button type="button" onPointerDown={() => juego.current?.saltar()} className="ciudad-boton size-[72px] touch-none bg-[#6a4be8]">
                      <Icono n="saltar" clase="size-7" />
                      Saltar
                    </button>
                    <button
                      type="button"
                      onPointerDown={(e) => (e.currentTarget.setPointerCapture?.(e.pointerId), juego.current?.correr(true))}
                      onPointerUp={() => juego.current?.correr(false)}
                      onPointerCancel={() => juego.current?.correr(false)}
                      className="ciudad-boton size-[86px] touch-none bg-[#d9541e]"
                    >
                      <Icono n="correr" clase="size-8" />
                      Correr
                    </button>
                  </div>
                </div>
              )}
              {!encima && (
                <p className="juego-abajo pointer-events-none absolute bottom-3 left-4 max-w-[45%] text-[13px] leading-tight font-bold text-white/85 [text-shadow:0_1px_4px_rgb(0_0_0/0.7)]">
                  Nivel {nivel.numero}, {nivel.titulo}
                  <span className="block tabular-nums">{xp} XP</span>
                </p>
              )}
            </>
          )}

          {golpe && <div className="ciudad-golpe pointer-events-none absolute inset-0" aria-hidden="true" />}

          {/* la ficha: qué pasa, qué hay que hacer y a jugar */}
          {ficha != null && !menu && (
            <div className="juego-velo">
              <div className="juego-hoja" style={{ '--tono': fichaDe(ficha, ciudad).color }}>
                <div className="juego-banda">
                  <Icono n={fichaDe(ficha, ciudad).icono} clase="size-14" grosor={1.8} />
                  <div>
                    <p className="text-[27px] leading-[1.05] font-black">{mision.titulo}</p>
                    <p className="mt-1 text-[15px] font-semibold">{ficha < LIBRE ? `Misión ${ficha + 1} de ${LIBRE}, ${ciudad.nombre}` : EXPERTAS.includes(ficha) ? 'Misión experta' : 'Minijuego'}</p>
                  </div>
                </div>
                <div className="p-5">
                  <ul className="space-y-2.5 text-[17px] leading-snug">
                    {fichaDe(ficha, ciudad).hacer.map((t) => (
                      <li key={t} className="flex gap-2.5">
                        <Icono n="bien" clase="mt-0.5 size-5 shrink-0 text-[var(--tono)]" grosor={3} />
                        {t}
                      </li>
                    ))}
                  </ul>
                  {controles && (
                    <div className="mt-4 grid grid-cols-2 gap-2 text-center text-[15px] leading-snug">
                      <p className="rounded-2xl bg-white/10 p-3">
                        <Icono n="dedo" clase="mx-auto mb-1 size-7" />
                        {TACTIL ? 'Dedo izquierdo: caminar' : 'Flechas o WASD: caminar. Shift: correr'}
                      </p>
                      <p className="rounded-2xl bg-white/10 p-3">
                        <Icono n="mirar" clase="mx-auto mb-1 size-7" />
                        {TACTIL ? 'Dedo derecho: mirar alrededor' : 'Mouse a la derecha: mirar. Espacio: saltar'}
                      </p>
                    </div>
                  )}
                  <button type="button" autoFocus={!TACTIL} onClick={empezar} className="juego-principal mt-5 w-full text-[20px] font-black">
                    Empezar
                  </button>
                </div>
              </div>
            </div>
          )}

          {pregunta && (
            <div className="juego-velo">
              <div className="juego-hoja" style={{ '--tono': '#ff5c74' }}>
                <div className="p-5">
                  <p className="text-[14px] font-bold text-white/70">
                    Persona {pregunta.n} de {pregunta.de}
                  </p>
                  <p className="mt-1 text-[22px] leading-tight font-black">
                    {pregunta.quien} {pregunta.que}
                  </p>
                  <p className="mt-1 text-[17px] text-white/85">¿Qué haces?</p>
                  <div className="mt-4 space-y-2">
                    {pregunta.orden.map((i) => (
                      <button key={i} type="button" onClick={() => elegir(i)} aria-disabled={elegida != null} className={`juego-opcion ${elegida == null ? '' : i === 0 ? 'juego-opcion-bien' : i === elegida ? 'juego-opcion-mal' : 'opacity-45'}`}>
                        <span className="flex-1">{pregunta.op[i]}</span>
                        {elegida != null && (i === 0 || i === elegida) && <Icono n={i === 0 ? 'bien' : 'cerrar'} clase="size-6 shrink-0" grosor={3} />}
                      </button>
                    ))}
                  </div>
                  {elegida != null && (
                    <div aria-live="polite">
                      <p className="mt-4 text-[16px] leading-snug">{pregunta.porque}</p>
                      <button type="button" onClick={responder} className="juego-principal mt-4 w-full text-[19px] font-black">
                        Seguir
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {cartel && !menu && (
            <div className="juego-velo">
              <div className="juego-hoja ciudad-cartel" style={{ '--tono': cartel.tipo === 'logro' ? '#ffd23f' : '#ff7a6b' }}>
                <div className="p-6 text-center">
                  {cartel.tipo === 'logro' && <Medallas n={cartel.medallas} tam="size-16" clase="justify-center" />}
                  <p className="mt-2 text-[30px] leading-none font-black">{cartel.tipo === 'logro' ? '¡Misión cumplida!' : 'Casi. Otra vez'}</p>
                  <p className="mt-3 text-[17px] leading-snug text-white/95">{cartel.texto}</p>
                  {cartel.tipo === 'logro' && (
                    <p className="mt-3 text-[17px] font-bold text-[#ffd23f] tabular-nums">
                      +{cartel.xp} XP{cartel.seg != null && `, ${String(cartel.seg).replace('.', ',')} s`}
                      {cartel.record && ' (tu mejor tiempo)'}
                    </p>
                  )}
                  {cartel.tipo === 'logro' && fichaDe(cartel.n, ciudad).leccion && <p className="mt-4 rounded-2xl bg-white/10 p-3.5 text-left text-[16px] leading-snug">{fichaDe(cartel.n, ciudad).leccion}</p>}
                  {cartel.abre && (
                    <p className="mt-3 rounded-2xl p-3.5 text-[17px] leading-snug font-bold text-black" style={{ background: CIUDADES[cartel.abre].acento }}>
                      Abriste una ciudad nueva: {CIUDADES[cartel.abre].nombre}
                    </p>
                  )}
                  <div className="mt-5 flex gap-2.5">
                    {cartel.tipo === 'logro' && (
                      <button type="button" onClick={() => resultado('repetir')} className="juego-segundo flex-1">
                        Repetir
                      </button>
                    )}
                    <button type="button" autoFocus={!TACTIL} onClick={() => resultado('seguir')} className="juego-principal flex-[1.6] text-[19px] font-black">
                      {cartel.tipo === 'logro' ? 'Seguir' : 'Intentar de nuevo'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {menu && (
            <div className="juego-velo juego-velo-menu">
              <div className="juego-hoja">
                <div className="flex items-center justify-between p-5 pb-2">
                  <p className="text-[25px] leading-none font-black">{ciudad.nombre}</p>
                  <button type="button" onClick={() => abrirMenu(false)} aria-label="Cerrar" className="juego-redondo">
                    <Icono n="cerrar" />
                  </button>
                </div>
                <div className="px-5 pb-5">
                  <p className="text-[15px] leading-snug text-white/80">Cada misión da hasta 3 medallas por ciudad. Tienes {total}.</p>
                  <ul className="mt-3 space-y-1.5">{[0, 1, 2, 3, 4, 5].map((n) => fila(n, n <= tope))}</ul>
                  <h2 className="juego-seccion">Misiones expertas</h2>
                  <ul className="space-y-1.5">{EXPERTAS.map((n) => fila(n, tope >= LIBRE, tope >= LIBRE ? null : 'Se abre al terminar las 5 misiones'))}</ul>
                  <h2 className="juego-seccion">Minijuegos</h2>
                  <ul className="space-y-1.5">{[6, 7, 8].map((n) => fila(n, true, tiempos[n] != null ? `Tu mejor tiempo: ${String(tiempos[n]).replace('.', ',')} s` : null))}</ul>
                  <h2 className="juego-seccion">Tu bici</h2>
                  <div className="flex flex-wrap gap-2.5">
                    {BICIS.map(([color, pide, nombre]) => {
                      const abierta = total >= pide
                      return (
                        <button
                          key={color}
                          type="button"
                          disabled={!abierta}
                          aria-pressed={bici === color}
                          aria-label={abierta ? `Bici ${nombre}` : `Bici ${nombre}: se abre con ${pide} medallas`}
                          onClick={() => {
                            setBici(color)
                            guardar({ bici: color })
                            juego.current?.pintarBici(color)
                          }}
                          style={{ background: color }}
                          className={`grid size-12 place-items-center rounded-full text-[15px] font-black text-black ${abierta ? '' : 'opacity-40'} ${bici === color ? 'ring-4 ring-white' : ''}`}
                        >
                          {abierta ? '' : pide}
                        </button>
                      )
                    })}
                  </div>
                  {!portada && (
                    <div className="mt-6 space-y-2">
                      <button type="button" onClick={() => abrirMenu(false)} className="juego-principal w-full text-[19px] font-black">
                        Seguir jugando
                      </button>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            // a la presentación: se arma de nuevo la ciudad, con la cámara dando la vuelta
                            callar()
                            musicaDeEscena(null)
                            jugando.current = false
                            detenido.current = false
                            setMenu(false)
                            setFicha(null)
                            setCartel(null)
                            setPregunta(null)
                            setFrase(null)
                            setPortada(true)
                            juego.current?.pausar(false)
                            juego.current?.aPortada()
                          }}
                          className="juego-segundo flex-1"
                        >
                          Cambiar de ciudad
                        </button>
                        <button type="button" onClick={onCerrar} className="juego-segundo flex-1">
                          Salir del juego
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>,
    document.body,
  )
}
