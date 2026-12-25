// «Viaja por Chile»: un documental que juegas. La cámara sobrevuela cada lugar en la maqueta 3D real de
// Google (como un dron) y ZUMI lo narra en off desde una burbujita en la esquina, sin tapar el paisaje.
// Al final te hace una pregunta: si aciertas, ganas el sello del lugar en tu pasaporte.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LUGARES, ORBITAS, NARRADOR, climaEn, leerPasaporte, sellar } from '../services/viajes'
import { describir } from '../services/clima'
import { alCambiarNarrador, callar, hablar, nombrePreferido, ocupar } from '../services/narrador'
import { Cine3D } from '../services/cine3d'
import { abrirCalle, configCalle } from '../services/calle'

/** Burbuja de ZUMI hablando: su cara y unas barritas que se mueven mientras suena su voz. */
function Parlante({ hablando, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={hablando ? 'Silenciar a ZUMI' : 'ZUMI'}
      className="parlante-zumi pointer-events-auto flex items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5"
    >
      <span className={`relative block size-11 overflow-hidden rounded-full ${hablando ? 'parlante-anillo' : ''}`}>
        <img src={NARRADOR.avatar} alt="" className="h-full w-full object-cover" />
      </span>
      <span className={`ecualizador ${hablando ? 'suena' : ''}`} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
    </button>
  )
}

