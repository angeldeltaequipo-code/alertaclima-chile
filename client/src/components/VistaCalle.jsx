// La calle real, a pie: fotos de Mapillary tomadas por personas, por las que se puede avanzar
// como en un paseo (flechas). Muestra siempre quién tomó la foto y cuándo: no es en vivo.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavigationDirection, Viewer } from 'mapillary-js'
import 'mapillary-js/dist/mapillary.css'
import { configCalle, fotosCalle } from '../services/calle'

const fechaLarga = (t) => (t ? new Date(t).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }) : null)

export default function VistaCalle({ punto, onCerrar }) {
  const caja = useRef(null)
  const visor = useRef(null)
  const [estado, setEstado] = useState('buscando') // buscando | listo | sin-fotos | no-configurada | error
  const [foto, setFoto] = useState(null) // { fecha, autor, m }
  const [aviso, setAviso] = useState(null) // «no hay más fotos hacia allá»
  const [fondo, setFondo] = useState(null) // la misma foto, desenfocada, detrás: rellena donde la foto no cubre

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const cfg = await configCalle()
        if (!cfg.activa) return vivo && setEstado('no-configurada')
        const fotos = await fotosCalle(punto)
        if (!vivo) return
        if (!fotos.length) return setEstado('sin-fotos')
        const primera = fotos[0]
        setFoto({ fecha: primera.fecha, autor: primera.autor, m: primera.m })
        setFondo(primera.miniatura)
        const v = new Viewer({ accessToken: cfg.token, container: caja.current, imageId: primera.id, component: {
            cover: false,
            bearing: true,
            sequence: false, // los botones para avanzar son los nuestros (grandes y en español)
            // una foto normal no se arrastra (solo dejaría ver sus bordes); una de 360° sí
            pointer: { dragPan: Boolean(primera.pano) },
          },
        })
        visor.current = v
        v.on('image', (e) => {
          const im = e.image
          if (!vivo || !im) return
          const mini = fotos.find((x) => String(x.id) === String(im.id))?.miniatura
          if (mini) setFondo(mini)
          setAviso(null)
          try {
            v.getComponent('pointer').configure({ dragPan: im.cameraType === 'spherical' })
          } catch {
            /* el visor sigue igual */
          }
          setFoto((f) => ({ ...f, fecha: im.capturedAt ? new Date(im.capturedAt).toISOString().slice(0, 10) : f?.fecha, autor: im.creatorUsername ?? f?.autor, m: null }))
        })
        setEstado('listo')
      } catch (e) {
        console.error('[calle]', e?.stack ?? e)
        if (vivo) setEstado(e.message === 'no-configurada' ? 'no-configurada' : 'error')
      }
    })()
    return () => {
      vivo = false
      visor.current?.remove()
      visor.current = null
    }
  }, [punto.lat, punto.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Avanza o retrocede por la calle (las fotos de un mismo recorrido). */
  const paso = (adelante) =>
    visor.current
      ?.moveDir(adelante ? NavigationDirection.Next : NavigationDirection.Prev)
      .catch(() => setAviso(adelante ? 'No hay más fotos hacia adelante.' : 'No hay más fotos hacia atrás.'))

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onCerrar])

  const mensaje = {
    buscando: 'Buscando fotos de esta calle…',
    'sin-fotos': `Nadie ha fotografiado esta calle todavía${punto.nombre ? ` cerca de ${punto.nombre}` : ''}. Prueba en una avenida o en el centro.`,
    'no-configurada': 'La vista de calle real se está activando. Vuelve en un rato.',
    error: 'No pude traer las fotos de la calle ahora. Revisa tu conexión e inténtalo de nuevo.',
  }[estado]

  return createPortal(
    <div className="vista-calle fixed inset-0 z-[1250] bg-black text-white" role="dialog" aria-label={`Calle real${punto.nombre ? `: ${punto.nombre}` : ''}`}>
      {/* el visor le pone `position: relative` a su caja: por eso va dentro de otra que sí ocupa la pantalla */}
      {fondo && <img src={fondo} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl brightness-90" />}
      <div className="vista-calle-visor absolute inset-0">
        <div ref={caja} style={{ width: '100%', height: '100%' }} />
      </div>
      <div className="absolute top-0 right-0 left-0 flex items-start gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onCerrar} aria-label="Cerrar la calle real" className="vidrio-solido grid size-11 shrink-0 place-items-center rounded-full text-[20px]">
          ✕
        </button>
        <div className="vidrio-solido min-w-0 flex-1 rounded-[18px] px-3 py-2">
          <p className="rotulo flex items-center gap-1.5 !text-[12.5px]">📷 Calle real · foto de personas, no en vivo</p>
          <p className="truncate text-[14.5px] font-semibold">{foto?.fecha ? `Foto del ${fechaLarga(foto.fecha)}` : punto.nombre || 'Aquí'}</p>
        </div>
      </div>
      {mensaje && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center">
          <div className="max-w-sm">
            <img src={`${import.meta.env.BASE_URL}zumi/viajes/avatar.webp`} alt="" loading="lazy" className="mx-auto size-16 rounded-full" />
            <p className="mt-3 text-[16px] leading-snug" aria-live="polite">
              {mensaje}
            </p>
            {estado !== 'buscando' && (
              <button type="button" onClick={onCerrar} className="boton-primario mt-4 px-6">
                Volver
              </button>
            )}
          </div>
        </div>
      )}
      {estado === 'listo' && (
        <>
          <div className="absolute bottom-[max(2.6rem,calc(env(safe-area-inset-bottom)+2.1rem))] left-3 flex items-center gap-2">
            <button type="button" onClick={() => paso(false)} className="calle-paso min-h-12 rounded-full px-4 text-[16px] font-bold">
              ‹ Atrás
            </button>
            <button type="button" onClick={() => paso(true)} className="calle-paso min-h-12 rounded-full px-5 text-[16px] font-bold">
              Avanzar ›
            </button>
          </div>
          {aviso && (
            <p className="calle-paso pointer-events-none absolute bottom-[max(6.4rem,calc(env(safe-area-inset-bottom)+5.9rem))] left-3 rounded-2xl px-3.5 py-2 text-[15px]" aria-live="polite">
              {aviso}
            </p>
          )}
          <p className="pointer-events-none absolute bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-3 max-w-[58%] truncate text-[11.5px] text-white/85 [text-shadow:0_1px_3px_#000]">
            Foto: {foto?.autor ?? 'comunidad'} en Mapillary (CC BY-SA)
          </p>
        </>
      )}
    </div>,
    document.body,
  )
}
