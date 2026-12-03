// La boca «pegada»: el sprite de bocas reales de ZUMI (seis formas) sobre una foto o un video suyo en
// reposo. Sigue cada sílaba de su voz (labios) y abre según el volumen real. Se usa con los looks y en
// las escenas que no tienen toma filmada de él hablando.
import { useEffect, useRef } from 'react'
import { VISEMAS, alCambiarBoca, energiaVoz } from '../services/labios'

// Cuánto abre la boca cada forma de sílaba
const ABRE = { reposo: 0, m: 0.25, i: 0.45, e: 0.62, o: 0.72, a: 1 }
const SPRITE = `${import.meta.env.BASE_URL}zumi/marioneta/sala/bocas.webp`

/** `caja` = { x, y, w, h, d } en píxeles de pantalla (d = escala de la cara, para el movimiento). */
export default function BocaPegada({ hablando, caja }) {
  const ref = useRef(null)
  const estado = useRef({ forma: 'reposo', abre: 0 })
  useEffect(() => alCambiarBoca((v) => (estado.current.forma = v)), [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    let ultimo = performance.now()
    const paso = (t) => {
      const dt = Math.min(50, t - ultimo)
      ultimo = t
      const s = estado.current
      const forma = hablando ? s.forma : 'reposo'
      const e = hablando ? energiaVoz() : 0
      const objetivo = hablando ? Math.max(ABRE[forma] ?? 0, e * 0.9) * (forma === 'reposo' && e < 0.12 ? 0 : 1) : 0
      s.abre += (objetivo - s.abre) * Math.min(1, dt * 0.05)
      const f = forma === 'reposo' && s.abre < 0.08 ? 'reposo' : forma === 'reposo' ? 'm' : forma
      const idx = Math.max(0, VISEMAS.indexOf(f))
      el.style.backgroundPosition = `${-idx * 100}% 0`
      el.style.opacity = hablando || s.abre > 0.02 ? '1' : '0'
      el.style.transform = `translateY(${(s.abre * 0.03 * caja.d).toFixed(2)}px)`
      raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [hablando, caja.d])
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="boca-pegada pointer-events-none absolute transition-opacity duration-150"
      style={{ left: caja.x, top: caja.y, width: caja.w, height: caja.h, backgroundImage: `url(${SPRITE})`, backgroundSize: '600% 100%', backgroundRepeat: 'no-repeat', opacity: 0 }}
    />
  )
}

/**
 * Caja de la boca a partir de la pieza (nariz, d, boca) y de cómo se dibujó la imagen en pantalla:
 * `marco` = { left, top, width, height } del cuadro completo (ancho/alto originales en `pieza`).
 */
export function cajaDeBoca(pieza, marco) {
  if (!pieza?.nariz || !marco?.width) return null
  const k = marco.width / pieza.ancho
  const B = pieza.boca ?? { ancho: 1.4, alto: 0.62, bajo: 0.43 }
  const w = B.ancho * pieza.d * k
  const h = B.alto * pieza.d * k
  return { x: marco.left + pieza.nariz[0] * k - w / 2, y: marco.top + (pieza.nariz[1] + B.bajo * pieza.d) * k - h / 2, w, h, d: pieza.d * k }
}
