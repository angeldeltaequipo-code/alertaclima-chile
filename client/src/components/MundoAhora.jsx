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

// Una fila por señal, a todo el ancho: el texto se lee entero (antes, en tres cajitas, se cortaba:
// «Tempra…»). Un círculo de color dice de un vistazo si está todo bien.
const CALMA = new Set(['#3ddc84', '#9b9ea6'])

/**
 * Una señal de «tu comuna ahora». Cuando todo está tranquilo es una baldosa compacta (dos por fila);
 * cuando hay algo que mirar (alerta, temblor, lluvia, foco de calor) ocupa la fila entera y explica.
 */
function Senal({ tono, icono, rotulo, texto, sub, onClick, vivo = false, compacta = false }) {
  if (compacta)
    return (
      <button type="button" onClick={onClick} className="senal-ahora senal-compacta flex min-h-[5.6rem] w-full flex-col justify-between rounded-[18px] border px-3 py-2.5 text-left" style={{ '--t': tono }}>
        <span className="flex w-full items-center justify-between">
          <span className="relative grid size-9 place-items-center rounded-full text-[18px]" style={{ background: `color-mix(in srgb, ${tono} 22%, transparent)` }} aria-hidden="true">
            {icono}
            {vivo && <span className="punto-vivo absolute -top-0.5 -right-0.5" style={{ background: tono }} />}
          </span>
          <span className="size-2 rounded-full" style={{ background: tono }} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-[12.5px] font-semibold" style={{ color: tono }}>
            {rotulo}
          </span>
          <span className="line-clamp-2 block text-[15px] leading-snug font-semibold">{texto}</span>
        </span>
      </button>
    )
  return (
    <button type="button" onClick={onClick} className="senal-ahora col-span-2 flex min-h-[4.25rem] w-full items-center gap-3 rounded-[18px] border px-3.5 py-2.5 text-left" style={{ '--t': tono }}>
      <span className="relative grid size-11 shrink-0 place-items-center rounded-full text-[21px]" style={{ background: `color-mix(in srgb, ${tono} 22%, transparent)` }} aria-hidden="true">
        {icono}
        {vivo && <span className="punto-vivo absolute -top-0.5 -right-0.5" style={{ background: tono }} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold" style={{ color: tono }}>
          {rotulo}
        </span>
        <span className="block text-[17px] leading-snug font-semibold">{texto}</span>
        {sub && <span className="block text-[14px] leading-snug text-texto-2">{sub}</span>}
      </span>
      <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" className="shrink-0 opacity-60">
        <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  )
}

export default function MundoAhora({ alertas, punto, horas = null, sismos = null, focos = null, comuna = null, onIr = () => {} }) {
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
      ? { tono: nivel.gravedad >= 3 ? '#ff5a5f' : nivel.gravedad === 2 ? '#ffd23f' : '#3ddc84', texto: `${nombreSimple(a.nivel)} por ${a.amenaza.toLowerCase()}`, sub: 'Toca y te digo qué hacer' }
      : { tono: '#3ddc84', texto: 'No hay alertas', sub: 'Todo tranquilo en tu comuna' }

  // 2. Lluvia
  const ll =
    lluvia?.estado === 'empieza'
      ? { tono: '#7cc4ff', texto: `Empieza a llover en ${lluvia.minutos} minutos`, sub: `Lluvia ${lluvia.intensidad}: lleva paraguas` }
      : lluvia?.estado === 'lloviendo'
        ? { tono: '#7cc4ff', texto: 'Está lloviendo', sub: lluvia.minutos ? `Para en unos ${lluvia.minutos} minutos` : `Lluvia ${lluvia.intensidad}` }
        : lluvia?.estado === 'seco'
          ? { tono: '#9b9ea6', texto: 'No va a llover', sub: 'En las próximas 3 horas' }
          : lluvia?.estado === 'sin_datos' && horas?.length
            // sin el pronóstico de 15 minutos, uso el de cada hora (ya cargado con el clima)
            ? horas.slice(0, 3).some((h) => (h.lluvia ?? 0) >= 0.1 || (h.probabilidad ?? 0) >= 50)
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
    ? { tono: '#ff6fb1', texto: 'Invita a tu familia', sub: 'Gratis. Verán dónde está cada uno' }
    : sos
      ? { tono: '#ff5a5f', texto: `${sos.nombre} pidió ayuda`, sub: 'Toca para ver dónde está' }
      : viajando
        ? { tono: '#ff6fb1', texto: `${viajando.nombre} viajando`, sub: `a ${viajando.viaje.d}` }
        : enLugar
          ? { tono: '#ff6fb1', texto: `${enLugar.m.nombre} está en ${enLugar.l.n}`, sub: 'Toca para ver el mapa' }
          : { tono: '#ff6fb1', texto: otros.length ? `Ves a ${enVivo} de ${otros.length} familiares` : 'Invita a los tuyos', sub: otros.length ? 'Toca para ver dónde están' : 'Solo tu familia ve dónde estás' }

  // 2. Temblores: el más fuerte de las últimas 24 h a menos de 300 km; si no hay, que se sepa que ZUMI vigila
  const num = (m) => Number(m).toFixed(1).replace('.', ',')
  const cercanos = punto && sismos ? sismos.filter((x) => distanciaKm(punto, x) <= 300 && Date.now() - new Date(x.hora).getTime() < 24 * 3600e3) : []
  const fuerte = cercanos.reduce((a, b) => (b.magnitud > (a?.magnitud ?? 0) ? b : a), null)
  // si SENAPRED publicó cuánto se sintió en TU comuna (Mercalli), eso manda: es lo que la gente busca
  const reportado = comuna?.cut && sismos ? sismos.find((x) => x.intensidades?.comunas?.[comuna.cut] && Date.now() - new Date(x.hora).getTime() < 24 * 3600e3) : null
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
      : { tono: '#3ddc84', texto: 'Sin temblores fuertes cerca', sub: 'Vigilo los sismos de Chile las 24 horas' }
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
      ? { tono: '#ff4d2e', texto: `Foco de calor a ${Math.max(1, Math.round(fuego.km))} km`, sub: `Visto por satélite ${fuego.hora ? hace(new Date(fuego.hora)) : 'hoy'}${fuego.comuna ? ` en ${fuego.comuna}` : ''} · toca para verlo` }
      : { tono: '#3ddc84', texto: 'Sin focos de calor cerca', sub: 'Vigilo los incendios con satélites de la NASA' }
  return (
    <section aria-label="Tu mundo ahora">
      {/* Vigilancia: compacta cuando está tranquilo, a lo ancho cuando hay algo que mirar */}
      <div className="vigilancia grid grid-cols-2 gap-2">
        <Senal tono={alerta.tono} icono="🛡️" rotulo="Alertas" texto={alerta.texto} sub={alerta.sub} onClick={() => onIr('riesgos')} vivo={alertas?.tipo === 'ok'} compacta={CALMA.has(alerta.tono)} />
        <Senal tono={sis.tono} icono="〰️" rotulo="Temblores" texto={sis.texto} sub={sis.sub} onClick={() => onIr('riesgos')} vivo={Boolean(fuerte)} compacta={CALMA.has(sis.tono)} />
        {inc && <Senal tono={inc.tono} icono="🔥" rotulo="Incendios" texto={inc.texto} sub={inc.sub} onClick={() => window.dispatchEvent(new CustomEvent('ac:ver-focos', { detail: fuego }))} vivo={Boolean(fuego)} compacta={CALMA.has(inc.tono)} />}
        <Senal tono={ll.tono} icono="☔" rotulo="Lluvia" texto={ll.texto} sub={ll.sub} onClick={() => onIr('radar')} vivo={lluvia?.estado === 'empieza' || lluvia?.estado === 'lloviendo'} compacta={CALMA.has(ll.tono)} />
      </div>
      {/* Las dos acciones que importan: tu gente y la emergencia */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Senal tono={fam.tono} icono="👨‍👩‍👧" rotulo="Mi familia" texto={fam.texto} onClick={() => abrirFuncion('familia')} vivo={enVivo > 0 || Boolean(sos)} compacta />
        <Senal tono="#ff5a5f" icono="🆘" rotulo="Emergencia" texto="SOS y auxilio" onClick={() => window.dispatchEvent(new CustomEvent('ac:sos'))} compacta />
      </div>
    </section>
  )
}
