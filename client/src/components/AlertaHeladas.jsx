// Alerta de heladas para el campo: ZUMI avisa a las 20:00 si esa noche va a helar en tu predio y a las
// 03:00 si ya está helando. Pensado para el Maule (fruta, viñas, hortalizas), sirve en todo Chile.
import { useState } from 'react'
import { activarHelada, desactivarHelada, predioGuardado } from '../services/heladas'
import { rastro } from '../services/rastro'

const UMBRALES = [
  [3, '3° · frutales sensibles (paltos, cítricos)'],
  [2, '2° · brotes y flor (cerezos, viñas en primavera)'],
  [1, '1° · la mayoría de los cultivos'],
  [0, '0° · solo helada de verdad'],
  [-2, '−2° · cultivos resistentes'],
]

export default function AlertaHeladas({ punto, comuna }) {
  const [predio, setPredio] = useState(predioGuardado)
  const [abierto, setAbierto] = useState(false)
  const [nombre, setNombre] = useState(predio?.nombre ?? 'Mi predio')
  const [umbral, setUmbral] = useState(predio?.umbral ?? 1)
  const [estado, setEstado] = useState(null) // 'guardando' | { pronostico } | { error }

  const guardar = async (e) => {
    e.preventDefault()
    if (!punto) return setEstado({ error: 'Necesito tu ubicación o tu comuna para saber dónde está el predio.' })
    setEstado('guardando')
    try {
      const r = await activarHelada({ lat: punto.lat ?? punto[0], lng: punto.lng ?? punto[1], nombre, umbral: Number(umbral), comuna: comuna?.cut })
      setPredio(r.predio)
      setEstado({ pronostico: r.pronostico })
      rastro('alerta', 'helada:activar')
    } catch (err) {
      setEstado({ error: err.message })
    }
  }
  const quitar = async () => {
    await desactivarHelada()
    setPredio(null)
    setEstado(null)
    rastro('alerta', 'helada:quitar')
  }

  return (
    <section aria-labelledby="t-heladas" className="tarjeta">
      <button type="button" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto} className="flex w-full items-start justify-between gap-3 text-left">
        <span>
          <h2 id="t-heladas" className="titulo-tarjeta !mb-0">
            ❄️ Alerta de heladas para el campo
          </h2>
          <span className="mt-0.5 block text-[14.5px] text-texto-2">
            {predio ? `Activa en ${predio.nombre} · aviso si baja de ${predio.umbral}°` : 'Te aviso a las 20:00 si esa noche va a helar en tu predio, y a las 3:00 si ya está helando.'}
          </span>
        </span>
        <span className="mt-1 text-texto-2" aria-hidden="true">
          {abierto ? '▾' : '▸'}
        </span>
      </button>
      {abierto && (
        <form onSubmit={guardar} className="mt-3 space-y-3">
          <label className="block">
            <span className="text-[14px] text-texto-2">Nombre del predio</span>
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} className="mt-1 min-h-12 w-full rounded-2xl border-2 border-linea bg-superficie px-4 text-[16px]" />
          </label>
          <label className="block">
            <span className="text-[14px] text-texto-2">Avísame si la mínima baja de…</span>
            <select value={umbral} onChange={(e) => setUmbral(e.target.value)} className="mt-1 min-h-12 w-full rounded-2xl border-2 border-linea bg-superficie px-3 text-[16px]">
              {UMBRALES.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <p className="text-[13px] text-texto-2">
            El predio queda donde estás ahora{comuna ? ` (${comuna.nombre})` : ''}. Si estás en otra parte, ábrelo desde el predio y guarda de nuevo. Usa los avisos de ZUMI de este teléfono.
          </p>
          <div className="flex gap-2">
            <button type="submit" disabled={estado === 'guardando'} className="boton-primario min-h-12 flex-1 text-[16px] disabled:opacity-60">
              {estado === 'guardando' ? 'Guardando…' : predio ? 'Actualizar' : 'Activar alerta'}
            </button>
            {predio && (
              <button type="button" onClick={quitar} className="boton-linea min-h-12 px-4 !text-peligro">
                Quitar
              </button>
            )}
          </div>
          {estado?.error && <p className="text-[14px] text-peligro">{estado.error}</p>}
          {estado?.pronostico && (
            <p className="rounded-2xl bg-superficie-2 px-3.5 py-2.5 text-[14.5px]">
              {estado.pronostico.minima == null
                ? 'Listo. Esta noche te aviso si corresponde.'
                : `Listo. Para esta madrugada la mínima prevista es ${Math.round(estado.pronostico.minima)}° cerca de las ${estado.pronostico.hora}${estado.pronostico.minima <= Number(umbral) ? ': te avisaré a las 20:00.' : ', sin helada a la vista.'}`}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
