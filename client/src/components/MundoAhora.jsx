// «Tu mundo ahora»: lo que más importa, en señales tocables bajo ZUMI.
//  1. Alertas oficiales en tu comuna  2. Temblores cerca  3. Lluvia en los próximos minutos  4. Tu familia
//  5. Emergencia: SOS y alarma de auxilio, a un toque
import { useEffect, useState } from 'react'
import { NIVELES, alertaPrincipal, nombreSimple } from '../services/alertas'
import { lluviaPronto } from '../services/inteligencia'
import { leerGrupo, ultimaFamilia } from '../services/familiaGPS'
import { lugarDe } from '../services/familiaVida'
import { abrirFuncion } from './Funciones'
import { MERCALLI, ROMANO, colorMagnitud, descripcionMagnitud, distanciaKm } from '../services/riesgos'
import { hace } from '../services/reportes'

export function useFamilia() {
  const [l, setL] = useState(ultimaFamilia)
  useEffect(() => {
    const f = (e) => setL(e.detail ?? ultimaFamilia())
    window.addEventListener('ac:familia-ubicaciones', f)
    const t = setInterval(() => setL(ultimaFamilia()), 60e3)
    return () => {
      window.removeEventListener('ac:familia-ubicaciones', f)
      clearInterval(t)
    }
  }, [])
  return l
}

// Íconos de línea, de un solo color (antes eran emojis de colores: se veía desordenado).
const ICONOS = {
  alertas: <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" />,
  temblores: <path d="M3 12h3l2-5 3 10 3-8 2 3h5" />,
  incendios: (
    <path d="M12 21c3.9 0 6-2.6 6-5.8 0-3.6-2.6-5.6-3.6-8.7-.3 1.9-1.2 3-2.4 3.6.2-2.9-1-5.4-3.4-7.1.2 3.2-1.4 5-2.8 6.6C4.6 11.2 6 21 12 21z" />
  ),
  lluvia: (
    <>
      <path d="M3 12a9 9 0 0118 0H3z" />
      <path d="M12 12v6a2 2 0 01-4 0" />
    </>
  ),
  familia: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.3" />
      <path d="M16 14.2c2.8.2 5 2.6 5 5.8" />
    </>
  ),
  sos: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6M12 16.5v.5" />
    </>
  ),
}
const Icono = ({ nombre }) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {ICONOS[nombre]}
  </svg>
)

// Tranquilo = gris/verde; algo que mirar = el color de la señal.
const CALMA = new Set(['#3ddc84', '#9b9ea6'])

