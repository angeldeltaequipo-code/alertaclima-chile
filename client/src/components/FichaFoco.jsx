import { distanciaKm } from '../services/riesgos'
import { hace } from '../services/reportes'

/**
 * Ficha de un foco de calor tocado en el mapa. Deja claro que es una detección satelital (puede ser un
 * incendio o una quema) y qué hacer si ves humo o fuego.
 */
export default function FichaFoco({ foco: f, punto, onCerrar }) {
  const km = punto ? Math.round(distanciaKm(punto, f)) : null
  const fuerte = f.frp >= 30
  return (
    <div className="max-h-[70dvh] overflow-y-auto rounded-2xl border-2 border-borde bg-superficie p-4 shadow-xl" role="dialog" aria-label="Foco de calor">
      <div className="flex items-start gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#dc2626] text-[28px]" aria-hidden="true">
          🔥
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-bold tracking-wide text-[#dc2626] uppercase">{fuerte ? 'Foco de calor intenso' : 'Foco de calor'}</p>
          <p className="text-[19px] leading-tight font-bold">{f.comuna ?? 'Chile'}</p>
          <p className="mt-0.5 text-[15px] text-texto-2">
            Visto por satélite {f.hora ? hace(new Date(f.hora)) : 'en las últimas 24 horas'}
            {km != null ? ` · a ${km} km de ti` : ''}
          </p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" className="grid size-10 shrink-0 place-items-center rounded-full text-[22px]">
          ×
        </button>
      </div>
      <p className="mt-3 text-[16px] leading-snug">
        Un satélite de la NASA vio calor fuera de lo normal en este punto. Puede ser un incendio forestal, una quema agrícola o una
        industria: no siempre es un incendio.
      </p>
      <p className="mt-2 text-[16px] leading-snug font-semibold">
        Si ves humo o fuego, avisa al 130 de CONAF o al 132 de Bomberos. Si SENAPRED pide evacuar, hazlo al tiro.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href="tel:130" className="grid min-h-12 place-items-center rounded-full bg-[#dc2626] text-[16px] font-bold text-white">
          Llamar al 130
        </a>
        <a href="tel:132" className="grid min-h-12 place-items-center rounded-full border-2 border-[#dc2626] text-[16px] font-bold text-[#dc2626]">
          Llamar al 132
        </a>
      </div>
      <p className="mt-3 text-[12px] text-texto-2">
        Datos: NASA FIRMS (satélites VIIRS), últimas 24 horas. Los incendios confirmados los informan{' '}
        <a href="https://www.conaf.cl/situacion-nacional-de-incendios-forestales/" target="_blank" rel="noopener" className="underline">
          CONAF
        </a>{' '}
        y SENAPRED.
      </p>
    </div>
  )
}
