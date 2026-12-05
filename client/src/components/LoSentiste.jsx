// «¿Lo sentiste?»: el ritual chileno después de un temblor, dentro de ZUMI. Un toque (no, suave, fuerte)
// y ves cuántas personas lo sintieron en Chile y en tu comuna. Anónimo, sin cuenta.
import { useEffect, useState } from 'react'
import { API_URL } from '../services/reportes'
import { idInstalacion } from '../services/metricas'
import { rastro } from '../services/rastro'

const OPCIONES = [
  ['no', 'No'],
  ['suave', 'Suave'],
  ['fuerte', 'Fuerte'],
]
const n = (x) => (x ?? 0).toLocaleString('es-CL')

export default function LoSentiste({ sismo, comuna, compacto = false }) {
  const [r, setR] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const cab = () => ({ 'content-type': 'application/json', 'x-zumi-instalacion': idInstalacion() })
  useEffect(() => {
    if (!sismo?.id || !API_URL) return
    let vivo = true
    fetch(`${API_URL}/api/sismos/${encodeURIComponent(sismo.id)}/sentido${comuna?.cut ? `?comuna=${comuna.cut}` : ''}`, { headers: cab() })
      .then((x) => (x.ok ? x.json() : null))
      .then((j) => vivo && j && setR(j))
      .catch(() => {})
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sismo?.id, comuna?.cut])
  if (!sismo?.id || !API_URL) return null
  const votar = async (intensidad) => {
    setEnviando(true)
    try {
      const x = await fetch(`${API_URL}/api/sismos/${encodeURIComponent(sismo.id)}/sentido`, { method: 'POST', headers: cab(), body: JSON.stringify({ intensidad, comuna: comuna?.cut }) })
      if (x.ok) setR(await x.json())
      rastro('zumi', `sentiste:${intensidad}`)
    } finally {
      setEnviando(false)
    }
  }
  const total = r?.sintieron ?? 0
  return (
    <div className={`${compacto ? 'mt-3' : 'mt-4'} rounded-2xl bg-superficie-2 px-3.5 py-3`}>
      <p className="text-[16px] font-bold">{r?.mio ? (r.mio === 'no' ? 'No lo sentiste' : `Lo sentiste ${r.mio}`) : '¿Lo sentiste?'}</p>
      <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-label="¿Lo sentiste?">
        {OPCIONES.map(([v, t]) => (
          <button key={v} type="button" role="radio" aria-checked={r?.mio === v} disabled={enviando} onClick={() => votar(v)} className={`min-h-11 rounded-xl border-2 text-[15px] font-semibold disabled:opacity-60 ${r?.mio === v ? 'border-white bg-white text-black' : 'border-linea'}`}>
            {t}
          </button>
        ))}
      </div>
      {r && (total > 0 || r.total > 0) && (
        <p className="mt-2 text-[14px] text-texto-2">
          {total === 0 ? 'Nadie lo ha sentido todavía en ZUMI.' : `Lo ${total === 1 ? 'sintió' : 'sintieron'} ${n(total)} ${total === 1 ? 'persona' : 'personas'} en ZUMI${r.fuerte ? ` (${n(r.fuerte)} fuerte)` : ''}${r.comuna?.sintieron ? ` · ${n(r.comuna.sintieron)} en ${comuna?.nombre ?? 'tu comuna'}` : ''}.`}
        </p>
      )}
    </div>
  )
}
