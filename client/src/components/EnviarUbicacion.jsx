// Hoja «Enviar mi ubicación en vivo»: eliges cuánto tiempo, y ZUMI te da un enlace para mandar por
// WhatsApp (o lo que sea). Quien lo abra ve dónde estás en el mapa, sin instalar nada ni tener cuenta.
import { useEffect, useState } from 'react'
import { detenerEnvio, empezarEnvio, enlaceDe, envioActual } from '../services/ubicacionViva'
import { rastro } from '../services/rastro'

const DURACIONES = [
  [1, '1 hora'],
  [3, '3 horas'],
  [8, '8 horas'],
]
const hhmm = (t) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export default function EnviarUbicacion({ nombre = '', onCerrar }) {
  const [envio, setEnvio] = useState(envioActual)
  const [horas, setHoras] = useState(3)
  const [copiado, setCopiado] = useState(false)
  const [sinGps, setSinGps] = useState(!('geolocation' in navigator))
  useEffect(() => {
    if (!envio) return
    const t = setInterval(() => !envioActual() && setEnvio(null), 15000)
    return () => clearInterval(t)
  }, [envio])

  const empezar = () => {
    if (sinGps) return
    navigator.geolocation.getCurrentPosition(
      () => {
        const e = empezarEnvio({ horas, nombre })
        setEnvio(e)
        rastro('mapa', `ubicacion-viva:${horas}h`)
      },
      () => setSinGps(true),
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }
  const detener = () => {
    detenerEnvio()
    setEnvio(null)
    rastro('mapa', 'ubicacion-viva:detener')
  }
  const enlace = envio ? enlaceDe(envio) : ''
  const texto = `Te mando mi ubicación en vivo con ZUMI. Ábrela y me ves en el mapa mientras llegas: ${enlace}`
  const copiar = () => navigator.clipboard?.writeText(enlace).then(() => (setCopiado(true), setTimeout(() => setCopiado(false), 2000)))

  return (
    <div className="fixed inset-0 z-[3000] flex items-end justify-center bg-black/45" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-labelledby="t-ubicacion" onClick={(e) => e.stopPropagation()} className="safe-bottom w-full max-w-xl rounded-t-[28px] bg-superficie px-5 pt-3 pb-5 text-texto shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/25" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="t-ubicacion" className="titulo-x text-[24px]">
              Enviar mi ubicación en vivo
            </h2>
            <p className="mt-1 text-[15px] text-texto-2">Para que te vayan a buscar. Quien abra el enlace te ve en el mapa, sin app ni cuenta. Se apaga solo.</p>
          </div>
          <button type="button" onClick={onCerrar} className="grid size-11 shrink-0 place-items-center rounded-full text-[26px]" aria-label="Cerrar">
            ×
          </button>
        </div>

        {!envio ? (
          <>
            <p className="mt-4 text-[14px] font-semibold text-texto-2">¿Por cuánto tiempo?</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Duración">
              {DURACIONES.map(([h, t]) => (
                <button key={h} type="button" role="radio" aria-checked={horas === h} onClick={() => setHoras(h)} className={`min-h-12 rounded-2xl border-2 text-[16px] font-bold ${horas === h ? 'border-white bg-white text-black' : 'border-linea'}`}>
                  {t}
                </button>
              ))}
            </div>
            <button type="button" onClick={empezar} disabled={sinGps} className="boton-primario mt-4 min-h-14 w-full text-[18px] disabled:opacity-50">
              Crear el enlace
            </button>
            {sinGps && <p className="mt-2 text-[14px] text-peligro">Necesito permiso de ubicación. Actívalo para ZUMI en los ajustes del teléfono.</p>}
            <p className="mt-3 text-[13px] leading-snug text-texto-2">Tu posición viaja cifrada; solo quien tenga el enlace la ve. Mantén ZUMI abierta (o la pantalla encendida) para que siga actualizándose.</p>
          </>
        ) : (
          <>
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#3ddc84]/15 px-3 py-1 text-[14px] font-semibold text-[#3ddc84]">
              <span className="size-2 animate-pulse rounded-full bg-[#3ddc84]" aria-hidden="true" /> Enviando hasta las {hhmm(envio.hasta)}
            </p>
            <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener" className="boton-primario mt-3 flex min-h-14 w-full items-center justify-center text-[18px]">
              Mandar por WhatsApp
            </a>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={copiar} className="boton-linea min-h-12 text-[15px] !text-texto">
                {copiado ? '¡Copiado!' : 'Copiar enlace'}
              </button>
              {navigator.share && (
                <button type="button" onClick={() => navigator.share({ text: texto }).catch(() => {})} className="boton-linea min-h-12 text-[15px] !text-texto">
                  Otra app
                </button>
              )}
            </div>
            <p className="mt-3 text-[13px] break-all text-texto-2">{enlace}</p>
            <button type="button" onClick={detener} className="mt-3 min-h-11 w-full text-[15px] font-semibold text-peligro underline">
              Dejar de enviar
            </button>
          </>
        )}
      </div>
    </div>
  )
}
