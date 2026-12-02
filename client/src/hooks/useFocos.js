import { useEffect, useState } from 'react'
import { API_URL } from '../services/reportes'

const CADA = 20 * 60 * 1000

/** Focos de calor de las últimas 24 h en Chile (NASA FIRMS). Se actualiza cada 20 minutos. */
export function useFocos({ enLinea }) {
  const [estado, setEstado] = useState({ datos: null, error: null })
  useEffect(() => {
    if (!API_URL || !enLinea) return
    let vivo = true
    const cargar = async () => {
      try {
        const r = await fetch(`${API_URL}/api/focos`)
        if (!r.ok) throw new Error('Sin datos de focos de calor')
        const datos = await r.json()
        if (vivo) setEstado({ datos, error: null })
      } catch (e) {
        if (vivo) setEstado((x) => ({ ...x, error: e.message }))
      }
    }
    cargar()
    const id = setInterval(cargar, CADA)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [enLinea])
  return estado
}

/** El foco más cercano a un punto (km), entre los de las últimas 24 h. */
export function focoMasCercano(focos, punto, distanciaKm) {
  if (!punto || !focos?.length) return null
  let mejor = null
  for (const f of focos) {
    const km = distanciaKm(punto, f)
    if (!mejor || km < mejor.km) mejor = { ...f, km }
  }
  return mejor
}
