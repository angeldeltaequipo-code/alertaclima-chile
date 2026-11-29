// «Looks» de ZUMI: sus estilos (creados con Google Flow / Gemini). Desliza o toca las flechas para
// cambiarle la ropa; el que elijas queda guardado y ZUMI te saluda con él.
import { useEffect, useRef, useState } from 'react'

// videos: momentos en que ZUMI se mueve (cada tanto, solo); toque: lo que hace cuando lo tocas.
// De día y de noche pueden ser distintos (la ventana de la sala cambia).
const esDeDia = () => {
  const h = new Date().getHours()
  return h >= 7 && h < 20
}
export const LOOKS = [
  { id: 'invierno', nombre: 'Mezclilla', fotoDia: 'mezclilla-dia', videos: { noche: ['mezclilla-noche-1', 'mezclilla-noche-2'], dia: ['mezclilla-dia'] } },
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

export default function ZumiLooks({ onTocar }) {
  const [i, setI] = useState(() => {
    try {
      const v = localStorage.getItem(K)
      return Math.max(0, LOOKS.findIndex((l) => l.id === v))
    } catch {
      return 0
    }
  })
  const [dicho, setDicho] = useState(null)
  const [clip, setClip] = useState(null) // video que se está viendo encima de la foto
  const [dia] = useState(esDeDia)
  const inicio = useRef(null)
  const video = useRef(null)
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
      if (!document.hidden) reproducir(lista[Math.floor(Math.random() * lista.length)])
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
      className="zumi-looks absolute inset-0 overflow-hidden bg-[#1b1410]"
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
      {LOOKS.map((x, k) => (
        <img
          key={x.id}
          src={`${RUTA}${dia && x.fotoDia ? x.fotoDia : x.id}.webp`}
          alt={k === i ? `ZUMI con su look ${x.nombre}` : ''}
          loading={k === i ? 'eager' : 'lazy'}
          className={`zumi-look-img absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${k === i ? 'opacity-100' : 'opacity-0'}`}
          style={{ objectPosition: '50% 38%' }}
          draggable={false}
        />
      ))}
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
        <p className="vidrio absolute top-[6.6rem] right-3 left-3 mx-auto max-w-sm rounded-2xl px-3 py-2 text-[14px] leading-snug" aria-live="polite">
          {dicho}
        </p>
      )}
      <div className="absolute top-[38%] right-0 left-0 flex justify-between px-2">
        <button type="button" onClick={() => ir(-1)} aria-label="Look anterior" className="vidrio grid size-10 place-items-center rounded-full text-[18px]">
          ‹
        </button>
        <button type="button" onClick={() => ir(1)} aria-label="Look siguiente" className="vidrio grid size-10 place-items-center rounded-full text-[18px]">
          ›
        </button>
      </div>
      <p className="vidrio pointer-events-none absolute top-[4.4rem] left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[12px] font-semibold whitespace-nowrap opacity-90">
        Look {l.nombre} · {i + 1}/{LOOKS.length}
      </p>
    </div>
  )
}
