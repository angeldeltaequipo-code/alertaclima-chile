// Lluvia dibujada sobre el look: gotas finas que caen con estela, pocas y suaves, en vez de rayas fijas.
// Se dibuja en un canvas al tamaño real del teléfono (sin escalado) y se detiene cuando no se ve.
import { useEffect, useRef } from 'react'

export default function LluviaSuave({ intensidad = 1 }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    let ancho = 0
    let alto = 0
    let gotas = []
    let raf = 0
    let visible = true
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const nueva = (y = -40) => ({ x: Math.random() * (ancho + 60) - 30, y, l: 14 + Math.random() * 22, v: 9 + Math.random() * 7, a: 0.16 + Math.random() * 0.22 })
    const medir = () => {
      const r = c.getBoundingClientRect()
      ancho = Math.max(1, Math.round(r.width))
      alto = Math.max(1, Math.round(r.height))
      c.width = ancho * dpr
      c.height = alto * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.round(Math.min(120, (ancho * alto) / 5200) * intensidad)
      gotas = Array.from({ length: n }, () => nueva(Math.random() * alto))
    }
    const pintar = () => {
      g.clearRect(0, 0, ancho, alto)
      g.lineCap = 'round'
      g.lineWidth = 1.1
      for (const d of gotas) {
        const grad = g.createLinearGradient(d.x, d.y - d.l, d.x - d.l * 0.12, d.y)
        grad.addColorStop(0, 'rgba(210,230,255,0)')
        grad.addColorStop(1, `rgba(220,236,255,${d.a})`)
        g.strokeStyle = grad
        g.beginPath()
        g.moveTo(d.x + d.l * 0.12, d.y - d.l)
        g.lineTo(d.x, d.y)
        g.stroke()
        if (!quieto) {
          d.y += d.v
          d.x -= d.v * 0.12
          if (d.y - d.l > alto) Object.assign(d, nueva())
        }
      }
      if (!quieto && visible) raf = requestAnimationFrame(pintar)
    }
    medir()
    pintar()
    const ro = new ResizeObserver(() => {
      medir()
      if (quieto) pintar()
    })
    ro.observe(c)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting && document.visibilityState === 'visible'
      cancelAnimationFrame(raf)
      if (visible) pintar()
    })
    io.observe(c)
    const vis = () => {
      visible = document.visibilityState === 'visible'
      cancelAnimationFrame(raf)
      if (visible) pintar()
    }
    document.addEventListener('visibilitychange', vis)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', vis)
    }
  }, [intensidad])
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 1 }} aria-hidden="true" />
}
