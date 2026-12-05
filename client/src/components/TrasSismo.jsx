// Después de tocar el aviso de un sismo fuerte: «¿Estás bien?». Un toque avisa a la familia (cifrado),
// o abre el SOS para mandar la ubicación por SMS. Y lo que hay que hacer apenas para de temblar.
import { useEffect } from 'react'
import Hoja from './Hoja'
import EstoyBien from './EstoyBien'
import { hablar } from '../services/narrador'
import { leerGrupo } from '../services/familiaGPS'
import LoSentiste from './LoSentiste'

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
