// Recorrido del camino: antes de salir, el mapa vuela sobre tu ruta como un dron (satélite y relieve
// reales) y ZUMI va avanzando y contándote, tramo a tramo, a qué hora pasas por cada lugar y qué
// tiempo habrá ahí. Abajo, la tira del viaje: se puede pausar y arrastrar para ir a cualquier punto.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import IconoClima from './IconoClima'
import { comunaCercana, duracion, horaCL, muestrear } from '../services/ruta'
import { callar, hablar, ocupar } from '../services/narrador'
import { NARRADOR } from '../services/viajes'

const COLOR = ['#3ddc84', '#ffc53d', '#ff5a5f']
const calma = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const avisarMapa = (detail) => window.dispatchEvent(new CustomEvent('ac:recorrido', { detail }))
const rumboEntre = (a, b) => {
  const r = Math.PI / 180
  const y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r)
  const x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/** Punto de la ruta a una fracción «f» del largo total. */
function puntoEn(coords, acum, total, f) {
  const meta = Math.max(0, Math.min(1, f)) * total
  let lo = 0
  let hi = acum.length - 1
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (acum[m] < meta) lo = m + 1
    else hi = m
  }
  const i = Math.max(1, lo)
  const a = coords[i - 1]
  const b = coords[i]
  const tramo = acum[i] - acum[i - 1] || 1
  const t = Math.max(0, Math.min(1, (meta - acum[i - 1]) / tramo))
  return { lng: a[0] + (b[0] - a[0]) * t, lat: a[1] + (b[1] - a[1]) * t, i: i - 1 }
}

function lugarDe(c, k, n, origen, destino) {
  if (k === 0) return origen?.nombre ?? 'la salida'
  if (k === n - 1) return destino.nombre
  return comunaCercana(c)?.nombre ?? 'la ruta'
}

function fraseDe(c, k, n, origen, destino) {
  const lugar = lugarDe(c, k, n, origen, destino)
  const clima = c.temp != null ? `${Math.round(c.temp)} grados${c.texto ? `, ${c.texto.toLowerCase()}` : ''}` : null
  const ojo = c.riesgo?.nivel ? ` Ojo aquí: ${c.riesgo.motivos.join(' y ')}. ${c.riesgo.nivel === 2 ? 'Baja harto la velocidad.' : 'Maneja con cuidado.'}` : ''
  if (k === 0) return `Salimos de ${lugar} a las ${horaCL(c.eta)}.${clima ? ` Hay ${clima}.` : ''}${ojo}`
  if (k === n - 1) return `Y llegamos a ${lugar} cerca de las ${horaCL(c.eta)}${clima ? `, con ${clima}` : ''}. ¡Buen viaje!${ojo}`
  return `A las ${horaCL(c.eta)} pasamos por ${lugar}${clima ? `: ${clima}` : ''}.${ojo}`
}

