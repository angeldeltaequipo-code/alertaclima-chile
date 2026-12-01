import { useEffect, useRef, useState } from 'react'
import { crearOido, hayOido } from '../services/oido'
import { callar } from '../services/narrador'
const ICONOS = {
  ahora: (
    <g fill="none" stroke="currentColor" strokeWidth="inherit" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="9" r="3.5" />
      <path d="M9 2.5v1.5M3.5 9H2M4.4 4.4l1 1M13.6 4.4l-1 1" />
      <path d="M8 20h9.5a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" />
    </g>
  ),
  radar: (
    <g fill="none" stroke="currentColor" strokeWidth="inherit" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 12l6-6" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </g>
  ),
  riesgos: (
    <g fill="none" stroke="currentColor" strokeWidth="inherit" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12h4l2-6 3 12 3-9 2 3h6" />
    </g>
  ),
  chat: (
    <g fill="none" stroke="currentColor" strokeWidth="inherit" strokeLinejoin="round" strokeLinecap="round">
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </g>
  ),
  ajustes: (
    <g fill="none" stroke="currentColor" strokeWidth="inherit" strokeLinecap="round">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2.2" />
      <circle cx="8" cy="17" r="2.2" />
    </g>
  ),
}

const PESTANAS = [
  { id: 'riesgos', etiqueta: 'Riesgos' },
  { id: 'radar', etiqueta: 'Mapa' },
  { id: 'ahora', etiqueta: 'ZUMI', centro: true },
  { id: 'chat', etiqueta: 'Chat' },
  { id: 'ajustes', etiqueta: 'Ajustes' },
]

const MIC = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
)

/**
 * ZUMI al medio, como un audio de WhatsApp: un toque te lleva donde ZUMI; mantenerlo apretado graba lo
 * que dices y, al soltar, ZUMI te responde con su voz. Si deslizas el dedo fuera del botón, se cancela.
 */
function BotonZumi({ activa, onIr, onVoz }) {
  const [grabando, setGrabando] = useState(false)
  const [oido, setOido] = useState('')
  const [aviso, setAviso] = useState(null)
  const espera = useRef(0)
  const o = useRef(null)
  const cancelado = useRef(false)
  const mantuvo = useRef(false)

  const empezar = (e) => {
    e.preventDefault()
    cancelado.current = false
    mantuvo.current = false
    clearTimeout(espera.current)
    // un toque corto navega; recién a los 300 ms empieza a grabar
    espera.current = setTimeout(async () => {
      mantuvo.current = true
      if (!hayOido()) {
        setAviso('Tu teléfono no permite hablarle a ZUMI. Escríbele tocando «Hablar con ZUMI».')
        return
      }
      callar()
      navigator.vibrate?.(20)
      setOido('')
      setGrabando(true)
      o.current = crearOido({ alParcial: setOido })
      try {
        await o.current.empezar()
      } catch (err) {
        setGrabando(false)
        o.current = null
        setAviso(err.message)
      }
    }, 300)
  }
  const soltar = async () => {
    clearTimeout(espera.current)
    if (!mantuvo.current) return onIr() // fue un toque
    if (!o.current) return
    const oidoAhora = o.current
    o.current = null
    const t = await oidoAhora.terminar()
    setGrabando(false)
    setOido('')
    if (cancelado.current) return
    navigator.vibrate?.(12)
    if (t) onVoz(t)
    else setAviso('No te escuché. Mantén apretado y habla cerca del teléfono.')
  }
  const cancelar = () => {
    clearTimeout(espera.current)
    if (!o.current) return
    cancelado.current = true
    o.current.cancelar()
    o.current = null
    setGrabando(false)
    setOido('')
  }
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 4200)
    return () => clearTimeout(t)
  }, [aviso])

  return (
    <>
      {(grabando || aviso) && (
        <div role="status" className="nav-grabando pointer-events-none absolute bottom-[calc(100%+1.6rem)] left-1/2 z-10 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 rounded-3xl px-4 py-3 text-center text-[16px] leading-snug font-semibold">
          {grabando ? (oido ? `«${oido}»` : 'Te escucho… habla y suelta para enviar') : aviso}
          {grabando && <span className="mt-1 block text-[13px] font-normal opacity-75">Desliza el dedo fuera para cancelar</span>}
        </div>
      )}
      <button
        type="button"
        onPointerDown={empezar}
        onPointerUp={soltar}
        onPointerLeave={(e) => (e.pointerType === 'mouse' ? null : grabando ? cancelar() : clearTimeout(espera.current))}
        onPointerCancel={cancelar}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onIr())}
        aria-current={activa ? 'page' : undefined}
        aria-label={activa ? 'ZUMI. Mantén apretado para hablarle' : 'Ir donde ZUMI. Mantén apretado para hablarle'}
        className={`relative flex min-h-[3.75rem] w-full touch-none flex-col items-center justify-center gap-1 text-[11.5px] font-medium tracking-[0.01em] select-none ${activa ? 'text-texto' : 'text-texto-2'}`}
      >
        <span className={`nav-centro relative -mt-6 block size-14 rounded-full ${activa ? 'activa' : ''} ${grabando ? 'grabando' : ''}`}>
          <img src={`${import.meta.env.BASE_URL}zumi/zumi-portal-256.webp`} alt="" width="56" height="56" draggable="false" className="pointer-events-none size-full rounded-full object-cover" />
          <span className="nav-centro-mic absolute -right-1 -bottom-0.5 grid size-6 place-items-center rounded-full" aria-hidden="true">
            {MIC}
          </span>
        </span>
        {grabando ? 'Suelta' : 'ZUMI'}
      </button>
    </>
  )
}

/** Barra inferior con cinco destinos al alcance del pulgar; ZUMI (la portada) al medio. */
export default function Navegacion({ vista, onCambiar, onVoz = () => {} }) {
  return (
    <nav className="barra-nav safe-bottom relative z-[2] border-t border-linea" aria-label="Secciones">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {PESTANAS.map((p) => {
          const activa = vista === p.id
          return (
            <li key={p.id} className={p.centro ? 'relative' : undefined}>
              {p.centro ? (
                <BotonZumi activa={activa} onIr={() => onCambiar(p.id)} onVoz={onVoz} />
              ) : (
                <button
                  type="button"
                  onClick={() => onCambiar(p.id)}
                  aria-current={activa ? 'page' : undefined}
                  className={`relative flex min-h-[3.75rem] w-full flex-col items-center justify-center gap-1 text-[11.5px] font-medium tracking-[0.01em] ${
                    activa ? 'text-texto' : 'text-texto-2'
                  }`}
                >
                  {<span className={`indicador-nav absolute top-0 h-[2px] w-8 rounded-b-full bg-texto ${activa ? 'opacity-100' : 'scale-x-0 opacity-0'}`} aria-hidden="true" />}
                  <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" className={activa ? '' : 'opacity-80'} style={{ strokeWidth: activa ? 2 : 1.6 }}>
                    {ICONOS[p.id]}
                  </svg>
                  {p.etiqueta}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
