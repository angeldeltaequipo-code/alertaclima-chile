// «ZUMI: Ciudad Segura» — la pantalla del juego: el mundo 3D (services/ciudad3d.js) con su HUD (misión,
// tiempo, progreso, minimapa), el joystick, los botones de correr y de la bici, los sonidos y la voz de ZUMI.
// Los puntos que ganas aquí suman al nivel de ZUMI (services/cuidado.js).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MINIJUEGOS, MUNDO, crearCiudad, manzanas } from '../services/ciudad3d'
import { cargar, guardarEstado, nivelDe } from '../services/cuidado'
import { callar, hablar } from '../services/narrador'
import { esDeDia } from '../services/momento'
import { musicaDeEscena, tocarUnaVez } from '../services/musica'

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

const NOMBRES = ['Arma tu mochila', 'Sismo', 'Vecinos', 'Tsunami', 'Incendio', 'Ciudad segura']
const LIBRE = NOMBRES.length - 1 // después de las 5 misiones, la ciudad queda libre para recorrer
const ICONO_MINI = { 6: '🚲', 7: '🐶', 8: '⛈️' }
// colores de la bici: cada uno se abre al juntar esas medallas en total
const BICIS = [['#00b8a9', 0, 'turquesa'], ['#ff5252', 3, 'roja'], ['#ffd23f', 6, 'amarilla'], ['#7c5cff', 10, 'morada'], ['#ff7ab8', 15, 'rosada'], ['#f5f5f5', 20, 'blanca']]
const Medallas = ({ n, clase = '' }) => (
  <span className={clase} role="img" aria-label={`${n} de 3 medallas`}>
    <span className="text-[#ffd23f]">{'★'.repeat(n)}</span>
    <span className="text-white/30">{'★'.repeat(3 - n)}</span>
  </span>
)

function Minimapa({ juego }) {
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
      g.fillStyle = '#2f8fd6'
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
  }, [juego])
  return <canvas ref={lienzo} className="size-[104px] rounded-2xl sm:size-[132px] ring-2 ring-white/25" aria-hidden="true" />
}

