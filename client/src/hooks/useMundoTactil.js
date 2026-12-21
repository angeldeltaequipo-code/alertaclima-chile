// Jugar con la dimensión: la escena de ZUMI responde al dedo como si tuviera volumen.
// - Un dedo (sin zoom): la escena se inclina hacia donde está el dedo y se acerca un poco (paralaje);
//   al soltar, vuelve sola con un resorte. Si fue un deslizamiento largo y rápido, se avisa (cambio de look).
// - Dos dedos: zoom (1× a 1,7×) alrededor del punto del pellizco. Los clips son de 720 px: más allá
//   de 1,7× se ven pixelados, así que el zoom se detiene ahí.
// - Un dedo con zoom: mueve la escena. Doble toque: vuelve a 1×.
// Todo se aplica con `transform` directo al elemento (sin pasar por React), para que vaya a 60 fps.
import { useEffect, useRef } from 'react'

const lim = (v, a, b) => Math.min(b, Math.max(a, v))
const ZOOM_MAX = 1.7

export function useMundoTactil(caja, mundo, { onDeslizar, onTocar, activo = true } = {}) {
  const cb = useRef({ onDeslizar, onTocar })
  useEffect(() => {
    cb.current = { onDeslizar, onTocar }
  })
  useEffect(() => {
    const c = caja.current
    const m = mundo.current
    if (!c || !m || !activo) return
    const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const dedos = new Map() // pointerId → {x, y}
    const st = { esc: 1, tx: 0, ty: 0, rx: 0, ry: 0 }
    let zoom = 1 // escala elegida con el pellizco (el paralaje acerca aparte, y no cuenta como zoom)
    let base = null // estado al empezar el gesto
    let pellizco = null // {d0, cx, cy, esc0, tx0, ty0}
    let t0 = 0
    let x0 = 0
    let y0 = 0
    let movio = false
    let ultimoToque = 0
    let raf = 0

    // Mientras se mueve, la capa va en la GPU (will-change) para ir fluida; al quedar quieta se suelta,
    // así el navegador vuelve a dibujar la escena a su tamaño real y no queda borrosa ni pixelada.
    let quieto = 0
    const pintar = (suave = false) => {
      cancelAnimationFrame(raf)
      clearTimeout(quieto)
      raf = requestAnimationFrame(() => {
        const plano = Math.abs(st.rx) < 0.05 && Math.abs(st.ry) < 0.05
        m.style.willChange = 'transform'
        m.style.transition = suave ? 'transform 560ms cubic-bezier(.22,1.2,.36,1)' : 'none'
        m.style.transform = plano
          ? `translate(${st.tx}px, ${st.ty}px) scale(${st.esc})`
          : `translate3d(${st.tx}px, ${st.ty}px, 0) scale(${st.esc}) rotateX(${st.rx}deg) rotateY(${st.ry}deg)`
        quieto = setTimeout(() => {
          if (!dedos.size) m.style.willChange = 'auto'
        }, suave ? 700 : 250)
      })
    }
    const acotar = () => {
      // con zoom, la escena no puede dejar bordes vacíos
      const r = c.getBoundingClientRect()
      const mx = ((st.esc - 1) * r.width) / 2
      const my = ((st.esc - 1) * r.height) / 2
      st.tx = lim(st.tx, -mx, mx)
      st.ty = lim(st.ty, -my, my)
    }
    const centro = () => {
      const [a, b] = [...dedos.values()]
      return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
    }

    // Giroscopio: al inclinar el teléfono la escena se ladea un poco (cuando no hay dedos ni zoom).
    // El iPhone pide permiso y solo se puede pedir en un toque; se pide una vez y se recuerda la respuesta.
    let giroBase = null
    const giro = (ev) => {
      if (dedos.size || zoom > 1.01 || calma || document.hidden) return
      if (ev.gamma == null || ev.beta == null) return
      if (!giroBase) giroBase = { g: ev.gamma, b: ev.beta }
      const g = lim(ev.gamma - giroBase.g, -30, 30)
      const bb = lim(ev.beta - giroBase.b, -30, 30)
      st.ry = st.ry * 0.8 + (g / 30) * 7 * 0.2
      st.rx = st.rx * 0.8 + (-bb / 30) * 5 * 0.2
      st.tx = st.tx * 0.8 + (g / 30) * 6 * 0.2
      st.ty = st.ty * 0.8 + (bb / 30) * 4 * 0.2
      pintar()
    }
    let giroActivo = false
    const activarGiro = async () => {
      if (giroActivo || calma || typeof DeviceOrientationEvent === 'undefined') return
      try {
        if (typeof DeviceOrientationEvent.requestPermission === 'function') {
          if (localStorage.getItem('ac:giro') === 'no') return
          const r = await DeviceOrientationEvent.requestPermission()
          localStorage.setItem('ac:giro', r === 'granted' ? 'si' : 'no')
          if (r !== 'granted') return
        }
        giroActivo = true
        window.addEventListener('deviceorientation', giro)
      } catch {
        /* sin giroscopio o sin permiso */
      }
    }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function')
      activarGiro()

    const abajo = (e) => {
      if (e.target.closest('button')) return
      c.setPointerCapture?.(e.pointerId)
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (dedos.size === 1) {
        t0 = performance.now()
        x0 = e.clientX
        y0 = e.clientY
        movio = false
        base = { ...st }
        pellizco = null
      } else if (dedos.size === 2) {
        const { cx, cy, d } = centro()
        pellizco = { d0: d, cx, cy, esc0: st.esc, tx0: st.tx, ty0: st.ty }
        st.rx = st.ry = 0
      }
    }
    const mueve = (e) => {
      if (!dedos.has(e.pointerId)) return
      dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const r = c.getBoundingClientRect()
      if (dedos.size >= 2 && pellizco) {
        const { cx, cy, d } = centro()
        const esc = lim((pellizco.esc0 * d) / Math.max(1, pellizco.d0), 1, ZOOM_MAX)
        zoom = esc
        // el punto bajo los dedos se queda bajo los dedos
        const ox = pellizco.cx - r.left - r.width / 2
        const oy = pellizco.cy - r.top - r.height / 2
        const k = esc / pellizco.esc0
        st.tx = pellizco.tx0 * k + ox * (1 - k) + (cx - pellizco.cx)
        st.ty = pellizco.ty0 * k + oy * (1 - k) + (cy - pellizco.cy)
        st.esc = esc
        acotar()
        movio = true
        pintar()
        return
      }
      const dx = e.clientX - x0
      const dy = e.clientY - y0
      if (Math.hypot(dx, dy) > 6) movio = true
      if (zoom > 1.01) {
        // con zoom: un dedo mueve la escena
        st.tx = base.tx + dx
        st.ty = base.ty + dy
        acotar()
        pintar()
        return
      }
      if (calma) return
      // sin zoom: paralaje. La escena se inclina hacia el dedo y se acerca un poco.
      const px = (e.clientX - r.left) / r.width - 0.5
      const py = (e.clientY - r.top) / r.height - 0.5
      st.ry = px * 14
      st.rx = -py * 10
      st.tx = dx * 0.06
      st.ty = dy * 0.04
      st.esc = 1.04
      pintar()
    }
    const reposo = (suave = true) => {
      zoom = 1
      st.esc = 1
      st.tx = st.ty = st.rx = st.ry = 0
      pintar(suave)
    }
    const termina = (e, cancelado = false) => {
      const p = dedos.get(e.pointerId)
      if (!p) return
      dedos.delete(e.pointerId)
      if (dedos.size === 1 && pellizco) {
        // terminó el pellizco pero queda un dedo: sigue como arrastre
        const [q] = [...dedos.values()]
        x0 = q.x
        y0 = q.y
        base = { ...st }
        pellizco = null
        return
      }
      if (dedos.size > 0) return
      const dx = p.x - x0
      const dy = p.y - y0
      const dt = performance.now() - t0
      pellizco = null
      if (zoom <= 1.01) reposo() // sin zoom: vuelve sola (resorte)
      if (cancelado || e.target.closest('button')) return
      if (!movio) {
        const ahora = performance.now()
        if (ahora - ultimoToque < 320) {
          reposo() // doble toque: vuelve a 1×
          ultimoToque = 0
          return
        }
        ultimoToque = ahora
        activarGiro() // el iPhone solo deja pedir el giroscopio dentro de un toque
        cb.current.onTocar?.(e)
        return
      }
      if (zoom <= 1.01 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 700)
        cb.current.onDeslizar?.(dx < 0 ? 1 : -1)
    }
    const arriba = (e) => termina(e, false)
    const cancela = (e) => termina(e, true)
    c.addEventListener('pointerdown', abajo)
    c.addEventListener('pointermove', mueve)
    c.addEventListener('pointerup', arriba)
    c.addEventListener('pointercancel', cancela)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(quieto)
      window.removeEventListener('deviceorientation', giro)
      c.removeEventListener('pointerdown', abajo)
      c.removeEventListener('pointermove', mueve)
      c.removeEventListener('pointerup', arriba)
      c.removeEventListener('pointercancel', cancela)
      m.style.transform = ''
      m.style.transition = ''
      m.style.willChange = ''
    }
  }, [caja, mundo, activo])
}
