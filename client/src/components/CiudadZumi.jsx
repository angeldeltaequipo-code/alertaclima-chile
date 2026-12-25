// «ZUMI: Ciudad Segura» — la pantalla del juego: el mundo 3D (services/ciudad3d.js) con su HUD (misión,
// tiempo, progreso, minimapa), el joystick, los botones de correr y de la bici, los sonidos y la voz de ZUMI.
// Los puntos que ganas aquí suman al nivel de ZUMI (services/cuidado.js).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MUNDO, crearCiudad, manzanas } from '../services/ciudad3d'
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

const NOMBRES = ['Arma tu mochila', 'Sismo', 'Vecinos', 'Tsunami', 'Ciudad segura']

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
      g.fillStyle = 'rgb(57 217 138 / 0.35)'
      g.beginPath()
      g.arc(px(MUNDO.cerro.x), px(MUNDO.cerro.z), MUNDO.cerro.r * k, 0, 7)
      g.arc(px(0), px(0), MUNDO.plaza.r * k, 0, 7)
      g.fill()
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
  return <canvas ref={lienzo} className="size-[132px] rounded-2xl ring-2 ring-white/25" aria-hidden="true" />
}

export default function CiudadZumi({ onCerrar }) {
  const lienzo = useRef(null)
  const juego = useRef(null)
  const [mision, setMision] = useState({ titulo: '', sub: '', n: 0 })
  const [prog, setProg] = useState(null)
  const [seg, setSeg] = useState(null)
  const [cartel, setCartel] = useState(null) // { tipo: 'logro'|'fallo', texto, xp }
  const [cerca, setCerca] = useState(null)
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
      else if (e.tipo === 'guardar') guardar({ mision: e.mision })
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
        setCartel({ tipo: 'logro', texto: e.texto, xp: e.xp })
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
      juego.current = crearCiudad(lienzo.current, { noche: !esDeDia(), guardado: leer(), onEvento: alEvento })
      if (location.search.includes('prueba')) window.__ciudad = juego.current
    } catch {
      setSinWebgl(true)
      return
    }
    // teclado (computador): flechas o WASD, Shift corre, E o Espacio sube/baja de la bici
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
        if (!e.repeat) juego.current?.accion()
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
            <div className="ciudad-panel min-w-0 flex-1 rounded-2xl px-3.5 py-2.5">
              <p className="text-[12px] font-black tracking-wide text-[#ffd23f] uppercase">
                Misión {Math.min(5, mision.n + 1)} de 5 · {NOMBRES[mision.n]}
              </p>
              <p className="text-[19px] leading-tight font-black">{mision.titulo}</p>
              <p className="text-[15px] leading-snug text-white/85">{mision.sub}</p>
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
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex gap-2">
                <button type="button" onClick={() => (musicaDeEscena(mudo && jugando.current ? 'juego' : null), setMudo((m) => !m), callar())} aria-label={mudo ? 'Activar sonido' : 'Silenciar'} aria-pressed={mudo} className="ciudad-panel grid size-11 place-items-center rounded-full text-[18px]">
                  {mudo ? '🔇' : '🔊'}
                </button>
                <button type="button" onClick={onCerrar} aria-label="Salir del juego" className="ciudad-panel grid size-11 place-items-center rounded-full text-[20px] font-bold">
                  ✕
                </button>
              </div>
              <Minimapa juego={juego} />
            </div>
          </div>
          {seg != null && (
            <div className={`pointer-events-none absolute top-[28%] left-1/2 -translate-x-1/2 rounded-full px-5 py-1.5 text-[34px] font-black tabular-nums ${seg <= 8 ? 'bg-[#e53935] ciudad-late' : 'bg-black/55'}`} role="timer" aria-live="off">
              {seg}
            </div>
          )}

          {/* lo que dice ZUMI */}
          {frase && !cartel && (
            <p className="ciudad-panel pointer-events-none absolute right-3 bottom-[168px] left-3 rounded-2xl px-4 py-2.5 text-center text-[17px] leading-snug font-semibold" aria-live="polite">
              {frase}
            </p>
          )}

          {/* botones de la derecha */}
          <div className="safe-bottom absolute right-4 bottom-6 flex flex-col items-center gap-3">
            {cerca && (
              <button type="button" onClick={() => juego.current?.accion()} className="ciudad-boton grid size-[72px] place-items-center rounded-full bg-[#00b8a9] text-[15px] leading-tight font-black">
                <span aria-hidden="true" className="text-[24px]">🚲</span>
                {cerca === 'bici' ? 'Subir' : 'Bajar'}
              </button>
            )}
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
          <p className="safe-bottom pointer-events-none absolute bottom-3 left-4 text-[13px] font-bold text-white/70">
            Nivel {nivel.numero} · {nivel.titulo} · {xp} XP
          </p>

          {cartel && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/35 p-6">
              <div className={`ciudad-cartel max-w-sm rounded-3xl px-6 py-5 text-center ${cartel.tipo === 'logro' ? 'bg-[#1b9e5a]' : 'bg-[#b3261e]'}`}>
                <p className="text-[30px] font-black">{cartel.tipo === 'logro' ? '¡Misión cumplida!' : 'Inténtalo otra vez'}</p>
                <p className="mt-1 text-[18px] leading-snug">{cartel.texto}</p>
                {cartel.xp && <p className="mt-2 text-[22px] font-black text-[#ffd23f]">+{cartel.xp} XP</p>}
              </div>
            </div>
          )}

          {ayuda && (
            <div className="absolute inset-0 grid place-items-center bg-black/70 p-6">
              <div className="max-w-sm rounded-3xl bg-[#14231b] p-6 text-center ring-1 ring-white/15">
                <p className="text-[26px] leading-tight font-black">ZUMI: Ciudad Segura</p>
                <p className="mt-2 text-[17px] leading-snug text-white/85">Recorre la ciudad y supera 5 misiones de emergencia de verdad.</p>
                <ul className="mt-4 space-y-2 text-left text-[17px]">
                  <li>👆 Arrastra el dedo a la izquierda para caminar</li>
                  <li>💨 Mantén «Correr» para ir más rápido</li>
                  <li>🚲 Súbete a la bici de la plaza</li>
                  <li>🗺️ El mapa de arriba muestra a dónde ir</li>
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