export default function VistaPreviaRuta({ ruta, cond, origen, destino, onIr, onSalir }) {
  // Mientras esta pantalla conversa, ZUMI no comenta encima desde la portada (nunca se pisa)
  useEffect(() => ocupar('recorrido'), [])
  const { acum, totalKm } = useMemo(() => muestrear(ruta.coords), [ruta])
  const n = cond.length
  // Duración del vuelo: unos 4 segundos por punto del viaje (entre 22 y 55 segundos).
  const segundosVuelo = Math.max(22, Math.min(55, n * 4.2))
  const zoomVuelo = Math.max(10.8, Math.min(14, 14.2 - Math.log2(Math.max(1, totalKm) / 8) * 0.55))

  const [f, setF] = useState(0) // avance mostrado (0 a 1)
  const [k, setK] = useState(0) // último punto del viaje por el que pasamos
  const [andando, setAndando] = useState(() => !calma())
  const [mudo, setMudo] = useState(false)
  const [fin, setFin] = useState(false)
  const anim = useRef({ f: 0, rumbo: null, intro: 0, ultimoK: -1, ultimoUI: 0, sucio: true })
  const barra = useRef(null)
  const mudoRef = useRef(false)
  mudoRef.current = mudo

  const decir = (texto) => {
    if (!mudoRef.current) hablar([texto]).catch(() => {})
  }

  // Empieza y termina el recorrido en el mapa.
  useEffect(() => {
    avisarMapa({ tipo: 'inicio', coords: ruta.coords })
    // pantalla limpia: solo el camino y ZUMI
    document.documentElement.classList.add('navegando', 'recorriendo')
    return () => {
      document.documentElement.classList.remove('navegando', 'recorriendo')
      avisarMapa({ tipo: 'fin' })
      callar()
    }
  }, [ruta])

  // Cámara: un cuadro por fotograma, sin pasar por React (React solo se entera 10 veces por segundo).
  useEffect(() => {
    let raf = 0
    let antes = performance.now()
    const puntosF = cond.map((c) => c.avance)
    const cuadro = (ahora) => {
      const dt = Math.min(0.1, (ahora - antes) / 1000)
      antes = ahora
      const a = anim.current
      // despegue: la cámara baja e inclina antes de partir
      if (andando && a.intro < 1) a.intro = Math.min(1, a.intro + dt / 1.8)
      else if (andando && a.f < 1) {
        // más lento al pasar por cada punto del viaje, para alcanzar a mirarlo
        const cerca = puntosF.reduce((m, p) => Math.min(m, Math.abs(p - a.f)), 1)
        const v = (1 / segundosVuelo) * (0.45 + 0.55 * Math.min(1, cerca / 0.035))
        a.f = Math.min(1, a.f + v * dt)
      }
      const e = a.intro * a.intro * (3 - 2 * a.intro)
      const p = puntoEn(ruta.coords, acum, totalKm, a.f)
      const mira = puntoEn(ruta.coords, acum, totalKm, a.f + Math.min(0.05, 4 / Math.max(totalKm, 1)))
      const objetivo = a.f >= 0.999 ? a.rumbo ?? 0 : rumboEntre([p.lng, p.lat], [mira.lng, mira.lat])
      if (a.rumbo == null) a.rumbo = objetivo
      else {
        const dif = ((objetivo - a.rumbo + 540) % 360) - 180
        a.rumbo = (a.rumbo + dif * (1 - Math.exp(-dt * 2.2)) + 360) % 360
      }
      // en pausa la cámara se suelta (puedes mover el mapa), salvo que arrastres la tira
      if (andando || a.sucio || a.intro < 1) {
        if (!andando) a.rumbo = objetivo
        avisarMapa({ tipo: 'cuadro', lng: p.lng, lat: p.lat, i: p.i, rumbo: a.rumbo, zoom: zoomVuelo - 2.6 * (1 - e), pitch: 18 + 44 * e })
        a.sucio = false
      }

      // ¿pasamos un punto del viaje? ZUMI lo cuenta (en pausa solo se muestra).
      let kk = 0
      for (let j = 0; j < n; j++) if (cond[j].avance <= a.f + 0.004) kk = j
      if (kk !== a.ultimoK && (a.intro >= 1 || kk === 0)) {
        a.ultimoK = kk
        setK(kk)
        if (andando) {
          decir(fraseDe(cond[kk], kk, n, origen, destino))
          if (cond[kk].riesgo?.nivel) navigator.vibrate?.(cond[kk].riesgo.nivel === 2 ? [30, 60, 30] : 20)
        }
      }
      if (ahora - a.ultimoUI > 100) {
        a.ultimoUI = ahora
        setF(a.f)
      }
      if (a.f >= 1 && andando) {
        setF(1)
        setAndando(false)
        setFin(true)
        return
      }
      raf = requestAnimationFrame(cuadro)
    }
    raf = requestAnimationFrame(cuadro)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [andando, fin, ruta, cond])

  // Arrastrar la tira: ir a cualquier punto del camino.
  const irA = (clientX) => {
    const r = barra.current.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (clientX - r.left) / r.width))
    const a = anim.current
    a.f = x
    a.intro = 1
    a.ultimoK = -2 // que cuente el punto donde quedó
    a.sucio = true
    setF(x)
    setFin(false)
  }
  const arrastre = useRef(null)
  const alBajar = (e) => {
    arrastre.current = { seguia: andando }
    setAndando(false)
    barra.current.setPointerCapture?.(e.pointerId)
    callar()
    irA(e.clientX)
  }
  const alMover = (e) => arrastre.current && irA(e.clientX)
  const alSubir = () => {
    if (!arrastre.current) return
    const { seguia } = arrastre.current
    arrastre.current = null
    if (seguia) setAndando(true)
  }

  const otraVez = () => {
    Object.assign(anim.current, { f: 0, intro: 0, ultimoK: -1, rumbo: null, sucio: true })
    setF(0)
    setK(0)
    setFin(false)
    setAndando(true)
  }

  const c = cond[k] ?? cond[0]
  const nivel = c?.riesgo?.nivel ?? 0
  const lugar = c ? lugarDe(c, k, n, origen, destino) : ''
  const llegada = cond.at(-1)?.eta
  const peor = cond.reduce((m, x) => Math.max(m, x.riesgo?.nivel ?? 0), 0)
  // Tira de colores: cada tramo con el color de su riesgo
  const fondo = `linear-gradient(90deg, ${cond.map((x, j) => `${COLOR[x.riesgo?.nivel ?? 0]} ${Math.round(x.avance * 100)}%${j < n - 1 ? `, ${COLOR[x.riesgo?.nivel ?? 0]} ${Math.round(cond[j + 1].avance * 100)}%` : ''}`).join(', ')})`

  return createPortal(
    <div className="vista-previa-ruta pointer-events-none fixed inset-0 z-[1300] flex flex-col justify-between text-white">
      {/* Lo que ZUMI cuenta del tramo */}
      <div className="pointer-events-auto px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
        <div className="recorrido-tarjeta mx-auto flex max-w-xl items-center gap-3 rounded-[24px] px-3.5 py-3" aria-live="polite">
          <img src={NARRADOR.avatar} alt="" className="size-12 shrink-0 rounded-full object-cover ring-2" style={{ '--tw-ring-color': COLOR[nivel] }} />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-white/65">{fin ? 'Así será tu viaje' : `Pasas a las ${c?.eta ? horaCL(c.eta) : '—'}`}</p>
            <p className="truncate text-[21px] leading-tight font-bold">{fin ? destino.nombre : lugar}</p>
            {!fin && nivel > 0 && (
              <p className="truncate text-[14px] font-semibold" style={{ color: COLOR[nivel] }}>
                Ojo: {c.riesgo.motivos.join(' · ')}
              </p>
            )}
          </div>
          {c?.temp != null && !fin && (
            <div className="flex shrink-0 flex-col items-center">
              {c.icono && <IconoClima icono={c.icono} esDeDia={c.eta.getHours() >= 7 && c.eta.getHours() < 20} size={30} />}
              <span className="text-[17px] font-bold">{Math.round(c.temp)}°</span>
            </div>
          )}
          <button type="button" onClick={onSalir} aria-label="Cerrar el recorrido" className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 active:scale-95">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>

      {/* Tira del viaje y controles */}
      <div className="pointer-events-auto px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <div className="recorrido-tarjeta mx-auto max-w-xl rounded-[26px] px-4 pt-3 pb-3.5">
          {fin && (
            <p className="mb-3 text-[15.5px] leading-snug">
              {duracion(ruta.segundos)} de manejo, {Math.round(ruta.metros / 1000)} km. Llegas cerca de las <b>{llegada ? horaCL(llegada) : '—'}</b>.{' '}
              <span style={{ color: COLOR[peor] }}>{peor === 0 ? 'Camino tranquilo todo el trayecto.' : peor === 1 ? 'Hay tramos para ir con atención.' : 'Hay tramos peligrosos: considera salir a otra hora.'}</span>
            </p>
          )}
          {/* íconos del clima sobre cada punto */}
          <div className="relative h-8" aria-hidden="true">
            {cond.map((x, j) =>
              x.icono ? (
                <button
                  key={j}
                  type="button"
                  tabIndex={-1}
                  onClick={() => (callar(), Object.assign(anim.current, { f: x.avance, intro: 1, ultimoK: -2, sucio: true }), setF(x.avance), setFin(false))}
                  className={`absolute top-0 -translate-x-1/2 transition-opacity ${j === k ? 'opacity-100' : 'opacity-55'}`}
                  style={{ left: `${x.avance * 100}%` }}
                >
                  <IconoClima icono={x.icono} esDeDia={x.eta.getHours() >= 7 && x.eta.getHours() < 20} size={22} />
                </button>
              ) : null,
            )}
          </div>
          <div
            ref={barra}
            role="slider"
            tabIndex={0}
            aria-label="Avance del recorrido"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(f * 100)}
            aria-valuetext={`${lugar}, ${c?.eta ? horaCL(c.eta) : ''}`}
            onPointerDown={alBajar}
            onPointerMove={alMover}
            onPointerUp={alSubir}
            onPointerCancel={alSubir}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
              const x = Math.max(0, Math.min(1, anim.current.f + (e.key === 'ArrowRight' ? 0.05 : -0.05)))
              Object.assign(anim.current, { f: x, intro: 1, ultimoK: -2, sucio: true })
              setF(x)
            }}
            className="relative h-9 touch-none"
          >
            <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full opacity-35" style={{ background: fondo }} />
            <div className="absolute top-1/2 left-0 h-2 -translate-y-1/2 rounded-full" style={{ width: `${f * 100}%`, background: fondo, backgroundSize: `${100 / Math.max(f, 0.001)}% 100%` }} />
            {cond.map((x, j) => (
              <span key={j} className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-black/70" style={{ left: `${x.avance * 100}%`, background: COLOR[x.riesgo?.nivel ?? 0] }} aria-hidden="true" />
            ))}
            <img src={NARRADOR.avatar} alt="" className="recorrido-pulgar absolute top-1/2 size-9 -translate-x-1/2 -translate-y-1/2 rounded-full object-cover" style={{ left: `${f * 100}%` }} />
          </div>
          <div className="mt-0.5 flex justify-between text-[12.5px] font-semibold text-white/60">
            <span>{cond[0]?.eta ? horaCL(cond[0].eta) : ''} · {origen?.nombre ?? 'Salida'}</span>
            <span>
              {destino.nombre} · {llegada ? horaCL(llegada) : ''}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => (fin ? otraVez() : (setAndando(!andando), andando && callar()))}
              aria-label={fin ? 'Ver el recorrido otra vez' : andando ? 'Pausar' : 'Seguir'}
              className="grid size-13 shrink-0 place-items-center rounded-full bg-white/15 active:scale-95"
            >
              {fin ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              ) : andando ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>
            <button type="button" onClick={() => (setMudo(!mudo), !mudo && callar())} aria-pressed={mudo} aria-label={mudo ? 'Que ZUMI hable' : 'Silenciar a ZUMI'} className="grid size-13 shrink-0 place-items-center rounded-full bg-white/15 active:scale-95">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                {mudo ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7" />}
              </svg>
            </button>
            <button type="button" onClick={onIr} className="boton-primario min-h-13 flex-1 text-[16px]">
              Ir con ZUMI
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
