// El guardarropa flotante: ZUMI es una sola pantalla y, a su lado, aparecen flotando sus otros looks
// (caritas redondas) para tocar uno y cambiarlo. La primera carita es ZUMI tal cual (sus películas).
// Se abre y se cierra a voluntad; la lista se desplaza hacia abajo (hay más looks de los que caben).
import { useEffect, useRef, useState } from 'react'
import { LOOKS } from './ZumiLooks'
import { rastro } from '../services/rastro'

const RUTA = `${import.meta.env.BASE_URL}zumi/looks/caras/`
const ORIGINAL = `${import.meta.env.BASE_URL}zumi/zumi-portal-256.webp`

/** `actual`: 'cine' (ZUMI original) o el id de un look. `onElegir(id)` con 'cine' o el id. */
export default function Guardarropa({ actual, onElegir, hablando = false }) {
  const [abierto, setAbierto] = useState(false)
  const [hayMas, setHayMas] = useState(false)
  const fila = useRef(null)
  const raiz = useRef(null)
  // solo sus looks: el ZUMI original (sin ropa) ya no se ofrece
  const opciones = LOOKS.map((l) => ({ id: l.id, nombre: l.nombre, cara: `${RUTA}${l.id}.webp` }))
  const act = opciones.find((o) => o.id === actual) ?? opciones[0]

  // al abrir: el look actual queda a la vista y se calcula si hay más abajo
  useEffect(() => {
    if (!abierto) return
    const f = fila.current
    if (!f) return
    const mas = () => setHayMas(f.scrollTop + f.clientHeight < f.scrollHeight - 6)
    f.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest' })
    mas()
    f.addEventListener('scroll', mas, { passive: true })
    // tocar fuera del guardarropa lo cierra
    const fuera = (e) => {
      if (!raiz.current?.contains(e.target)) setAbierto(false)
    }
    const t = setTimeout(() => document.addEventListener('pointerdown', fuera), 50)
    return () => {
      clearTimeout(t)
      f.removeEventListener('scroll', mas)
      document.removeEventListener('pointerdown', fuera)
    }
  }, [abierto])

  const elegir = (id) => {
    onElegir(id)
    rastro('zumi', `look:${id}`)
  }
  return (
    <div ref={raiz} className={`guardarropa ${abierto ? 'abierto' : ''}`} data-hablando={hablando ? '1' : undefined}>
      {!abierto ? (
        <button type="button" onClick={() => setAbierto(true)} aria-label="Cambiar el look de ZUMI" aria-expanded="false" className="guardarropa-boton">
          <img src={act.cara} alt="" width="44" height="44" />
          <span className="guardarropa-mas" aria-hidden="true">
            +
          </span>
        </button>
      ) : (
        <>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el guardarropa" aria-expanded="true" className="guardarropa-cerrar">
            ×
          </button>
          <div ref={fila} role="radiogroup" aria-label="Looks de ZUMI: desliza hacia abajo para ver más" className="guardarropa-fila">
            {opciones.map((o, k) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={o.id === act.id}
                aria-label={o.id === 'cine' ? 'ZUMI tal cual' : `Look ${o.nombre}`}
                onClick={() => elegir(o.id)}
                className={`guardarropa-cara ${o.id === act.id ? 'actual' : ''}`}
                style={{ '--k': Math.min(k, 8) }}
              >
                <img src={o.cara} alt="" width="52" height="52" loading={k < 5 ? 'eager' : 'lazy'} />
                <span>{o.nombre}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Ver más looks"
            onClick={() => fila.current?.scrollBy({ top: 150, behavior: 'smooth' })}
            className={`guardarropa-abajo ${hayMas ? '' : 'invisible'}`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </>
      )}
    </div>
  )
}