export default function ViajeCine({ lugar, token, onCambiar, onCerrar, onFalla = () => {} }) {
  useEffect(() => ocupar('viaje'), [])
  const lienzo = useRef(null)
  const cine = useRef(null)
  const [listo, setListo] = useState(false)
  // De muy cerca la maqueta aérea no da más: para eso están las fotos reales a pie de calle
  const [calle, setCalle] = useState(false)
  useEffect(() => void configCalle().then((c) => setCalle(Boolean(c.activa))), [])
  const [hablando, setHablando] = useState(false)
  const [fase, setFase] = useState('narra') // narra → pregunta → respondida
  const [respuesta, setRespuesta] = useState(null)
  const [subtitulo, setSubtitulo] = useState('')
  const [titulo, setTitulo] = useState(true)
  const [lista, setLista] = useState(false)
  const [sellos, setSellos] = useState(leerPasaporte)
  const quien = nombrePreferido()
  const i = LUGARES.findIndex((l) => l.id === lugar.id)
  const yaHablo = useRef(false)
  const narracion = useRef(null)
  const [escrito, setEscrito] = useState(false) // sin voz: ZUMI cuenta por escrito
  // Sin voz (cupo agotado, sin red): las frases aparecen una por una al ritmo de lectura.
  const porEscrito = (n) => {
    if (n.leida) return
    n.leida = true
    let t = 0
    for (const x of n.frases) {
      n.timers.push(setTimeout(() => setSubtitulo(x), t))
      t += Math.max(2200, x.length * 65)
    }
    n.timers.push(setTimeout(() => setFase((f) => (f === 'narra' ? 'pregunta' : f)), t))
    setEscrito(true)
  }

  // El motor 3D (uno solo para todo el viaje)
  useEffect(() => {
    try {
      cine.current = new Cine3D(lienzo.current, { token, alListo: () => setListo(true) })
    } catch {
      onFalla()
      return undefined
    }
    document.documentElement.classList.add('viajando')
    return () => {
      document.documentElement.classList.remove('viajando')
      cine.current?.destruir()
      cine.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Un dedo gira la cámara; dos dedos (pellizcar) o la rueda del mouse acercan y alejan
  useEffect(() => {
    const el = lienzo.current
    const dedos = new Map()
    let distancia = null
    const separacion = () => {
      const [a, b] = [...dedos.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const abajo = (e) => {
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
      distancia = dedos.size === 2 ? separacion() : null
    }
    const mover = (e) => {
      const d = dedos.get(e.pointerId)
      if (!d) return
      if (dedos.size === 1) cine.current?.empujar(e.clientX - d.x)
      d.x = e.clientX
      d.y = e.clientY
      if (dedos.size === 2 && distancia) {
        const nueva = separacion()
        if (nueva > 0) cine.current?.acercar(distancia / nueva)
        distancia = nueva
      }
    }
    const arriba = (e) => {
      dedos.delete(e.pointerId)
      distancia = dedos.size === 2 ? separacion() : null
    }
    const rueda = (e) => {
      e.preventDefault()
      cine.current?.acercar(Math.exp(e.deltaY * 0.0015))
    }
    el.addEventListener('pointerdown', abajo)
    addEventListener('pointermove', mover)
    addEventListener('pointerup', arriba)
    addEventListener('pointercancel', arriba)
    el.addEventListener('wheel', rueda, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', abajo)
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', arriba)
      removeEventListener('pointercancel', arriba)
      el.removeEventListener('wheel', rueda)
    }
  }, [])

  useEffect(
    () =>
      alCambiarNarrador((e) => {
        const h = Boolean(e?.hablando)
        setHablando(h)
        if (h) yaHablo.current = true
        const f = e?.frases?.[e.frase]
        if (h && f) setSubtitulo(typeof f === 'string' ? f : (f.texto ?? ''))
        // terminó de narrar: aparece la pregunta. Si terminó «demasiado rápido» (sin voz hoy), ZUMI
        // muestra sus frases escritas, una por una, al ritmo de lectura, y después pregunta.
        if (!h && yaHablo.current) {
          const n = narracion.current
          const lectura = n ? n.frases.reduce((t, x) => t + x.length * 65, 0) : 0
          if (n && !n.leida && Date.now() - n.inicio < lectura * 0.5) porEscrito(n)
          else if (!n?.leida) setFase((f) => (f === 'narra' ? 'pregunta' : f))
        }
      }),
    [],
  )
  useEffect(() => {
    const f = () => setSellos(leerPasaporte())
    window.addEventListener('ac:pasaporte', f)
    return () => window.removeEventListener('ac:pasaporte', f)
  }, [])

  // Llegar a un lugar: la cámara vuela y, cuando la maqueta ya se ve, ZUMI empieza a contar.
  useEffect(() => {
    setListo(false)
    setFase('narra')
    setRespuesta(null)
    setSubtitulo('')
    setTitulo(true)
    yaHablo.current = false
    narracion.current?.timers.forEach(clearTimeout)
    narracion.current = null
    setEscrito(false)
    callar()
    cine.current?.ir(lugar, ORBITAS[lugar.id] ?? { r: 600, h: 280, alt: 0 })
    const tTitulo = setTimeout(() => setTitulo(false), 9000)
    // por si nunca termina de hablar (sin voz): la pregunta aparece igual
    const tPregunta = setTimeout(() => {
      if (!narracion.current?.leida) setFase((f) => (f === 'narra' ? 'pregunta' : f))
    }, 40000)
    return () => {
      clearTimeout(tTitulo)
      clearTimeout(tPregunta)
      narracion.current?.timers.forEach(clearTimeout)
      callar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lugar.id])

  // Cuenta cuando la maqueta está lista (y el vuelo de llegada va a la mitad)
  useEffect(() => {
    if (!listo) return undefined
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      const c = await climaEn(lugar, { signal: AbortSignal.timeout(2500) }).catch(() => null)
      if (ctrl.signal.aborted) return
      const desc = c ? describir(c.codigo).texto.toLowerCase() : null
      const frases = [
        `${quien ? `${quien}, l` : 'L'}legamos a ${lugar.nombre}.`,
        c
          ? `Ahora mismo hay ${Math.round(c.temp)} grados${desc ? (c.codigo >= 45 ? ` y hay ${desc}` : ` y está ${desc}`) : ''}${c.dia ? '' : ', porque allá ya es de noche'}.`
          : null,
        lugar.dato,
        `Te pregunto: ${lugar.pregunta}`,
      ].filter(Boolean)
      const n = { inicio: Date.now(), frases, timers: [], leida: false }
      narracion.current = n
      hablar(frases)
      // si a los 4 s ZUMI ni siquiera empezó a hablar, lo cuenta por escrito
      n.timers.push(setTimeout(() => !yaHablo.current && narracion.current === n && porEscrito(n), 4000))
    }, 700)
    return () => {
      ctrl.abort()
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, lugar.id])

  const responder = (k) => {
    if (respuesta != null) return
    setRespuesta(k)
    setFase('respondida')
    navigator.vibrate?.(k === lugar.correcta ? [12, 40, 12] : 30)
    if (k === lugar.correcta) {
      const n = Object.keys(sellar(lugar.id)).length
      hablar([
        `¡Bacán, ganaste el sello de ${lugar.nombre}!`,
        n >= LUGARES.length ? '¡Completaste el pasaporte de Chile entero!' : `Llevas ${n} de ${LUGARES.length}.`,
      ])
    } else hablar([`¡Casi! Era: ${lugar.opciones[lugar.correcta]}.`, 'Igual lo importante es conocer Chile juntos.'])
  }
  const siguiente = () => {
    const pend = LUGARES.find((l, k) => k > i && !leerPasaporte()[l.id]) ?? LUGARES.find((l) => !leerPasaporte()[l.id])
    onCambiar(pend && pend.id !== lugar.id ? pend : LUGARES[(i + 1) % LUGARES.length])
  }
  const total = Object.keys(sellos).length
  const opciones = useMemo(() => lugar.opciones.map((o, k) => ({ o, k })), [lugar])

  // va directo al <body>: así cubre toda la pantalla desde cualquier vista de la app
  return createPortal(
    <div
      className="viaje-cine fixed inset-0 z-[1200] bg-black text-white"
      role="region"
      aria-label={`Viaja por Chile: ${lugar.nombre}`}
    >
      <canvas ref={lienzo} className="cine-lienzo absolute inset-0 h-full w-full touch-none" />
      <div className="cine-vineta pointer-events-none absolute inset-0" aria-hidden="true" />

      {/* Mientras carga: el nombre del lugar sobre negro, sin cuadritos a medio cargar */}
      <div
        className={`pointer-events-none absolute inset-0 grid place-items-center bg-black transition-opacity duration-1000 ${listo ? 'opacity-0' : 'opacity-100'}`}
      >
        <div className="text-center">
          <p className="text-[15px] text-white/60">Volando a</p>
          <p className="mt-1 text-[30px] font-bold tracking-tight">{lugar.nombre}</p>
          <span className="cine-carga mx-auto mt-5 block" aria-hidden="true" />
        </div>
      </div>

      {/* Acercar y alejar (también se puede pellizcar con dos dedos) */}
      <div
        className={`absolute right-3 top-1/2 flex -translate-y-1/2 flex-col gap-2 transition-opacity duration-700 ${listo ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        <button
          type="button"
          onClick={() => cine.current?.acercar(0.6)}
          aria-label="Acercar"
          className="cine-boton grid size-11 place-items-center rounded-full text-[24px] leading-none font-semibold"
        >
          +
        </button>
        <button
          type="button"
          onClick={() => cine.current?.acercar(1 / 0.6)}
          aria-label="Alejar"
          className="cine-boton grid size-11 place-items-center rounded-full text-[24px] leading-none font-semibold"
        >
          −
        </button>
        {calle && (
          <button
            type="button"
            onClick={() => abrirCalle({ lat: lugar.lat, lng: lugar.lng, nombre: lugar.nombre })}
            aria-label={`Ver ${lugar.nombre} de cerca, con fotos reales a pie de calle`}
            className="cine-boton grid size-11 place-items-center rounded-full"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="6" r="2.6" />
              <path d="M12 9.500v6M9 12.500h6M10 21l2-5.500 2 5.500" />
            </svg>
          </button>
        )}
      </div>

      {/* Arriba: cerrar y pasaporte, discretos */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Salir del viaje"
          className="cine-boton grid size-11 place-items-center rounded-full"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => setLista(true)}
          className="cine-boton flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold"
        >
          Pasaporte{' '}
          <span className="text-white/70">
            {total}/{LUGARES.length}
          </span>
        </button>
      </div>

      {/* Título como en un documental: aparece al llegar y se va solo */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-36 px-5 transition-opacity duration-1000 ${listo && titulo ? 'opacity-100' : 'opacity-0'}`}
      >
        <h2 className="text-[32px] leading-none font-bold tracking-tight drop-shadow-[0_2px_12px_rgba(0,0,0,.6)]">
          {lugar.nombre}
        </h2>
        <p className="mt-1.5 text-[15px] text-white/85 drop-shadow">{lugar.sub}</p>
      </div>

      {/* Abajo: ZUMI narra en off desde su burbuja; subtítulo chico */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-4 pt-16 pb-[max(18px,env(safe-area-inset-bottom))]">
        {fase === 'narra' && (
          <div className="flex items-end gap-3">
            <Parlante hablando={hablando} onClick={() => (hablando ? callar() : null)} />
            {subtitulo && (hablando || escrito) && (
              <p className="cine-subtitulo mb-1 line-clamp-3 flex-1 text-[15.5px] leading-snug">{subtitulo}</p>
            )}
          </div>
        )}

        {fase !== 'narra' && (
          <div className="cine-panel rounded-[24px] p-4">
            <div className="mb-3 flex items-center gap-3">
              <Parlante hablando={hablando} onClick={() => (hablando ? callar() : null)} />
              <p className="flex-1 text-[17px] leading-snug font-semibold">{lugar.pregunta}</p>
            </div>
            <div className="grid gap-2">
              {opciones.map(({ o, k }) => {
                const ok = respuesta != null && k === lugar.correcta
                const mal = respuesta === k && k !== lugar.correcta
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={respuesta != null}
                    onClick={() => responder(k)}
                    className={`cine-opcion min-h-[3.25rem] rounded-[16px] px-4 text-left text-[17px] font-semibold ${ok ? 'bien' : ''} ${mal ? 'mal' : ''}`}
                  >
                    {o}
                  </button>
                )
              })}
            </div>
            {fase === 'respondida' && (
              <button
                type="button"
                onClick={siguiente}
                className="mt-3 min-h-[3.25rem] w-full rounded-full bg-white text-[17px] font-bold text-black"
              >
                Siguiente lugar
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pasaporte: todos los lugares; tocas uno y vuelas allá */}
      {lista && (
        <div className="absolute inset-0 z-10 overflow-y-auto bg-black/85 px-4 pt-[max(18px,env(safe-area-inset-top))] pb-8 backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[24px] font-bold">Tu pasaporte de Chile</h2>
            <button
              type="button"
              onClick={() => setLista(false)}
              aria-label="Cerrar pasaporte"
              className="cine-boton grid size-11 place-items-center rounded-full"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <p className="mb-4 text-[15px] text-white/70">
            {total} de {LUGARES.length} sellos. Toca un lugar para ir.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {LUGARES.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setLista(false)
                  if (l.id !== lugar.id) onCambiar(l)
                }}
                className={`cine-sello min-h-[4.5rem] rounded-[16px] p-3 text-left ${sellos[l.id] ? 'ganado' : ''} ${l.id === lugar.id ? 'actual' : ''}`}
              >
                <span className="block text-[15px] leading-tight font-semibold">{l.nombre}</span>
                <span className="mt-1 block text-[13px] text-white/60">
                  {sellos[l.id] ? 'Sello ganado' : l.sub.split('·').pop().trim()}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
