// «Looks» de ZUMI: sus estilos (creados con Google Flow / Gemini). Desliza o toca las flechas para
// cambiarle la ropa; el que elijas queda guardado y ZUMI te saluda con él.
import { useEffect, useRef, useState } from 'react'
import { useMundoTactil } from '../hooks/useMundoTactil'

// videos: momentos en que ZUMI se mueve (cada tanto, solo); toque: lo que hace cuando lo tocas.
// De día y de noche pueden ser distintos (la ventana de la sala cambia).
const esDeDia = () => {
  const h = new Date().getHours()
  return h >= 7 && h < 20
}
export const LOOKS = [
  // Regla de los clips de look: ZUMI se expresa con el cuerpo y la cara, pero NO habla (si mueve la boca
  // como hablando, no calza con su voz). Los clips de Mezclilla donde hablaba quedaron en media-original.
  // saludo: la única excepción a «no habla»: en el clip ZUMI dice exactamente esa frase, y la app la
  // dice con su voz de verdad (la del servidor) en el momento en que mueve la boca (`desde`, en ms).
  {
    id: 'invierno',
    nombre: 'Mezclilla',
    fotoDia: 'mezclilla-dia',
    saludo: { noche: { clip: 'mezclilla-buenas-noches', frase: '¡Hola! Buenas noches.', desde: 900 } },
  },
  // Clips «respira» y «asiente»: ZUMI respira, parpadea y mira a la cámara (4 s); empiezan y terminan en
  // la misma pose que la foto del look, así el cambio no se nota. Estos looks tienen una sola foto (la de
  // la sala de noche), por eso sus clips valen de día y de noche.
  {
    id: 'casual',
    nombre: 'Casual',
    videos: { dia: ['casual-respira'], noche: ['casual-respira'] },
    toque: 'casual-rie',
  },
  { id: 'lector', nombre: 'Lector' },
  {
    id: 'elegante',
    nombre: 'Elegante',
    videos: { dia: ['elegante-respira'], noche: ['elegante-respira', 'elegante-respira', 'elegante-bosteza'] },
  },
  { id: 'urbano', nombre: 'Urbano', videos: { dia: ['urbano-asiente'], noche: ['urbano-asiente'] } },
  {
    id: 'campamento',
    nombre: 'Campamento',
    videos: { noche: ['campamento-escucha'], dia: ['campamento-escucha'] },
    toque: 'campamento-rie',
  },
  { id: 'explorador', nombre: 'Explorador' },
  { id: 'montana', nombre: 'Montaña' },
]
const RUTA = `${import.meta.env.BASE_URL}zumi/looks/`
const K = 'ac:zumi-look'

export function lookGuardado() {
  try {
    return localStorage.getItem(K)
  } catch {
    return null
  }
}

export default function ZumiLooks({ onTocar, hablando = false, lookId = null, onCambiar, onDecir }) {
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
  const [dia] = useState(esDeDia)
  const hablandoRef = useRef(hablando)
  hablandoRef.current = hablando
  const clipConVoz = useRef(false) // el clip de saludo sí va con su voz: no se corta al hablar
  // si empieza a hablar, el clip suelto se corta para que no hable encima del video
  useEffect(() => {
    if (hablando && !clipConVoz.current) setClip(null)
  }, [hablando])
  const video = useRef(null)
  const caja = useRef(null)
  const mundo = useRef(null)
  const lk = LOOKS[i]
  const clipsDe = (x) => x.videos?.[dia ? 'dia' : 'noche'] ?? []
  const reproducir = (nombre) => {
    if (!nombre) return
    clipConVoz.current = false
    setClip(`${nombre}:${Date.now()}`)
  }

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
    if (!s || ya || calma || !onDecir) return
    let t1
    let t2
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
      clipConVoz.current = true
      setClip(`${s.clip}:${Date.now()}`)
      t2 = setTimeout(() => onDecir(s.frase), s.desde ?? 0)
    }
    t1 = setTimeout(probar, espera)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i])

  // ZUMI se mueve solo cada 3 a 6 segundos (si el look tiene videos y no ahorras datos). Antes del
  // primero, precalienta los clips del look en segundo plano, así el primer movimiento no espera la red.
  useEffect(() => {
    setClip(null)
    const lista = clipsDe(lk)
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData
    if (!lista.length || calma) return
    const extra = [lk.toque, lk.saludo?.[dia ? 'dia' : 'noche']?.clip].filter(Boolean)
    const pre = [...new Set([...lista, ...extra])].slice(0, 4).map((n) => {
      const v = document.createElement('video')
      v.muted = true
      v.preload = 'auto'
      v.src = `${RUTA}videos/${n}.mp4`
      v.load()
      return v
    })
    let t = setTimeout(function otro() {
      if (!document.hidden && !hablandoRef.current && !clipConVoz.current)
        reproducir(lista[Math.floor(Math.random() * lista.length)])
      t = setTimeout(otro, 3000 + Math.random() * 3000)
    }, 1200)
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
    v.play().catch(() => setClip(null))
  }, [clip])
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
      setDicho(onTocar?.() ?? null)
      const lista = clipsDe(lk)
      reproducir(lk.toque ?? lista[Math.floor(Math.random() * lista.length)])
    },
  })
  return (
    <div
      ref={caja}
      className={`zumi-looks absolute inset-0 overflow-hidden bg-[#1b1410] ${hablando ? 'zumi-look-habla' : ''}`}
      style={{ touchAction: 'none', perspective: '1100px' }}
    >
      <div
        ref={mundo}
        className="zumi-look-mundo absolute inset-0 will-change-transform"
        style={{ transformOrigin: '50% 50%' }}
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
        </div>
        {clip && (
          <video
            ref={video}
            key={clip.split(':')[0]}
            src={`${RUTA}videos/${clip.split(':')[0]}.mp4`}
            muted
            playsInline
            preload="auto"
            onEnded={() => {
              clipConVoz.current = false
              setClip(null)
            }}
            onError={() => {
              clipConVoz.current = false
              setClip(null)
            }}
            className="zumi-look-video pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 38%' }}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="escenario-velo pointer-events-none absolute inset-0" aria-hidden="true" />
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
