import { useEffect, useState } from 'react'
import PortalZumi from './PortalZumi'
import { NOMBRE, alCambiarNarrador } from '../services/narrador'
import { guardar, leer } from '../services/almacen'

/** ZUMI en su portal, para usar en cualquier parte (avisos, botones). */
export function AvatarZumi({ tam = 56, hablando = false, traje = 'casco', className = '' }) {
  return <PortalZumi tam={tam} hablando={hablando} traje={traje} className={className} />
}

function useHablando() {
  const [h, setH] = useState(false)
  useEffect(() => alCambiarNarrador((e) => setH(e.hablando)), [])
  return h
}

/** Botón flotante de ZUMI: su portal, siempre a mano para escuchar el reporte o conversar. */
export function BotonZumi({ onAbrir, traje }) {
  const hablando = useHablando()
  const [globo, setGlobo] = useState(() => !leer('zumi:presentado', false))
  useEffect(() => {
    if (!globo) return
    const t = setTimeout(() => {
      setGlobo(false)
      guardar('zumi:presentado', true)
    }, 9000)
    return () => clearTimeout(t)
  }, [globo])
  // Cuando ZUMI ya está en su escenario (inicio), el botón no se muestra.
  const [enEscena, setEnEscena] = useState(false)
  useEffect(() => {
    const f = (e) => setEnEscena(Boolean(e.detail))
    window.addEventListener('zumi-escenario', f)
    return () => window.removeEventListener('zumi-escenario', f)
  }, [])
  // Se esconde mientras bajas leyendo (para no tapar nada) y vuelve al subir o al detenerte.
  const [oculto, setOculto] = useState(false)
  useEffect(() => {
    let ultimo = new WeakMap()
    let t = 0
    const alMover = (e) => {
      const el = e.target
      if (!(el instanceof Element)) return
      const y = el.scrollTop
      const antes = ultimo.get(el) ?? y
      ultimo.set(el, y)
      if (Math.abs(y - antes) < 4) return
      setOculto(y > antes && y > 120)
      clearTimeout(t)
      t = setTimeout(() => setOculto(false), 1400)
    }
    document.addEventListener('scroll', alMover, { capture: true, passive: true })
    return () => {
      document.removeEventListener('scroll', alMover, { capture: true })
      clearTimeout(t)
    }
  }, [])
  // la invitación «Tócame…» se va sola a los 7 s (no debe tapar los controles del mapa ni de ajustes)
  useEffect(() => {
    if (!globo) return
    const t = setTimeout(() => {
      setGlobo(false)
      guardar('zumi:presentado', true)
    }, 7000)
    return () => clearTimeout(t)
  }, [globo])
  return (
    <aside aria-label="ZUMI, tu narrador" className={`zumi-flotante pointer-events-none fixed right-3 bottom-[5.25rem] z-[900] flex items-end gap-2 transition-[transform,opacity] duration-300 ${(oculto && !hablando) || enEscena ? 'translate-x-[130%] opacity-0' : ''}`}>
      {globo && (
        <p className="globo-zumi pointer-events-auto max-w-[200px] rounded-2xl rounded-br-sm px-3 py-2 text-[14px] leading-snug font-bold">
          ¡Hola! Soy {NOMBRE}. Tócame y te cuento cómo está el clima.
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          setGlobo(false)
          guardar('zumi:presentado', true)
          onAbrir()
        }}
        aria-label={hablando ? `${NOMBRE} está hablando. Abrir` : `Abrir a ${NOMBRE}, tu narrador del clima`}
        className="boton-zumi pointer-events-auto rounded-full"
      >
        <PortalZumi tam={58} traje={traje} hablando={hablando} />
      </button>
    </aside>
  )
}