/** Una fila del estado de tu comuna: ícono, qué es, cómo está. Si hay algo que mirar, se destaca y explica. */
function Fila({ tono, icono, rotulo, texto, sub, onClick, vivo = false }) {
  const calma = CALMA.has(tono)
  return (
    <button
      type="button"
      onClick={onClick}
      className="fila-estado flex w-full items-center gap-3.5 px-4 py-3 text-left"
      style={{ '--t': tono }}
      data-calma={calma || undefined}
    >
      <span className="fila-icono relative grid size-10 shrink-0 place-items-center rounded-[12px]">
        <Icono nombre={icono} />
        {vivo && <span className="punto-vivo absolute -top-0.5 -right-0.5" style={{ background: tono }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-tight text-texto-2">{rotulo}</span>
        <span className="block text-[16px] leading-snug font-semibold">{texto}</span>
        {!calma && sub && <span className="mt-0.5 block text-[14px] leading-snug text-texto-2">{sub}</span>}
      </span>
      <span className="size-2 shrink-0 rounded-full" style={{ background: tono }} aria-hidden="true" />
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0 opacity-40">
        <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  )
}

/** Las dos acciones: tu gente y la emergencia. */
function Accion({ icono, titulo, texto, onClick, peligro = false, vivo = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`accion-ahora flex min-h-[4.5rem] w-full items-center gap-3 rounded-[20px] px-4 py-3 text-left ${peligro ? 'accion-sos' : ''}`}
    >
      <span className="relative shrink-0">
        <Icono nombre={icono} />
        {vivo && <span className="punto-vivo absolute -top-1 -right-1" style={{ background: '#3ddc84' }} />}
      </span>
      <span className="min-w-0">
        <span className="block text-[15.5px] leading-tight font-semibold">{titulo}</span>
        <span className="block truncate text-[13px] leading-snug opacity-75">{texto}</span>
      </span>
    </button>
  )
}

export default function MundoAhora({
  alertas,
  punto,
  horas = null,
  sismos = null,
  focos = null,
  comuna = null,
  onIr = () => {},
}) {
  const [lluvia, setLluvia] = useState(null)
  const familia = useFamilia()
  const grupo = leerGrupo()

  useEffect(() => {
    if (!punto) return
    let vivo = true
    const leer = () =>
      lluviaPronto(punto)
        .then((r) => vivo && setLluvia(r ?? { estado: 'sin_datos' }))
        .catch(() => vivo && setLluvia({ estado: 'sin_datos' }))
    leer()
    const t = setInterval(leer, 5 * 60e3)
    return () => {
      vivo = false
      clearInterval(t)
    }
  }, [punto?.lat, punto?.lng]) // eslint-disable-line react-hooks/exhaustive-deps

  // 1. Alertas
  const a = alertas?.alertas ? alertaPrincipal(alertas.alertas) : null
  const nivel = a ? NIVELES[a.nivel] : null
  const alerta = !alertas
    ? { tono: '#9b9ea6', texto: 'Revisando…', sub: 'Pregunto al Gobierno (SENAPRED)' }
    : !a && alertas.tipo === 'sin_conexion'
      ? { tono: '#9b9ea6', texto: 'No pude revisar', sub: 'Sin conexión. Mira senapred.cl' }
      : !a && alertas.tipo === 'sin_servidor'
        ? { tono: '#9b9ea6', texto: 'No pude revisar', sub: 'Servicio caído. Mira senapred.cl' }
        : a
          ? {
              // un aviso preventivo no es «todo tranquilo»: va celeste y cuenta como algo que mirar
              tono: nivel.gravedad >= 3 ? '#ff5a5f' : nivel.gravedad === 2 ? '#ffd23f' : '#5ec8f2',
              texto: `${nombreSimple(a.nivel)} por ${a.amenaza.toLowerCase()}`,
              sub: 'Toca y te digo qué hacer',
            }
          : { tono: '#3ddc84', texto: 'No hay alertas', sub: 'Todo tranquilo en tu comuna' }

  // 2. Lluvia
  const ll =
    lluvia?.estado === 'empieza'
      ? {
          tono: '#7cc4ff',
          texto: `Empieza a llover en ${lluvia.minutos} minutos`,
          sub: `Lluvia ${lluvia.intensidad}: lleva paraguas`,
        }
      : lluvia?.estado === 'lloviendo'
        ? {
            tono: '#7cc4ff',
            texto: 'Está lloviendo',
            sub: lluvia.minutos ? `Para en unos ${lluvia.minutos} minutos` : `Lluvia ${lluvia.intensidad}`,
          }
        : lluvia?.estado === 'seco'
          ? { tono: '#9b9ea6', texto: 'No va a llover', sub: 'En las próximas 3 horas' }
          : lluvia?.estado === 'sin_datos' && horas?.length
            ? // sin el pronóstico de 15 minutos, uso el de cada hora (ya cargado con el clima)
              horas.slice(0, 3).some((h) => (h.lluvia ?? 0) >= 0.1 || (h.probabilidad ?? 0) >= 50)
              ? { tono: '#7cc4ff', texto: 'Puede llover', sub: 'En las próximas 3 horas: lleva paraguas' }
              : { tono: '#9b9ea6', texto: 'No va a llover', sub: 'En las próximas 3 horas' }
            : lluvia?.estado === 'sin_datos'
              ? { tono: '#9b9ea6', texto: 'No pude revisar la lluvia', sub: 'Mira el pronóstico más abajo' }
              : { tono: '#9b9ea6', texto: 'Revisando la lluvia…', sub: null }

  // 3. Familia
  const otros = familia.filter((m) => !m.yo)
  const enVivo = otros.filter((m) => Date.now() - m.t < 5 * 60e3).length
  const sos = otros.find((m) => m.estado?.v === 'ayuda' && Date.now() - m.estado.t < 24 * 3600e3)
  const viajando = otros.find((m) => m.viaje?.d && !m.viaje.llego && Date.now() - m.viaje.t < 12 * 3600e3)
  const lugares = grupo?.lugares?.l ?? []
  const enLugar = otros.map((m) => ({ m, l: lugarDe(m, lugares) })).find((x) => x.l)
  const fam = !grupo
    ? { tono: '#ff6fb1', texto: 'Invítalos gratis', sub: 'Gratis. Verán dónde está cada uno' }
    : sos
      ? { tono: '#ff5a5f', texto: `${sos.nombre} pidió ayuda`, sub: 'Toca para ver dónde está' }
      : viajando
        ? { tono: '#ff6fb1', texto: `${viajando.nombre} viajando`, sub: `a ${viajando.viaje.d}` }
        : enLugar
          ? { tono: '#ff6fb1', texto: `${enLugar.m.nombre} está en ${enLugar.l.n}`, sub: 'Toca para ver el mapa' }
          : {
              tono: '#ff6fb1',
              texto: otros.length ? `Ves a ${enVivo} de ${otros.length}` : 'Invítalos gratis',
              sub: otros.length ? 'Toca para ver dónde están' : 'Solo tu familia ve dónde estás',
            }

  // 2. Temblores: el más fuerte de las últimas 24 h a menos de 300 km; si no hay, que se sepa que ZUMI vigila
  const num = (m) => Number(m).toFixed(1).replace('.', ',')
  const cercanos =
    punto && sismos
      ? sismos.filter((x) => distanciaKm(punto, x) <= 300 && Date.now() - new Date(x.hora).getTime() < 24 * 3600e3)
      : []
  const fuerte = cercanos.reduce((a, b) => (b.magnitud > (a?.magnitud ?? 0) ? b : a), null)
  // si SENAPRED publicó cuánto se sintió en TU comuna (Mercalli), eso manda: es lo que la gente busca
  const reportado =
    comuna?.cut && sismos
      ? sismos.find(
          (x) => x.intensidades?.comunas?.[comuna.cut] && Date.now() - new Date(x.hora).getTime() < 24 * 3600e3,
        )
      : null
  const grado = reportado?.intensidades.comunas[comuna.cut].mercalli
  const sis = !sismos
    ? { tono: '#9b9ea6', texto: 'Revisando los temblores…', sub: 'CSN y USGS' }
    : reportado
      ? {
          tono: colorMagnitud(reportado.magnitud),
          texto: `Tembló ${num(reportado.magnitud)} ${hace(new Date(reportado.hora))}`,
          sub: `En ${comuna.nombre} se sintió ${ROMANO[grado]} (${MERCALLI[grado].nombre.toLowerCase()}), según SENAPRED`,
        }
      : fuerte && fuerte.magnitud >= 3
        ? {
            tono: colorMagnitud(fuerte.magnitud),
            texto: `Tembló ${num(fuerte.magnitud)} ${hace(new Date(fuerte.hora))}`,
            sub: `${descripcionMagnitud(fuerte.magnitud).texto}, a ${Math.round(distanciaKm(punto, fuerte))} km de ti`,
          }
        : { tono: '#3ddc84', texto: 'Sin temblores fuertes', sub: 'Vigilo los sismos de Chile las 24 horas' }
  // 3. Incendios: el foco de calor más cercano visto por satélite en las últimas 24 h (a menos de 30 km)
  let fuego = null
  if (punto && focos) {
    for (const f of focos) {
      const km = distanciaKm(punto, f)
      if (km <= 30 && (!fuego || km < fuego.km)) fuego = { ...f, km }
    }
  }
  const inc = !focos
    ? null
    : fuego
      ? {
          tono: '#ff4d2e',
          texto: `Foco de calor a ${Math.max(1, Math.round(fuego.km))} km`,
          sub: `Visto por satélite ${fuego.hora ? hace(new Date(fuego.hora)) : 'hoy'}${fuego.comuna ? ` en ${fuego.comuna}` : ''} · toca para verlo`,
        }
      : { tono: '#3ddc84', texto: 'Sin focos de calor cerca', sub: 'Vigilo los incendios con satélites de la NASA' }
  const filas = [
    {
      ...alerta,
      icono: 'alertas',
      rotulo: 'Alertas oficiales',
      onClick: () => onIr('riesgos'),
      vivo: alertas?.tipo === 'ok' && !CALMA.has(alerta.tono),
    },
    {
      ...sis,
      icono: 'temblores',
      rotulo: 'Temblores',
      onClick: () => onIr('riesgos'),
      vivo: Boolean(fuerte) && !CALMA.has(sis.tono),
    },
    inc && {
      ...inc,
      icono: 'incendios',
      rotulo: 'Incendios',
      onClick: () => window.dispatchEvent(new CustomEvent('ac:ver-focos', { detail: fuego })),
      vivo: Boolean(fuego),
    },
    {
      ...ll,
      icono: 'lluvia',
      rotulo: 'Lluvia',
      onClick: () => onIr('radar'),
      vivo: lluvia?.estado === 'empieza' || lluvia?.estado === 'lloviendo',
    },
  ].filter(Boolean)
  // lo que necesita tu atención va primero
  const atencion = filas.filter((f) => !CALMA.has(f.tono))
  const orden = [...atencion, ...filas.filter((f) => CALMA.has(f.tono))]
  return (
    <section aria-label="Tu comuna ahora">
      <div className="estado-ahora overflow-hidden rounded-[22px]">
        <div className="flex items-center justify-between px-4 pt-3.5 pb-1.5">
          <h2 className="text-[15px] font-semibold">Tu comuna ahora</h2>
          <span className="flex items-center gap-1.5 text-[13px] text-texto-2">
            <span
              className="size-1.5 rounded-full"
              style={{ background: atencion.length ? atencion[0].tono : '#3ddc84' }}
              aria-hidden="true"
            />
            {atencion.length
              ? atencion.length === 1
                ? '1 cosa que mirar'
                : `${atencion.length} cosas que mirar`
              : 'Todo tranquilo'}
          </span>
        </div>
        <div className="divide-y divide-linea">
          {orden.map((f) => (
            <Fila key={f.rotulo} {...f} />
          ))}
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5">
        <Accion
          icono="familia"
          titulo="Mi familia"
          texto={fam.texto}
          onClick={() => abrirFuncion('familia')}
          vivo={enVivo > 0 || Boolean(sos)}
        />
        <Accion
          icono="sos"
          titulo="Emergencia"
          texto="SOS y auxilio"
          onClick={() => window.dispatchEvent(new CustomEvent('ac:sos'))}
          peligro
        />
      </div>
    </section>
  )
}
