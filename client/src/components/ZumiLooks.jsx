// «Looks» de ZUMI: sus estilos (creados con Google Flow / Gemini). Desliza o toca las flechas para
// cambiarle la ropa; el que elijas queda guardado y ZUMI te saluda con él.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import BocaPegada, { cajaDeBoca } from './BocaPegada'
import BOCAS from '../../public/zumi/looks/bocas.json'

// videos: momentos en que ZUMI se mueve (cada tanto, solo); toque: lo que hace cuando lo tocas.
// De día y de noche pueden ser distintos (la ventana de la sala cambia).
const esDeDia = () => {
  const h = new Date().getHours()
  return h >= 7 && h < 20
}
export const LOOKS = [
  {
    id: 'invierno',
    nombre: 'Mezclilla',
    fotoDia: 'mezclilla-dia',
    videos: { noche: ['mezclilla-noche-1', 'mezclilla-noche-2'], dia: ['mezclilla-dia'] },
  },
  { id: 'casual', nombre: 'Casual', toque: 'casual-rie' },
  { id: 'lector', nombre: 'Lector' },
  { id: 'elegante', nombre: 'Elegante' },
  { id: 'urbano', nombre: 'Urbano' },
  { id: 'campamento', nombre: 'Campamento', videos: { noche: ['campamento-escucha'], dia: ['campamento-escucha'] } },
  { id: 'explorador', nombre: 'Explorador' },
  { id: 'montana', nombre: 'Montaña' },
]
const RUTA = `${import.meta.env.BASE_URL}zumi/looks/`
const K = 'ac:zumi-look'

/** Dónde queda la boca del look en pantalla (la foto va con object-fit: cover y posición 50% 38%). */
function cajaBoca(lookId, ancho, alto) {
  const l = BOCAS.looks[lookId]
  if (!l || !ancho || !alto) return null
  const iw = BOCAS.ancho
  const ih = l.alto ?? BOCAS.alto
  const k = Math.max(ancho / iw, alto / ih)
  return cajaDeBoca(
    { ...l, ancho: iw, boca: BOCAS.boca },
    { left: (ancho - iw * k) * 0.5, top: (alto - ih * k) * 0.38, width: iw * k },
  )
}

export default function ZumiLooks({ onTocar, hablando = false }) {
  const [i, setI] = useState(() => {
    try {
      const v = localStorage.getItem(K)
      return Math.max(
        0,
        LOOKS.findIndex((l) => l.id === v),
      )
    } catch {
      return 0
    }
  })
  const [dicho, setDicho] = useState(null)
  const [clip, setClip] = useState(null) // video que se está viendo encima de la foto
  const [dia] = useState(esDeDia)
  const hablandoRef = useRef(hablando)
  hablandoRef.current = hablando
  // si empieza a hablar, el clip suelto se corta: la boca pegada es la que habla
  useEffect(() => {
    if (hablando) setClip(null)
  }, [hablando])
  const inicio = useRef(null)
  const video = useRef(null)
  const caja = useRef(null)
  const [medida, setMedida] = useState({ ancho: 0, alto: 0 })
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setMedida({ ancho: el.clientWidth, alto: el.clientHeight })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const lk = LOOKS[i]
  const clipsDe = (x) => x.videos?.[dia ? 'dia' : 'noche'] ?? []
  const reproducir = (nombre) => nombre && setClip(`${nombre}:${Date.now()}`)

  // Cada 7 a 12 segundos ZUMI se mueve solo (si el look tiene videos y no ahorras datos).
  useEffect(() => {
    setClip(null)
    const lista = clipsDe(lk)
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if (!lista.length || calma) return
    let t = setTimeout(function otro() {
      if (!document.hidden && !hablandoRef.current) reproducir(lista[Math.floor(Math.random() * lista.length)])
      t = setTimeout(otro, 7000 + Math.random() * 5000)
    }, 2500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  useEffect(() => {
    const v = video.current
    if (!v || !clip) return
    v.currentTime = 0
    v.play().catch(() => setClip(null))
  }, [clip])
  const ir = (d) => {
    const n = (i + d + LOOKS.length) % LOOKS.length
    setI(n)
    setDicho(`¿Te gusta mi look ${LOOKS[n].nombre.toLowerCase()}?`)
    try {
      localStorage.setItem(K, LOOKS[n].id)
    } catch {
      /* sin almacenamiento */
    }
  }
  const l = LOOKS[i]
  return (
    <div
      ref={caja}
      className={`zumi-looks absolute inset-0 overflow-hidden bg-[#1b1410] ${hablando ? 'zumi-look-habla' : ''}`}
      onPointerDown={(e) => (inicio.current = e.clientX)}
      onPointerUp={(e) => {
        const dx = e.clientX - (inicio.current ?? e.clientX)
        if (Math.abs(dx) > 40) ir(dx < 0 ? 1 : -1)
        else if (!e.target.closest('button')) {
          setDicho(onTocar?.() ?? null)
          const lista = clipsDe(lk)
          reproducir(lk.toque ?? lista[Math.floor(Math.random() * lista.length)])
        }
        inicio.current = null
      }}
    >
      {/* Fotos y boca en una misma capa: lo que respira y asiente es la capa, así la boca nunca se despega */}
      <div className="zumi-look-capa absolute inset-0">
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
        {(() => {
          const fotoId = dia && l.fotoDia ? l.fotoDia : l.id
          const c = cajaBoca(fotoId, medida.ancho, medida.alto)
          return c && !clip ? <BocaPegada key={fotoId} hablando={hablando} caja={c} /> : null
        })()}
      </div>
      {clip && (
        <video
          ref={video}
          key={clip.split(':')[0]}
          src={`${RUTA}videos/${clip.split(':')[0]}.mp4`}
          muted
          playsInline
          preload="auto"
          onEnded={() => setClip(null)}
          onError={() => setClip(null)}
          className="zumi-look-video pointer-events-none absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: '50% 38%' }}
          aria-hidden="true"
        />
      )}
      <div className="escenario-velo pointer-events-none absolute inset-0" aria-hidden="true" />
      {dicho && (
        <p
          className="subtitulo-zumi absolute right-4 bottom-[36%] left-4 mx-auto max-w-sm rounded-2xl px-3 py-1.5 text-center text-[14px] leading-snug"
          aria-live="polite"
        >
          {dicho}
        </p>
      )}
      <div className="absolute top-[38%] right-0 left-0 flex justify-between px-2">
        <button
          type="button"
          onClick={() => ir(-1)}
          aria-label="Look anterior"
          className="vidrio grid size-10 place-items-center rounded-full text-[18px]"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={() => ir(1)}
          aria-label="Look siguiente"
          className="vidrio grid size-10 place-items-center rounded-full text-[18px]"
        >
          ›
        </button>
      </div>
      <p className="vidrio pointer-events-none absolute bottom-[36%] left-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap opacity-80">
        Look {l.nombre} · {i + 1}/{LOOKS.length}
      </p>
    </div>
  )
}