export default function CiudadZumi({ onCerrar }) {
  const lienzo = useRef(null)
  const juego = useRef(null)
  const [mision, setMision] = useState({ titulo: '', sub: '', n: 0 })
  const [prog, setProg] = useState(null)
  const [seg, setSeg] = useState(null)
  const [cartel, setCartel] = useState(null) // { tipo: 'logro'|'fallo', texto, xp }
  const [cerca, setCerca] = useState(null)
  const [rumbo, setRumbo] = useState(null) // metros a la meta más cercana
  const [aire, setAire] = useState(null) // en el incendio: cuánto aire le queda a ZUMI (0 a 1)
  const [golpe, setGolpe] = useState(false)
  const [menu, setMenu] = useState(false)
  const [medallas, setMedallas] = useState(() => leer().medallas ?? {})
  const [tope, setTope] = useState(() => leer().tope ?? leer().mision ?? 0) // hasta qué misión llegó
  const [cuenta, setCuenta] = useState(null) // 3, 2, 1, ¡ya!
  const [tiempos, setTiempos] = useState(() => leer().tiempos ?? {}) // mejor tiempo de la carrera
  const [bici, setBici] = useState(() => leer().bici ?? BICIS[0][0])
  const [frase, setFrase] = useState(null)
  const [mudo, setMudo] = useState(false)
  const [sinWebgl, setSinWebgl] = useState(false)
  const [xp, setXp] = useState(() => cargar().xp ?? 0)
  const [ayuda, setAyuda] = useState(() => !leer().visto)
  const mudoRef = useRef(false)
  mudoRef.current = mudo
  const jugando = useRef(false) // ya tocó «¡Jugar!»: desde ahí suena la música del juego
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
      if (e.tipo === 'mision') setMision(e)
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
        setAire(e.v)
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
        guardar({ mision: e.mision, tope: t })
        setTope(t)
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
        // se guarda la mejor marca de cada misión
        const mm = { ...(leer().medallas ?? {}) }
        mm[e.mision] = Math.max(mm[e.mision] ?? 0, e.medallas)
        guardar({ medallas: mm })
        setMedallas(mm)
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
        setCartel({ tipo: 'logro', texto: e.texto, xp: e.xp, medallas: e.medallas, record })
        decir(e.texto)
        setTimeout(() => setCartel(null), 4000)
      } else if (e.tipo === 'fallo') {
        if (jugando.current && !mudoRef.current) musicaDeEscena('juego')
        tono([330, 262], { tipo: 'sawtooth', vol: 0.1, largo: 0.4, paso: 0.2 })
        setCartel({ tipo: 'fallo', texto: e.texto })
        decir(e.texto)
        setTimeout(() => setCartel(null), 3400)
      }
    }
    try {
      // ZUMI juega con el look que elegiste en la app
      let look = null
      try {
        look = localStorage.getItem('ac:zumi-look')
      } catch {
        /* sin almacenamiento */
      }
      juego.current = crearCiudad(lienzo.current, { noche: !esDeDia(), guardado: leer(), onEvento: alEvento, modelo: `${import.meta.env.BASE_URL}zumi/3d/zumi.glb`, look })
      juego.current.pintarBici(leer().bici ?? BICIS[0][0])
      if (location.search.includes('prueba')) window.__ciudad = juego.current
    } catch {
      setSinWebgl(true)
      return
    }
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
    const oculto = () => juego.current?.pausar(document.hidden)
    document.addEventListener('visibilitychange', oculto)
    return () => {
      window.removeEventListener('keydown', baja)
      window.removeEventListener('keyup', sube)
      document.removeEventListener('visibilitychange', oculto)
      clearTimeout(tFrase)
      clearTimeout(tCuenta)
      apagar()
      callar()
      musicaDeEscena(null)
      juego.current?.destruir()
      juego.current = null
    }
  }, [])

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

  const nivel = nivelDe(xp)
  const totalMedallas = Object.values(medallas).reduce((a, b) => a + b, 0)
  const irA = (n) => {
    setMenu(false)
    juego.current?.pausar(false)
    juego.current?.ir(n)
  }
  return createPortal(
    <div className="ciudad-zumi fixed inset-0 z-[1200] overflow-hidden bg-black text-white select-none" role="dialog" aria-modal="true" aria-label="ZUMI: Ciudad Segura, el juego">
      <canvas ref={lienzo} className="absolute inset-0 h-full w-full touch-none" />
      {sinWebgl ? (
        <div className="absolute inset-0 grid place-items-center p-8 text-center">
          <p className="text-[18px]">Este teléfono no puede mostrar el juego en 3D. Prueba actualizando el navegador.</p>
        </div>
      ) : (
        <>
          {/* zona del joystick */}
          <div className="absolute inset-y-0 left-0 w-3/5 touch-none" onPointerDown={alTocar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar} />
          <div ref={palo} className="pointer-events-none fixed size-28 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 opacity-0 ring-2 ring-white/40 transition-opacity" aria-hidden="true">
            <div ref={perilla} className="absolute top-1/2 left-1/2 -mt-6 -ml-6 size-12 rounded-full bg-white/80" />
          </div>

          {/* arriba: misión, tiempo, nivel */}
          <div className="safe-top pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-3">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <div className="ciudad-panel w-full rounded-2xl px-3.5 py-2.5">
              <p className="text-[12px] font-black tracking-wide text-[#ffd23f] uppercase">
                {mision.n < LIBRE ? `Misión ${mision.n + 1} de ${LIBRE}` : MINIJUEGOS[mision.n] ? 'Minijuego' : 'Ciudad libre'}
                {rumbo != null && <span className="ml-2 inline-block rounded-full bg-white/15 whitespace-nowrap px-2 py-0.5 text-white normal-case">a {rumbo} m</span>}
              </p>
              <p className="text-[19px] leading-tight font-black">{mision.titulo}</p>
              <p className="text-[14px] leading-snug text-white/85">{mision.sub}</p>
              {aire != null && (
                <div className="mt-1.5 flex items-center gap-2" role="meter" aria-label="Aire" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(aire * 100)}>
                  <span className="text-[14px] font-bold">Aire</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/20">
                    <div className={`h-full rounded-full transition-[width] duration-200 ${aire < 0.35 ? 'bg-[#ff5a4d]' : 'bg-[#7fd4ff]'}`} style={{ width: `${aire * 100}%` }} />
                  </div>
                </div>
              )}
              {prog && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full rounded-full bg-[#39d98a] transition-[width] duration-300" style={{ width: `${(prog.n / prog.de) * 100}%` }} />
                  </div>
                  <span className="text-[14px] font-bold tabular-nums">
                    {prog.n}/{prog.de}
                  </span>
                </div>
              )}
            </div>
              {seg != null && (
                <div className={`rounded-full px-4 py-1 text-[28px] leading-tight font-black tabular-nums ${seg <= 8 ? 'bg-[#e53935] ciudad-late' : 'bg-black/55'}`} role="timer" aria-live="off">
                  {seg} s
                </div>
              )}
            </div>
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex gap-2">
                <button type="button" onClick={() => (musicaDeEscena(mudo && jugando.current ? 'juego' : null), setMudo((m) => !m), callar())} aria-label={mudo ? 'Activar sonido' : 'Silenciar'} aria-pressed={mudo} className="ciudad-panel grid size-11 place-items-center rounded-full text-[18px]">
                  {mudo ? '🔇' : '🔊'}
                </button>
                <button type="button" onClick={() => (setMenu(true), juego.current?.pausar(true))} aria-label="Misiones" className="ciudad-panel grid size-11 place-items-center rounded-full text-[19px] font-bold">
                  ☰
                </button>
                <button type="button" onClick={onCerrar} aria-label="Salir del juego" className="ciudad-panel grid size-11 place-items-center rounded-full text-[20px] font-bold">
                  ✕
                </button>
              </div>
              <Minimapa juego={juego} />
            </div>
          </div>
          {cuenta != null && (
            <div key={cuenta} className="ciudad-cartel pointer-events-none absolute inset-0 grid place-items-center text-[120px] leading-none font-black text-[#ffd23f] [text-shadow:0_6px_24px_rgb(0_0_0/0.6)]" aria-live="assertive">
              {cuenta || '¡Ya!'}
            </div>
          )}

          {/* lo que dice ZUMI */}
          {frase && !cartel && (
            <p className={`ciudad-panel pointer-events-none absolute right-3 left-3 ${cerca ? 'bottom-[206px]' : 'bottom-[128px]'} rounded-2xl px-4 py-2 text-center text-[16px] leading-snug font-semibold`} aria-live="polite">
              {frase}
            </p>
          )}

          {/* botones de la derecha */}
          <div className="safe-bottom absolute right-4 bottom-6 flex flex-col items-end gap-3">
            {cerca && (
              <button type="button" onClick={() => juego.current?.accion()} className="ciudad-boton grid size-[72px] place-items-center rounded-full bg-[#00b8a9] text-[15px] leading-tight font-black">
                <span aria-hidden="true" className="text-[24px]">{cerca.startsWith('portal') ? ICONO_MINI[cerca.slice(6)] : '🚲'}</span>
                {cerca.startsWith('portal') ? 'Entrar' : cerca === 'bici' ? 'Subir' : 'Bajar'}
              </button>
            )}
            <div className="flex items-end gap-3">
              <button type="button" onPointerDown={() => juego.current?.saltar()} className="ciudad-boton grid size-[72px] touch-none place-items-center rounded-full bg-[#7c5cff] text-[15px] leading-tight font-black">
                <span aria-hidden="true" className="text-[24px]">⤴</span>
                Saltar
              </button>
              <button
                type="button"
                onPointerDown={(e) => (e.currentTarget.setPointerCapture?.(e.pointerId), juego.current?.correr(true))}
                onPointerUp={() => juego.current?.correr(false)}
                onPointerCancel={() => juego.current?.correr(false)}
                className="ciudad-boton grid size-[84px] touch-none place-items-center rounded-full bg-[#ff7a3c] text-[16px] font-black"
              >
                <span aria-hidden="true" className="text-[26px]">💨</span>
                Correr
              </button>
            </div>
          </div>
          <p className="safe-bottom pointer-events-none absolute bottom-3 left-4 text-[13px] font-bold text-white/70">
            Nivel {nivel.numero} · {nivel.titulo} · {xp} XP
          </p>

          {golpe && <div className="ciudad-golpe pointer-events-none absolute inset-0" aria-hidden="true" />}

          {cartel && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 p-6">
              <div className={`ciudad-cartel max-w-sm rounded-3xl px-6 py-5 text-center ${cartel.tipo === 'logro' ? 'bg-[#1b9e5a]' : 'bg-[#b3261e]'}`}>
                <p className="text-[30px] font-black">{cartel.tipo === 'logro' ? '¡Misión cumplida!' : 'Inténtalo otra vez'}</p>
                <p className="mt-1 text-[18px] leading-snug">{cartel.texto}</p>
                {cartel.record && <p className="mt-1 text-[18px] font-black text-[#ffd23f]">¡Tu mejor tiempo!</p>}
                {cartel.medallas && <Medallas n={cartel.medallas} clase="ciudad-medallas mt-1 block text-[44px] leading-none" />}
                {cartel.xp && <p className="mt-2 text-[22px] font-black text-[#ffd23f]">+{cartel.xp} XP</p>}
              </div>
            </div>
          )}

          {menu && (
            <div className="absolute inset-0 grid justify-items-center overflow-y-auto bg-black/75 p-5">
              <div className="w-full max-w-sm self-center rounded-3xl bg-[#14231b] p-5 ring-1 ring-white/15">
                <p className="text-center text-[24px] font-black">Misiones</p>
                <p className="mt-1 text-center text-[15px] text-white/75">Repite una misión para ganar sus 3 medallas.</p>
                <ul className="mt-3 space-y-2">
                  {NOMBRES.map((nombre, i) => {
                    const abierta = i <= tope
                    return (
                      <li key={nombre}>
                        <button
                          type="button"
                          disabled={!abierta}
                          onClick={() => irA(i)}
                          className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-[17px] font-bold ${abierta ? 'bg-white/10 active:scale-[0.98]' : 'bg-white/5 text-white/40'} ${i === mision.n ? 'ring-2 ring-[#ffd23f]' : ''}`}
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-black/30 text-[15px]">{abierta ? (i < LIBRE ? i + 1 : '∞') : '🔒'}</span>
                          <span className="min-w-0 flex-1">{i < LIBRE ? nombre : 'Ciudad libre'}</span>
                          {i < LIBRE && abierta && <Medallas n={medallas[i] ?? 0} clase="text-[20px]" />}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-5 text-center text-[20px] font-black">Minijuegos</p>
                <ul className="mt-2 space-y-2">
                  {Object.entries(MINIJUEGOS).map(([n, nombre]) => (
                    <li key={n}>
                      <button type="button" onClick={() => irA(Number(n))} className={`flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white/10 px-4 text-left text-[17px] font-bold active:scale-[0.98] ${Number(n) === mision.n ? 'ring-2 ring-[#ffd23f]' : ''}`}>
                        <span className="grid size-8 shrink-0 place-items-center text-[22px]" aria-hidden="true">{ICONO_MINI[n]}</span>
                        <span className="min-w-0 flex-1">
                          {nombre}
                          {tiempos[n] != null && <span className="block text-[14px] font-semibold text-white/70">Tu mejor tiempo: {String(tiempos[n]).replace('.', ',')} s</span>}
                        </span>
                        <Medallas n={medallas[n] ?? 0} clase="text-[20px]" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 text-center text-[20px] font-black">Tu bici</p>
                <p className="text-center text-[15px] text-white/75">Tienes {totalMedallas} medallas. Con más medallas se abren más colores.</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {BICIS.map(([color, pide, nombre]) => {
                    const abierta = totalMedallas >= pide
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
                        className={`grid size-12 place-items-center rounded-full text-[15px] font-black text-black ${abierta ? '' : 'opacity-35'} ${bici === color ? 'ring-4 ring-white' : ''}`}
                      >
                        {abierta ? '' : pide}
                      </button>
                    )
                  })}
                </div>
                <button type="button" onClick={() => (setMenu(false), juego.current?.pausar(false))} className="mt-4 min-h-14 w-full rounded-2xl bg-[#ff7a3c] text-[19px] font-black active:scale-[0.98]">
                  Seguir jugando
                </button>
              </div>
            </div>
          )}

          {ayuda && (
            <div className="absolute inset-0 grid place-items-center bg-black/70 p-6">
              <div className="max-w-sm rounded-3xl bg-[#14231b] p-6 text-center ring-1 ring-white/15">
                <p className="text-[26px] leading-tight font-black">ZUMI: Ciudad Segura</p>
                <p className="mt-2 text-[17px] leading-snug text-white/85">Recorre una ciudad viva y supera 5 misiones de emergencia de verdad. Y en los portales de la plaza hay minijuegos: carrera en bici, rescate de mascotas y temporal.</p>
                <ul className="mt-4 space-y-2 text-left text-[17px]">
                  <li>👆 Arrastra el dedo a la izquierda para caminar</li>
                  <li>💨 Mantén «Correr» para ir más rápido</li>
                  <li>⤴ Salta para alcanzar las estrellas altas</li>
                  <li>🚲 Súbete a la bici de la plaza</li>
                  <li>🔺 La flecha amarilla sobre ZUMI y el mapa muestran a dónde ir</li>
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setAyuda(false)
                    guardar({ visto: true })
                    audio()
                    jugando.current = true
                    if (!mudo) musicaDeEscena('juego')
                  }}
                  className="mt-5 min-h-14 w-full rounded-2xl bg-[#ff7a3c] text-[20px] font-black active:scale-[0.98]"
                >
                  ¡Jugar!
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>,
    document.body,
  )
}
