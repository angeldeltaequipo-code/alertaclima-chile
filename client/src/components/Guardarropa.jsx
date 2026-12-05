// El guardarropa flotante: ZUMI es una sola pantalla y, a su lado, aparecen flotando sus otros looks
// (caritas redondas) para tocar uno y cambiarlo. La primera carita es ZUMI tal cual (sus películas).
import { useEffect, useRef, useState } from 'react'
import { LOOKS } from './ZumiLooks'
import { rastro } from '../services/rastro'

const RUTA = `${import.meta.env.BASE_URL}zumi/looks/caras/`
const ORIGINAL = `${import.meta.env.BASE_URL}zumi/zumi-portal-256.webp`

/**
 * `actual`: 'cine' (ZUMI original) o el id de un look. `onElegir(id)` con 'cine' o el id.
 * Cerrado muestra solo una carita (la actual) con un «+»; abierto, la fila completa flotando.
 */
export default function Guardarropa({ actual, onElegir, hablando = false }) {
  const [abierto, setAbierto] = useState(false)
  const cierre = useRef(0)
  const opciones = [{ id: 'cine', nombre: 'ZUMI', cara: ORIGINAL }, ...LOOKS.map((l) => ({ id: l.id, nombre: l.nombre, cara: `${RUTA}${l.id}.webp` }))]
  const act = opciones.find((o) => o.id === actual) ?? opciones[0]
  // se cierra solo a los 6 s sin tocar nada
  useEffect(() => {
    clearTimeout(cierre.current)
    if (abierto) cierre.current = setTimeout(() => setAbierto(false), 6000)
    return () => clearTimeout(cierre.current)
  }, [abierto, actual])
  const elegir = (id) => {
    onElegir(id)
    rastro('zumi', `look:${id}`)
    clearTimeout(cierre.current)
    cierre.current = setTimeout(() => setAbierto(false), 1800)
  }
  return (
    <div className={`guardarropa ${abierto ? 'abierto' : ''}`} data-hablando={hablando ? '1' : undefined}>
      {!abierto && (
        <button type="button" onClick={() => setAbierto(true)} aria-label="Cambiar el look de ZUMI" aria-expanded="false" className="guardarropa-boton">
          <img src={act.cara} alt="" width="44" height="44" />
          <span className="guardarropa-mas" aria-hidden="true">
            +
          </span>
        </button>
      )}
      {abierto && (
        <div role="radiogroup" aria-label="Looks de ZUMI" className="guardarropa-fila">
          {opciones.map((o, k) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={o.id === act.id}
              aria-label={o.id === 'cine' ? 'ZUMI tal cual' : `Look ${o.nombre}`}
              onClick={() => elegir(o.id)}
              className={`guardarropa-cara ${o.id === act.id ? 'actual' : ''}`}
              style={{ '--k': k }}
            >
              <img src={o.cara} alt="" width="52" height="52" loading={k < 4 ? 'eager' : 'lazy'} />
              <span>{o.nombre}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
