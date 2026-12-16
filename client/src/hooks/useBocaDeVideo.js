// La boca de ZUMI con un video real hablando (hecho con IA), para cualquier frase que diga.
// Cada toma trae medido, cuadro a cuadro, qué tan abierta tiene la boca (un dígito 0-9 por cuadro).
// Mientras suena la voz el video corre (más rápido si su boca no calza con el volumen, para llegar a la
// siguiente sílaba); en cada silencio salta a un cuadro cercano con la boca cerrada y espera ahí. Así la
// boca se abre cuando ZUMI suena y se cierra cuando calla, con cualquier texto.
import { useEffect } from 'react'
import { energiaVoz } from '../services/labios'

/** Primer cuadro con la boca cerrada desde `seg` (hasta medio segundo hacia adelante, dentro del tramo). */
export function cuadroCerrado(pista, fps, seg, desde = 0, hasta = Infinity) {
  if (!pista) return null
  const i0 = Math.max(Math.round(desde * fps), Math.round(seg * fps))
  const fin = Math.min(pista.length, Math.round(hasta * fps))
  for (let d = 0; d <= fps / 2; d++) {
    const i = i0 + d
    if (i >= fin) break
    if (Number(pista[i]) <= 2) return i / fps
  }
  return null
}

/**
 * @param {{ current: HTMLVideoElement | null }} ref  el video de la toma
 * @param {boolean} activo  true mientras ZUMI habla con esta toma en pantalla
 * @param {{ pista?: string, fps?: number, desde?: number, hasta?: number }} toma
 */
export function useBocaDeVideo(ref, activo, { pista, fps = 24, desde = 0, hasta } = {}) {
  useEffect(() => {
    const v = ref.current
    if (!activo || !v) return
    const fin = hasta ?? (pista ? pista.length / fps : Infinity)
    const abierta = (seg) =>
      pista ? Number(pista[Math.min(pista.length - 1, Math.max(0, Math.round(seg * fps)))] ?? 0) / 9 : null
    // empezar en un cuadro con la boca cerrada: la primera sílaba la abre junto con la voz
    const inicio = cuadroCerrado(pista, fps, desde, desde, fin) ?? desde
    try {
      v.currentTime = inicio
    } catch {
      /* aún sin datos */
    }
    v.play().catch(() => {})
    let raf = 0
    let ultimoSonido = performance.now()
    let callado = false
    // Si el teléfono no deja medir el volumen (iPhone, voz de respaldo), la energía queda en 0: hasta oír
    // el primer sonido medible la toma corre normal, para que ZUMI no se vea congelado.
    let oyo = false
    const paso = (t) => {
      raf = requestAnimationFrame(paso)
      // al llegar al final del tramo vuelve a un punto al azar del tramo (con la boca cerrada), no siempre
      // al comienzo: así no se nota que el mismo movimiento se repite
      if (v.currentTime >= fin - 0.05) {
        const azar = desde + Math.random() * Math.max(0, fin - desde - 1)
        v.currentTime =
          cuadroCerrado(pista, fps, azar, desde, fin) ?? cuadroCerrado(pista, fps, desde, desde, fin) ?? desde
      }
      const e = energiaVoz()
      if (e > 0.06) {
        ultimoSonido = t
        oyo = true
      }
      if (!oyo) {
        if (v.paused) v.play().catch(() => {})
        v.playbackRate = 1
        return
      }
      const ahoraCallado = t - ultimoSonido > 120
      if (ahoraCallado && !callado) {
        callado = true
        const o = abierta(v.currentTime)
        const destino = o != null && o > 0.3 ? cuadroCerrado(pista, fps, v.currentTime, desde, fin) : null
        if (destino != null) v.currentTime = destino
        v.pause()
      } else if (!ahoraCallado && callado) {
        callado = false
        v.play().catch(() => {})
      }
      if (!callado) {
        const o = abierta(v.currentTime)
        v.playbackRate =
          o == null ? (e > 0.5 ? 1.12 : 1) : Math.min(1.5, 0.92 + Math.abs(Math.min(1, e * 1.4) - o) * 0.75)
      }
    }
    raf = requestAnimationFrame(paso)
    return () => {
      cancelAnimationFrame(raf)
      v.playbackRate = 1
    }
  }, [ref, activo, pista, fps, desde, hasta])
}
