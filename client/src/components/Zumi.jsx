import { useEffect, useState } from 'react'
import PortalZumi from './PortalZumi'
import { NOMBRE, alCambiarNarrador } from '../services/narrador'


/** ZUMI en su portal, para usar en cualquier parte (avisos, botones). */
export function AvatarZumi({ tam = 56, hablando = false, traje = 'casco', className = '' }) {
  return <PortalZumi tam={tam} hablando={hablando} traje={traje} className={className} />
}

function useHablando() {
  const [h, setH] = useState(false)
  useEffect(() => alCambiarNarrador((e) => setH(e.hablando)), [])
  return h
}

/** Botón flotante de ZUMI: aparece solo mientras ZUMI habla (para abrirlo o verlo), porque la barra de abajo
 *  ya tiene su pestaña; así no tapa botones de Ajustes, el mapa ni las listas. */
export function BotonZumi({ onAbrir, traje }) {
  const hablando = useHablando()
  // Cuando ZUMI ya está en su escenario (inicio), el botón no se muestra.
  const [enEscena, setEnEscena] = useState(false)
  useEffect(() => {
    const f = (e) => setEnEscena(Boolean(e.detail))
    window.addEventListener('zumi-escenario', f)
    return () => window.removeEventListener('zumi-escenario', f)
  }, [])
  // Se queda un momento después de callar, para que el toque no se pierda si justo terminó.
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (hablando) {
      setVisible(true)
      return
    }
    const t = setTimeout(() => setVisible(false), 1500)
    return () => clearTimeout(t)
  }, [hablando])
  return (
    <aside aria-label="ZUMI, tu narrador" aria-hidden={!visible || enEscena} className={`zumi-flotante pointer-events-none fixed right-3 bottom-[5.25rem] z-[900] flex items-end gap-2 transition-[transform,opacity] duration-300 ${!visible || enEscena ? 'translate-x-[130%] opacity-0' : ''}`}>
      <button
        type="button"
        onClick={onAbrir}
        aria-label={hablando ? `${NOMBRE} está hablando. Abrir` : `Abrir a ${NOMBRE}, tu narrador del clima`}
        className="boton-zumi pointer-events-auto rounded-full"
      >
        <PortalZumi tam={58} traje={traje} hablando={hablando} />
      </button>
    </aside>
  )
}
