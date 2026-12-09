// Después de tocar el aviso de un sismo fuerte: «¿Estás bien?». Un toque avisa a la familia (cifrado),
// o abre el SOS para mandar la ubicación por SMS. Y lo que hay que hacer apenas para de temblar.
import { useEffect } from 'react'
import Hoja from './Hoja'
import EstoyBien from './EstoyBien'
import { hablar } from '../services/narrador'
import { leerGrupo } from '../services/familiaGPS'
import { useFamilia } from './MundoAhora'
import LoSentiste from './LoSentiste'

/** Cómo está cada uno de la familia después del temblor: quién ya dijo «estoy bien» y a quién llamar. */
function PaseDeLista({ sismo }) {
  const familia = useFamilia()
  const otros = (familia ?? []).filter((m) => !m.yo)
  if (!otros.length) return null
  const desde = sismo ? new Date(sismo.hora).getTime() : Date.now() - 3600e3
  const min = (t) => Math.max(1, Math.round((Date.now() - t) / 60000))
  return (
    <div className="mt-4 rounded-2xl bg-superficie-2 p-3">
      <p className="text-[15px] font-bold">¿Cómo está la familia?</p>
      <ul className="mt-2 space-y-2">
        {otros.map((m) => {
          const bien = m.estado?.v === 'bien' && m.estado.t >= desde
          const ayuda = m.estado?.v === 'ayuda' && m.estado.t >= desde
          const visto = m.t && Date.now() - m.t < 10 * 60e3
          const tel = m.tel ? m.tel.replace(/\D/g, '') : null
          return (
            <li key={m.id} className="flex items-center gap-2 text-[15px]">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: ayuda ? '#ff5a5f' : bien ? '#3ddc84' : visto ? '#ffd23f' : '#9b9ea6' }} />
              <span className="min-w-0 flex-1 truncate">
                <strong>{m.nombre}</strong>{' '}
                <span className="text-texto-2">
                  {ayuda ? `pidió ayuda hace ${min(m.estado.t)} min` : bien ? `dijo que está bien hace ${min(m.estado.t)} min` : visto ? 'con la app abierta, aún no responde' : 'sin noticias después del temblor'}
                </span>
              </span>
              {!bien && tel && (
                <a href={`https://wa.me/${tel}?text=${encodeURIComponent('¿Estás bien? Tembló recién. Avísame por ZUMI o acá.')}`} target="_blank" rel="noopener" className="shrink-0 rounded-full border border-borde px-3 py-1 text-[13px] font-bold">
                  Preguntar
                </a>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[12px] text-texto-2">Si alguien no contesta, llámalo; si las líneas están saturadas, el WhatsApp suele pasar igual.</p>
    </div>
  )
}

export const DESPUES_DEL_SISMO = [
  'Revisa si tú o alguien está herido.',
  'Ponte zapatos: puede haber vidrios rotos.',
  'Si huele a gas, no prendas nada, abre ventanas y sal.',
  'Si la casa tiene daños, sal con calma por la escalera.',
  'Usa el teléfono solo para lo urgente: deja las líneas libres.',
  'Si estás en la costa y no pudiste mantenerte en pie, evacúa a zona segura ahora.',
]

const cuando = (t) => {
  const min = Math.max(1, Math.round((Date.now() - new Date(t).getTime()) / 60000))
  return min < 60 ? `hace ${min} min` : `hace ${Math.round(min / 60)} h`
}

export default function TrasSismo({ sismo, onCerrar, onSOS, comuna = null }) {
  const conFamilia = Boolean(leerGrupo())
  useEffect(() => {
    hablar(
      [
        `¿Estás bien? ${conFamilia ? 'Avísale a tu familia con un toque.' : 'Si quieres, avísale a tu familia dónde estás.'}`,
      ],
      { prioridad: 'respuesta' },
    ).catch(() => {})
  }, [conFamilia])
  return (
    <Hoja titulo="¿Estás bien?" onCerrar={onCerrar}>
      <div className="px-4 pb-6">
        {sismo && (
          <p className="text-[16px] text-texto-2">
            Tembló{' '}
            <strong className="text-texto">{String(Math.round(sismo.magnitud * 10) / 10).replace('.', ',')}</strong>
            {sismo.lugar ? ` ${sismo.lugar}` : ''}, {cuando(sismo.hora)}.
          </p>
        )}
        <div className="mt-3">
          {conFamilia ? (
            <EstoyBien />
          ) : (
            <button type="button" onClick={onSOS} className="boton-primario min-h-13 w-full text-[16px]">
              Avisar a mi familia dónde estoy
            </button>
          )}
        </div>
        {conFamilia && <PaseDeLista sismo={sismo} />}
        {sismo && <LoSentiste sismo={sismo} comuna={comuna} compacto />}
        <h3 className="mt-5 text-[17px] font-bold">Apenas pare de temblar</h3>
        <ul className="mt-2 space-y-2 text-[16px] leading-snug">
          {DESPUES_DEL_SISMO.map((t) => (
            <li key={t} className="flex gap-2">
              <span aria-hidden="true">•</span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onSOS}
          className="mt-4 min-h-12 w-full rounded-full border border-peligro text-[16px] font-semibold text-peligro"
        >
          Abrir emergencia (llamar o alarma de auxilio)
        </button>
      </div>
    </Hoja>
  )
}
