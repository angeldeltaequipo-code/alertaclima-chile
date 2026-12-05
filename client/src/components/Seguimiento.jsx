// Banda sobre el mapa cuando sigues a alguien que te mandó su ubicación en vivo: dónde está, hace cuánto,
// a qué distancia, y los botones «Cómo llegar» (ruta de ZUMI desde donde estás) y «Dejar de seguir».
import { useEffect, useState } from 'react'
import { dejarDeSeguir, leerSeguido } from '../services/ubicacionViva'

const km = (a, b) => {
  if (!a || !b) return null
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}
const hace = (t) => {
  const s = Math.round((Date.now() - t) / 1000)
  return s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.round(s / 60)} min` : `hace ${Math.round(s / 3600)} h`
}

export default function Seguimiento({ seguido, miPos, onPosicion, onRuta, onCerrar }) {
  const [d, setD] = useState(null)
  const [estado, setEstado] = useState('buscando') // buscando | vivo | terminado | sin-senal
  useEffect(() => {
    let vivo = true
    const leer = async () => {
      try {
        const x = await leerSeguido(seguido)
        if (!vivo) return
        if (!x) return setEstado((e) => (e === 'vivo' ? 'sin-senal' : 'buscando'))
        setD(x)
        setEstado(x.terminado ? 'terminado' : 'vivo')
        if (!x.terminado) onPosicion?.(x)
      } catch {
        if (vivo) setEstado('sin-senal')
      }
    }
    leer()
    const t = setInterval(leer, 10000)
    return () => {
      vivo = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seguido.grupo])
  const nombre = d?.nombre || seguido.de || 'Alguien'
  const dist = km(miPos, d)
  return (
    <div className="absolute top-3 right-3 left-3 z-[600] rounded-2xl bg-black/85 px-3.5 py-2.5 text-white shadow-xl backdrop-blur">
      <div className="flex items-center gap-2.5">
        <span className={`size-2.5 shrink-0 rounded-full ${estado === 'vivo' ? 'animate-pulse bg-[#3ddc84]' : estado === 'terminado' ? 'bg-white/40' : 'bg-amber-400'}`} aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[15px] leading-tight">
          <b>{nombre}</b>{' '}
          {estado === 'vivo' && d ? (
            <span className="text-white/75">
              · {hace(d.t)}
              {dist != null ? ` · a ${dist < 1 ? `${Math.round(dist * 1000)} m` : `${dist.toFixed(1)} km`}` : ''}
              {d.vel ? ` · ${d.vel} km/h` : ''}
            </span>
          ) : estado === 'terminado' ? (
            <span className="text-white/75">dejó de compartir su ubicación</span>
          ) : estado === 'sin-senal' ? (
            <span className="text-amber-300">sin señal hace un rato; te muestro lo último</span>
          ) : (
            <span className="text-white/75">esperando su primera ubicación…</span>
          )}
        </p>
        <button type="button" onClick={() => (dejarDeSeguir(), onCerrar())} className="shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold text-white/80 underline" aria-label="Dejar de seguir">
          Dejar
        </button>
      </div>
      {d && !d.terminado && (
        <button type="button" onClick={() => onRuta({ lat: d.lat, lng: d.lng, nombre: `${nombre} (en vivo)` })} className="mt-2 min-h-11 w-full rounded-xl bg-white text-[16px] font-bold text-black">
          Cómo llegar hasta {nombre}
        </button>
      )}
    </div>
  )
}
