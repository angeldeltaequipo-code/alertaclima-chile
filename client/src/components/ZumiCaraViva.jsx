// La foto del look de ZUMI, viva: parpadea, mira, respira y, al hablar, abre la boca con su voz real
// (WebGL en tiempo real). Si el teléfono no puede (sin WebGL), no se muestra y queda la foto de siempre.
import { useEffect, useRef, useState } from 'react'
import { CaraViva, animoDeFrase } from '../services/caraViva'
import { alCambiarBoca, energiaVoz } from '../services/labios'
import { alCambiarNarrador } from '../services/narrador'

const RUTA = `${import.meta.env.BASE_URL}zumi/looks/`
const pedidos = {}
const puntos = (url) =>
  (pedidos[url] ??= fetch(url)
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({})))

// foto: clave en el archivo de puntos; por defecto, los looks (zumi/looks/<foto>.webp y cara.json)
export default function ZumiCaraViva({
  foto,
  imagen = null,
  datos = `${RUTA}cara.json`,
  hablando = false,
  modo = null,
  pausa = false,
  onListo,
  className = 'absolute inset-0 h-full w-full object-cover',
  style = { objectPosition: '50% 38%' },
}) {
  const lienzo = useRef(null)
  const motor = useRef(null)
  const [visible, setVisible] = useState(false)
  const estado = useRef({ hablando, pausa, modo })
  estado.current = { hablando, pausa, modo }

  // crear el motor una vez
  useEffect(() => {
    let m
    try {
      const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      m = new CaraViva(lienzo.current, { energia: energiaVoz, reducido })
    } catch {
      onListo?.(false)
      return
    }
    motor.current = m
    if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('depurar')) window.__cara = m
    const fuera = alCambiarBoca((v) => m.ponerVisema(v))
    // la cara acompaña lo que dice: preocupado ante un peligro, contento con buenas noticias, curioso al preguntar
    let fraseVista = null
    const fueraNarrador = alCambiarNarrador((e) => {
      const f = e.frases?.[e.frase]
      if (!e.hablando || f == null || f === fraseVista) return
      fraseVista = f
      m.ponerAnimo(animoDeFrase(typeof f === 'string' ? f : f?.texto))
    })
    let raf = 0
    let impar = false
    const cuadro = (t) => {
      raf = requestAnimationFrame(cuadro)
      if (document.hidden || estado.current.pausa) return
      // en calma basta con 30 cuadros por segundo (ahorra batería); hablando o atento, 60
      const calma = !estado.current.hablando && !estado.current.modo
      if (calma && (impar = !impar)) return
      m.ponerHablando(estado.current.hablando)
      m.ponerModo(estado.current.modo)
      m.dibujar(t)
    }
    raf = requestAnimationFrame(cuadro)
    const perdido = (e) => {
      e.preventDefault()
      setVisible(false)
      onListo?.(false)
    }
    lienzo.current.addEventListener('webglcontextlost', perdido)
    const c = lienzo.current
    return () => {
      cancelAnimationFrame(raf)
      fuera()
      fueraNarrador()
      c.removeEventListener('webglcontextlost', perdido)
      m.destruir()
      motor.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // cambiar de foto: la anterior sigue a la vista hasta que la nueva esté lista
  useEffect(() => {
    let vivo = true
    const m = motor.current
    if (!m || !foto) return
    setVisible(false)
    puntos(datos)
      .then((P) => {
        if (!P[foto]) throw new Error('sin puntos')
        return m.ponerFoto(imagen ?? `${RUTA}${foto}.webp`, P[foto])
      })
      .then(() => {
        if (!vivo) return
        setVisible(true)
        onListo?.(true)
      })
      .catch(() => vivo && onListo?.(false))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foto])

  return (
    <canvas
      ref={lienzo}
      aria-hidden="true"
      className={`zumi-cara-viva pointer-events-none transition-opacity duration-300 ${className} ${visible ? 'opacity-100' : 'opacity-0'}`}
      style={style}
    />
  )
}
