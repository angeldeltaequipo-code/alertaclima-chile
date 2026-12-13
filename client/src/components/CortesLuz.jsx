// ¿Hay corte de luz en mi comuna? Datos de la SEC, hora a hora: tu comuna, tu región, el país y las
// comunas más afectadas. Se actualiza cada 10 minutos mientras la pestaña está a la vista.
import { useEffect, useState } from 'react'
import { URL_SEC, cortesDeComuna, formatoClientes, rumbo } from '../services/luz'

const miles = (n) => Number(n || 0).toLocaleString('es-CL')
const RUMBO = { subiendo: 'y van en aumento', bajando: 'y van bajando', estable: '' }

export default function CortesLuz({ comuna }) {
  const cut = comuna?.cut ?? ''
  const [estado, setEstado] = useState({ cargando: true })

  useEffect(() => {
    let vivo = true
    const ctl = new AbortController()
    const cargar = () =>
      cortesDeComuna(cut, { signal: ctl.signal })
        .then((d) => vivo && setEstado({ datos: d }))
        .catch((e) => vivo && e.name !== 'AbortError' && setEstado((s) => (s.datos ? s : { error: e.message })))
    cargar()
    const t = setInterval(() => !document.hidden && cargar(), 10 * 60e3)
    return () => {
      vivo = false
      ctl.abort()
      clearInterval(t)
    }
  }, [cut])

  const d = estado.datos
  const hora = d?.hora ? new Date(d.hora).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false }) : null
  const nombre = comuna?.nombre ?? 'tu comuna'
  const r = d ? rumbo(d.tendencia) : null
  const otras = d ? d.top.filter((c) => c.cut !== cut).slice(0, 3) : []
  // Si la SEC no responde, la tarjeta no aparece (mejor nada que un aviso de error)
  if (estado.error && !d) return null

  return (
    <section aria-labelledby="t-luz" className="tarjeta">
      <h2 id="t-luz" className="titulo-tarjeta">
        Cortes de luz en {nombre}
      </h2>
      {estado.cargando && <p className="text-[16px] text-texto-2">Revisando la SEC…</p>}
      {estado.error && (
        <p className="text-[16px]">
          No pude revisar la SEC ahora. Mira el reporte en{' '}
          <a href={URL_SEC} target="_blank" rel="noopener" className="underline">
            sec.cl
          </a>
          .
        </p>
      )}
      {d && (
        <>
          {d.comuna ? (
            <p className="text-[17px] leading-snug">
              <strong className="block text-[28px] leading-tight tabular-nums">
                {formatoClientes(d.comuna.clientes)}
              </strong>
              sin luz en {d.comuna.nombre}
              {d.region && d.region.clientes > d.comuna.clientes ? ` · ${miles(d.region.clientes)} en la región` : ''}.
            </p>
          ) : (
            <p className="text-[17px] font-bold">Sin cortes reportados en {nombre}.</p>
          )}
          <p className="mt-1 text-[15px] text-texto-2">
            {[
              `En todo Chile: ${formatoClientes(d.total)} sin luz${RUMBO[r] ? ` ${RUMBO[r]}` : ''}`,
              otras.length
                ? `más afectadas: ${otras.map((c) => `${c.nombre} (${miles(c.clientes)})`).join(', ')}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            .
          </p>
          <p className="mt-2 text-[12px] text-texto-2">
            Fuente:{' '}
            <a href={d.url ?? URL_SEC} target="_blank" rel="noopener" className="underline">
              SEC, Interrupciones en línea
            </a>
            {hora ? `, ${hora}` : ''}
            {d.viejo ? ' (último dato disponible)' : ''}. Cada «cliente» es un medidor: una casa o un local. Si se te
            cortó, avisa a tu compañía eléctrica.
          </p>
        </>
      )}
    </section>
  )
}
