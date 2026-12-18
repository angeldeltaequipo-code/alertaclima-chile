// Mi familia: el GPS familiar de ZUMI, cifrado de punta a punta (ni ZUMI puede ver nada).
//
// Diseñado como el panel de un auto eléctrico: el mapa vivo es el protagonista, cada integrante tiene
// su tarjeta con lo esencial (dónde está, desde cuándo, batería, velocidad, clima y alertas), y lo demás
// aparece al tocar. Los lugares seguros (Casa, Colegio, Trabajo) avisan llegadas y salidas, el teléfono
// guarda el recorrido del día y la familia puede avisar «Estoy bien» o pedir ayuda con un toque.
import { Suspense, useEffect, useMemo, useState } from 'react'
import { lazySeguro } from '../services/cargaSegura'
import { rastro } from '../services/rastro'
import { activarSegundoPlano, desactivarSegundoPlano, segundoPlanoActivo, segundoPlanoDisponible } from '../services/segundoPlano'
import {
  cambiarCompartir,
  cambiarTelefono,
  crearFamilia,
  distanciaKm,
  enlaceInvitacion,
  cuidadoDe,
  activarCuidado,
  desactivarCuidado,
  avisarAmaneci,
  tocaPreguntarAmanecer,
  guardarLugares,
  haceCuanto,
  leerFamilia,
  leerGrupo,
  lugaresFamilia,
  salirDeFamilia,
  unirseAFamilia,
  vigilarUbicacion,
} from '../services/familiaGPS'
import { ICONOS_LUGAR, aLugar, anotarRastro, desdeCuando, detectarEventos, eventosDeHoy, kmHoy, lugarDe } from '../services/familiaVida'
import { comunaEnPunto } from '../services/comunas'
import { NIVELES, alertaPrincipal, estadoComuna } from '../services/alertas'
import { describir } from '../services/clima'
import IconoClima from './IconoClima'
import { colorDe } from './colorFamilia'
import EstoyBien from './EstoyBien'
import { avisarEventos } from '../services/familiaAlertas'
import { mensajeAmable } from '../services/errores'

const MapaFamilia = lazySeguro(() => import('./MapaFamilia'))
const ROLES = ['Mamá', 'Papá', 'Hijo', 'Hija', 'Abuela', 'Abuelo', 'Pareja', 'Hermano', 'Hermana']
const hora = (t) => new Date(t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const EN_VIVO_MS = 5 * 60e3

function useGrupo() {
  const [g, setG] = useState(leerGrupo)
  useEffect(() => {
    const f = () => setG(leerGrupo())
    window.addEventListener('ac:familia-gps', f)
    return () => window.removeEventListener('ac:familia-gps', f)
  }, [])
  return g
}
function useAhora(ms = 15e3) {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), ms)
    return () => clearInterval(i)
  }, [ms])
  return t
}

function Formulario({ titulo, boton, onListo, invitacion }) {
  const [nombre, setNombre] = useState('')
  const [rol, setRol] = useState('')
  const listo = nombre.trim().length >= 2 && rol
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (listo) onListo({ nombre, rol })
      }}
      className="space-y-3"
    >
      <p className="text-[17px] font-bold">{titulo}</p>
      <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" aria-label="Tu nombre" maxLength={30} className="min-h-13 w-full rounded-2xl border-2 border-linea bg-superficie px-4 text-[17px]" />
      <div className="flex flex-wrap gap-2" role="group" aria-label="¿Quién eres en la familia?">
        {ROLES.map((r) => (
          <button key={r} type="button" onClick={() => setRol(r)} aria-pressed={rol === r} className={`min-h-11 rounded-full px-4 text-[15px] font-bold ${rol === r ? 'bg-senal text-sobre-senal' : 'bg-superficie-2'}`}>
            {r}
          </button>
        ))}
      </div>
      <p className="text-[13px] text-texto-2">
        {invitacion ? 'Al unirte, tu familia podrá ver tu ubicación mientras uses la app. ' : ''}Tu ubicación viaja cifrada: solo tu familia puede verla. Puedes dejar de compartir o salir cuando quieras.
      </p>
      <button type="submit" disabled={!listo} className="boton-primario w-full text-[17px] disabled:opacity-40">
        {boton}
      </button>
    </form>
  )
}

function Bienvenida({ onCrear }) {
  return (
    <div className="space-y-4">
      <div className="gps-hero relative overflow-hidden rounded-[26px] p-5 text-white">
        <img src={`${import.meta.env.BASE_URL}zumi/poses/corazon.webp`} alt="" width="84" height="110" className="pointer-events-none absolute top-2 right-2 h-[110px] w-auto drop-shadow-[0_8px_16px_rgba(0,0,0,.45)]" />
        <p className="rotulo !text-[#ff6fb1]">GPS familiar · cifrado E2E</p>
        <h3 className="titulo-x mt-2 pr-20 text-[28px]">¿Dónde está mi hijo?</h3>
        <p className="mt-2 text-[16px] text-white/70">Tu familia en un mapa vivo. Te avisa cuando llegan al colegio o a la casa, si se les acaba la batería o si hay una emergencia donde están.</p>
        <ul className="mt-4 divide-y divide-white/10 border-y border-white/10 text-[15px]">
          {[
            ['VIVO', 'Mapa en vivo de toda la familia'],
            ['LUGAR', 'Avisos al llegar y salir de Casa, Colegio o Trabajo'],
            ['SOS', '«Estoy bien» o «Necesito ayuda» con un toque'],
            ['ALERTA', 'Clima y alertas oficiales donde está cada uno'],
            ['E2E', 'Cifrado AES-256: ni nosotros podemos verla'],
          ].map(([k, t]) => (
            <li key={k} className="flex items-baseline gap-3 py-2">
              <span className="mono w-14 shrink-0 text-[10.5px] tracking-[0.1em] text-white/65">{k}</span>
              <span className="text-white/90">{t}</span>
            </li>
          ))}
        </ul>
      </div>
      <Formulario titulo="Crea tu familia (toma 10 segundos)" boton="Crear mi familia" onListo={onCrear} />
    </div>
  )
}

/** Lo que la familia ve de alguien, en una línea: dónde está y desde cuándo. */
function dondeEsta(m, lugares, comuna) {
  const v = m.viaje
  if (v?.d && !v.llego && Date.now() - v.t < 12 * 3600e3) return `🚗 Camino a ${v.d}${v.eta ? ` · llega ${hora(v.eta)}` : ''}${m.vel >= 8 ? ` · ${m.vel} km/h` : ''}`
  if (v?.llego && Date.now() - v.llego < 3 * 3600e3) return `🏁 Llegó a ${v.d} a las ${hora(v.llego)}`
  const l = lugarDe(m, lugares)
  if (l) {
    const d = desdeCuando(m.id)
    return `${l.e} ${aLugar(l.n).replace(/^a la /, 'En la ').replace(/^al /, 'En el ').replace(/^a /, 'En ').replace(/^donde/, 'Donde')}${d ? ` desde las ${hora(d)}` : ''}`
  }
  if (m.vel >= 8) return `En movimiento · ${m.vel} km/h${comuna ? ` · ${comuna}` : ''}`
  return comuna ? `En ${comuna}` : 'Ubicando…'
}

function Integrante({ m, yo, lugares, abierto, onAbrir, onVerMapa, ahora }) {
  const [lugar, setLugar] = useState(null)
  const [clima, setClima] = useState(null)
  const [alerta, setAlerta] = useState(undefined)
  useEffect(() => {
    let vivo = true
    comunaEnPunto(m.lat, m.lng)
      .then((c) => {
        if (!vivo) return
        setLugar(c)
        if (c) estadoComuna(c.cut).then((e) => vivo && setAlerta(e.tipo === 'ok' ? alertaPrincipal(e.alertas) : null)).catch(() => {})
      })
      .catch(() => {})
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${m.lat.toFixed(2)}&longitude=${m.lng.toFixed(2)}&current=temperature_2m,weather_code,is_day&timezone=auto`)
      .then((r) => r.json())
      .then((j) => vivo && setClima({ temp: j.current.temperature_2m, codigo: j.current.weather_code, dia: j.current.is_day === 1 }))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [m.lat.toFixed(2), m.lng.toFixed(2)]) // eslint-disable-line react-hooks/exhaustive-deps
  const dist = yo && !m.yo ? distanciaKm(yo, m) : null
  const desc = clima ? describir(clima.codigo) : null
  const enVivo = ahora - m.t < EN_VIVO_MS
  const viejo = ahora - m.t > 60 * 60e3
  const sos = m.estado?.v === 'ayuda' && ahora - m.estado.t < 24 * 3600e3
  const ok = m.estado?.v === 'bien' && ahora - m.estado.t < 24 * 3600e3
  const grave = alerta && NIVELES[alerta.nivel].gravedad >= 2
  const km = abierto ? kmHoy(m.id) : 0
  const nombre = m.yo ? 'Tú' : m.nombre
  const cuidado = cuidadoDe(m, new Date(ahora))
  const sinAviso = cuidado?.estado === 'sin-aviso' && !m.yo
  return (
    <li className={`integrante overflow-hidden rounded-[22px] border ${sos ? 'border-peligro bg-peligro/10' : grave || sinAviso ? 'border-peligro/60' : abierto ? 'border-white/25' : 'border-linea'} bg-superficie`}>
      {cuidado && (
        <p className={`flex items-center gap-2 px-3.5 pt-3 text-[13.5px] font-semibold ${cuidado.estado === 'aviso' ? 'text-[#3ddc84]' : sinAviso ? 'text-peligro' : 'text-texto-2'}`}>
          {cuidado.estado === 'aviso'
            ? `☀️ Amaneció bien · ${new Date(cuidado.t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
            : sinAviso
              ? `⚠ No ha avisado cómo amaneció (hora: ${cuidado.hasta})`
              : `Cuidado diario: avisa antes de las ${cuidado.hasta}`}
          {sinAviso && m.tel && (
            <a href={`tel:${m.tel.replace(/[^\d+]/g, '')}`} className="ml-auto rounded-full bg-peligro px-3 py-1 text-[13px] text-white">
              Llamar
            </a>
          )}
        </p>
      )}
      <button type="button" onClick={onAbrir} aria-expanded={abierto} className="flex w-full items-center gap-3 p-3.5 text-left">
        <span className={`avatar-fam ${enVivo ? 'vivo' : ''}`} style={{ '--c': colorDe(m.id) }} aria-hidden="true">
          {nombre.slice(0, m.yo ? 2 : 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span className="titulo-x truncate text-[18px]">{nombre}</span>
            <span className="truncate text-[13px] text-texto-2">{m.rol}</span>
          </span>
          <span className="block truncate text-[14.5px]">{dondeEsta(m, lugares, lugar?.nombre)}</span>
          <span className={`mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] ${viejo ? 'text-amber-300' : 'text-texto-2'}`}>
            {enVivo ? (
              <span className="flex items-center gap-1 text-[#3ddc84]">
                <span className="punto-vivo" aria-hidden="true" /> Ahora
              </span>
            ) : (
              <span>Visto {haceCuanto(m.t, ahora)}</span>
            )}
            {m.bateria != null && (
              <span className={m.bateria <= 15 && !m.cargando ? 'text-peligro' : ''}>
                · batería {m.bateria} %{m.cargando ? ' (cargando)' : ''}
              </span>
            )}
            {dist != null && <span>· a {dist < 1 ? `${Math.round(dist * 1000)} m` : `${dist.toFixed(1).replace('.', ',')} km`} de ti</span>}
          </span>
        </span>
        {clima && (
          <span className="flex shrink-0 flex-col items-center" aria-label={`${Math.round(clima.temp)} grados, ${desc.texto}`}>
            <IconoClima icono={desc.icono} esDeDia={clima.dia} size={26} />
            <span className="mono text-[14px]">{Math.round(clima.temp)}°</span>
          </span>
        )}
      </button>
      {(sos || ok) && (
        <p className={`mx-3.5 mb-3 flex items-center gap-2 rounded-xl px-3 py-1.5 text-[14px] font-semibold ${sos ? 'bg-peligro text-white' : 'bg-[#3ddc84]/15 text-[#3ddc84]'}`}>
          <span aria-hidden="true">{sos ? '🆘' : '✅'}</span>
          {sos ? `${m.yo ? 'Pediste' : 'Pidió'} ayuda ${haceCuanto(m.estado.t, ahora)}` : `${m.yo ? 'Avisaste que estás' : 'Está'} bien · ${haceCuanto(m.estado.t, ahora)}`}
        </p>
      )}
      {alerta && (
        <p className={`mx-3.5 mb-3 rounded-xl px-3 py-1.5 text-[14px] font-semibold ${grave ? 'bg-peligro text-white' : 'bg-amber-300/15 text-amber-200'}`}>
          {grave ? '⚠ ' : 'ⓘ '}
          {grave ? `${NIVELES[alerta.nivel].etiqueta} donde ${m.yo ? 'estás' : 'está'}: ${alerta.amenaza}` : `Aviso preventivo donde ${m.yo ? 'estás' : 'está'}: ${alerta.amenaza.toLowerCase()}`}
        </p>
      )}
      {abierto && (
        <div className="border-t border-linea px-3.5 pt-3 pb-3.5">
          <p className="text-[14px] text-texto-2">
            {km >= 0.1 ? `Hoy ${m.yo ? 'recorriste' : 'recorrió'} ${km.toFixed(1).replace('.', ',')} km · ` : ''}Ubicación de las {hora(m.t)}
            {m.precision > 50 ? ` (aproximada, ±${m.precision} m)` : ''}
          </p>
          {!m.yo && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              <AccionRedonda etiqueta="Mapa" onClick={() => onVerMapa(m)} icono={<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />} />
              <AccionRedonda
                etiqueta="Ir donde está"
                onClick={() => window.dispatchEvent(new CustomEvent('ac:ruta', { detail: { id: `fam-${m.id}`, tipo: 'punto', nombre: m.nombre, sub: 'Donde está ahora', lat: m.lat, lng: m.lng } }))}
                icono={<path d="M3 11l18-8-8 18-2-8-8-2z" />}
              />
              <AccionRedonda etiqueta="Llamar" href={m.tel ? `tel:${m.tel}` : null} icono={<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />} />
              <AccionRedonda etiqueta="WhatsApp" href={m.tel ? `https://wa.me/${m.tel.replace(/\D/g, '')}` : null} icono={<path d="M20 12a8 8 0 0 1-11.8 7L4 20l1.1-4A8 8 0 1 1 20 12z" />} />
            </div>
          )}
          {!m.yo && !m.tel && <p className="mt-2 text-[12px] text-texto-2">Para llamar o escribirle con un toque, pídele a {m.nombre} que agregue su teléfono en Ajustes de su familia.</p>}
        </div>
      )}
    </li>
  )
}

function AccionRedonda({ etiqueta, icono, onClick, href }) {
  const cls = `flex flex-col items-center gap-1 text-[12px] font-medium ${href === null ? 'pointer-events-none opacity-35' : ''}`
  const dentro = (
    <>
      <span className="grid size-12 place-items-center rounded-full border border-linea bg-superficie-2">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {icono}
        </svg>
      </span>
      {etiqueta}
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {dentro}
    </button>
  ) : (
    <a href={href ?? undefined} target={href?.startsWith('http') ? '_blank' : undefined} rel="noopener" className={cls} aria-disabled={href === null}>
      {dentro}
    </a>
  )
}

/** Mensaje que va por WhatsApp. Habla como una persona, no como una app, y dice cómo entrar. */
function textoInvitacion(enlace) {
  return `Hola! Te invito a mi familia en ZUMI. Así vemos dónde estamos y, si tiembla o pasa algo, cada uno avisa «Estoy bien» con un toque. Es gratis, entras con tu cuenta de Google. Toca aquí: ${enlace}`
}

/** Primera vez (solo tú): qué es, cómo funciona en 3 pasos y un solo botón grande. */
function Empezar({ enlace, invitar, copiado }) {
  const wa = `https://wa.me/?text=${encodeURIComponent(textoInvitacion(enlace))}`
  return (
    <section aria-labelledby="t-empezar" className="rounded-[24px] border border-linea bg-superficie p-5">
      <h3 id="t-empezar" className="titulo-x text-[24px] leading-tight">
        Falta tu familia
      </h3>
      <p className="mt-1.5 text-[16px] leading-snug text-texto-2">Así funciona:</p>
      <ol className="mt-3 space-y-3">
        {[
          ['1', 'Mándales una invitación por WhatsApp.'],
          ['2', 'Ellos tocan el enlace y aceptan en su teléfono.'],
          ['3', 'Listo: se ven en el mapa y, si pasa algo, cada uno avisa «Estoy bien» con un toque.'],
        ].map(([n, t]) => (
          <li key={n} className="flex gap-3 text-[17px] leading-snug">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-[15px] font-bold text-black">{n}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <a href={wa} target="_blank" rel="noopener" className="boton-primario mt-5 flex min-h-14 w-full items-center justify-center text-[18px]">
        Invitar por WhatsApp
      </a>
      <button type="button" onClick={invitar} className="mt-2 min-h-12 w-full text-[15px] font-semibold text-texto-2 underline">
        {copiado ? '¡Enlace copiado!' : 'Otra forma de invitar'}
      </button>
    </section>
  )
}

/** Lugares seguros de la familia: avisan cuando alguien llega o sale. */
function Lugares({ lugares, yo }) {
  const [nuevo, setNuevo] = useState(null) // { tipo, n }
  const agregar = () => {
    if (!nuevo?.n?.trim() || !yo) return
    guardarLugares([...lugares, { id: Math.random().toString(36).slice(2, 9), n: nuevo.n.trim().slice(0, 24), e: ICONOS_LUGAR[nuevo.tipo], lat: +yo.lat.toFixed(5), lng: +yo.lng.toFixed(5), r: 0.15, c: Date.now() }])
    setNuevo(null)
  }
  return (
    <section aria-labelledby="t-lugares" className="rounded-[22px] border border-linea px-4 py-3.5">
      <div className="flex items-baseline justify-between">
        <h3 id="t-lugares" className="rotulo">
          Lugares de la familia
        </h3>
        {!nuevo && lugares.length < 8 && (
          <button type="button" onClick={() => setNuevo({ tipo: 'casa', n: 'Casa' })} className="text-[14px] font-semibold text-telemetria">
            + Agregar
          </button>
        )}
      </div>
      {!nuevo && <p className="mt-1.5 text-[14px] text-texto-2">{lugares.length ? 'Te avisamos cuando alguien llega o sale de estos lugares.' : 'Agrega la casa, el colegio o el trabajo, y te aviso cuando alguien llegue o salga.'}</p>}
      {lugares.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {lugares.map((l) => (
            <li key={l.id} className="flex min-h-10 items-center gap-1.5 rounded-full border border-linea pr-1 pl-3 text-[14px]">
              <span aria-hidden="true">{l.e}</span> {l.n}
              <button
                type="button"
                onClick={() => window.confirm(`¿Quitar «${l.n}» de los lugares de la familia?`) && guardarLugares(lugares.filter((x) => x.id !== l.id))}
                aria-label={`Quitar ${l.n}`}
                className="grid size-8 place-items-center rounded-full text-texto-2"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {nuevo && (
        <div className="mt-2.5 space-y-2.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Tipo de lugar">
            {Object.entries(ICONOS_LUGAR).map(([k, e]) => (
              <button
                key={k}
                type="button"
                aria-pressed={nuevo.tipo === k}
                onClick={() => setNuevo({ tipo: k, n: k === 'otro' ? '' : k[0].toUpperCase() + k.slice(1) })}
                className={`min-h-10 rounded-full px-3 text-[14px] ${nuevo.tipo === k ? 'bg-senal text-sobre-senal' : 'bg-superficie-2'}`}
              >
                {e} {k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          <input value={nuevo.n} onChange={(e) => setNuevo({ ...nuevo, n: e.target.value })} placeholder="Nombre del lugar" aria-label="Nombre del lugar" maxLength={24} className="min-h-12 w-full rounded-2xl border-2 border-linea bg-superficie px-4 text-[16px]" />
          <p className="text-[13px] text-texto-2">Se guarda donde estás ahora, con un radio de 150 metros.{!yo ? ' Activa compartir tu ubicación para poder agregarlo.' : ''}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setNuevo(null)} className="boton-linea min-h-12 !text-texto">
              Cancelar
            </button>
            <button type="button" disabled={!yo || !nuevo.n.trim()} onClick={agregar} className="boton-primario min-h-12 disabled:opacity-40">
              Guardar aquí
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function Actividad({ eventos, ahora }) {
  if (!eventos.length) return null
  return (
    <section aria-labelledby="t-actividad" className="rounded-[22px] border border-linea px-4 py-3.5">
      <h3 id="t-actividad" className="rotulo">
        Actividad de hoy
      </h3>
      <ol className="mt-2 space-y-1.5">
        {eventos.slice(0, 8).map((e, i) => (
          <li key={`${e.t}-${i}`} className="flex items-center gap-2.5 text-[14.5px]">
            <span className="mono w-11 shrink-0 text-[12px] text-texto-2">{hora(e.t)}</span>
            <span aria-hidden="true">{e.icono}</span>
            <span className={`min-w-0 flex-1 ${e.tipo === 'bateria' ? 'text-amber-300' : ''}`}>{e.texto}</span>
            {ahora - e.t < 10 * 60e3 && <span className="punto-vivo" aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </section>
  )
}

/**
 * «Que te encuentren aunque ZUMI esté cerrada» (Android). Antes de pedir el permiso se explica en simple
 * qué se comparte, con quién y cómo apagarlo (así lo pide Google y así debe ser).
 */
function SegundoPlano({ g }) {
  const [activo, setActivo] = useState(segundoPlanoActivo)
  const [explicar, setExplicar] = useState(false)
  if (!segundoPlanoDisponible() || !g.compartir) return null
  if (activo)
    return (
      <div className="flex min-h-14 items-center gap-3 rounded-[22px] border border-emerald-400/40 bg-emerald-400/10 px-4 py-3">
        <span aria-hidden="true">🛡️</span>
        <span className="flex-1 text-[15px] leading-snug">
          <strong className="block">Te pueden encontrar aunque ZUMI esté cerrada</strong>
          Verás un aviso fijo de ZUMI mientras esté activo.
        </span>
        <button type="button" onClick={() => desactivarSegundoPlano().then(() => setActivo(false))} className="min-h-11 rounded-full bg-white/10 px-3 text-[14px] font-bold">
          Apagar
        </button>
      </div>
    )
  return (
    <div className="rounded-[22px] border border-amber-300/40 bg-amber-300/10 px-4 py-3">
      <p className="text-[16px] font-bold">Que tu familia te encuentre aunque ZUMI esté cerrada</p>
      <p className="mt-1 text-[14.5px] leading-snug text-texto-2">Si te pierdes, te pasa algo o quedas atrapado, tu familia verá dónde estás o el último lugar donde estuviste.</p>
      {explicar ? (
        <>
          <ul className="mt-2 space-y-1 text-[14.5px] leading-snug">
            <li>• ZUMI usará tu ubicación <strong>también con la app cerrada o el teléfono bloqueado</strong>.</li>
            <li>• Solo la ve tu familia, cifrada. Ni ZUMI puede verla.</li>
            <li>• Se envía cada pocos minutos, cuidando la batería.</li>
            <li>• Verás un aviso fijo de ZUMI mientras esté activo, y lo apagas cuando quieras aquí.</li>
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => activarSegundoPlano().then((ok) => setActivo(ok))}
              className="min-h-12 flex-1 rounded-full bg-white text-[16px] font-bold text-black"
            >
              Activar
            </button>
            <button type="button" onClick={() => setExplicar(false)} className="min-h-12 rounded-full px-4 text-[15px] font-semibold">
              Ahora no
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={() => setExplicar(true)} className="mt-3 min-h-12 w-full rounded-full bg-white text-[16px] font-bold text-black">
          Ver cómo funciona
        </button>
      )}
    </div>
  )
}

function AvisosFamilia() {
  const [permiso, setPermiso] = useState(() => ('Notification' in window ? Notification.permission : 'no'))
  if (permiso === 'no' || permiso === 'granted') return null
  return (
    <button type="button" onClick={() => Notification.requestPermission().then(setPermiso)} className="flex min-h-14 w-full items-center gap-3 rounded-[22px] border border-amber-300/40 bg-amber-300/10 px-4 text-left text-[15px] font-semibold text-amber-200">
      <span aria-hidden="true">🔔</span>
      Activa los avisos: llegadas, salidas, batería baja y alertas de tu familia
    </button>
  )
}

/** La pregunta de la mañana, grande y simple: un toque y la familia sabe que amanecí bien. */
function AmaneciBien() {
  const [listo, setListo] = useState(false)
  if (listo) return <p className="rounded-[22px] border border-[#3ddc84]/50 bg-[#3ddc84]/10 px-4 py-3 text-[16px] font-semibold text-[#3ddc84]">☀️ Listo, tu familia ya sabe que amaneciste bien.</p>
  return (
    <div className="rounded-[22px] border border-linea bg-superficie px-4 py-3.5">
      <p className="text-[18px] font-bold">Buenos días. ¿Cómo amaneciste?</p>
      <button
        type="button"
        onClick={() => {
          setListo(true)
          rastro('familia', 'cuidado:amaneci')
          avisarAmaneci().catch(() => {})
        }}
        className="boton-primario mt-2.5 min-h-14 w-full text-[18px]"
      >
        ☀️ Amanecí bien
      </button>
    </div>
  )
}

/** «Cuidado diario»: cada mañana ZUMI me pregunta cómo amanecí y le avisa a mi familia. */
function CuidadoDiario({ g }) {
  const [activo, setActivo] = useState(Boolean(g.cuidado?.activo))
  const [hasta, setHasta] = useState(g.cuidado?.hasta ?? '11:00')
  const cambiar = (on, h = hasta) => {
    setActivo(on)
    if (on) activarCuidado(h)
    else desactivarCuidado()
    rastro('familia', on ? 'cuidado:activar' : 'cuidado:desactivar')
  }
  return (
    <div className="rounded-2xl bg-superficie-2 px-3.5 py-3">
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span>
          <span className="block text-[15.5px] font-semibold">Cuidado diario</span>
          <span className="block text-[13px] leading-snug text-texto-2">Cada mañana ZUMI me pregunta cómo amanecí y le avisa a mi familia con un toque. Si no respondo, les avisa.</span>
        </span>
        <input type="checkbox" role="switch" checked={activo} onChange={(e) => cambiar(e.target.checked)} className="size-6 shrink-0 accent-white" aria-label="Activar el cuidado diario" />
      </label>
      {activo && (
        <label className="mt-2 flex items-center justify-between gap-3 text-[14.5px]">
          <span>Si no he avisado a las…</span>
          <select value={hasta} onChange={(e) => (setHasta(e.target.value), cambiar(true, e.target.value))} className="min-h-11 rounded-xl border border-linea bg-superficie px-3 text-[16px]" aria-label="Hora límite para avisar">
            {['09:00', '10:00', '11:00', '12:00', '13:00'].map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

function Ajustes({ g }) {
  const [tel, setTel] = useState(g.yo.tel ?? '')
  const [abierto, setAbierto] = useState(false)
  return (
    <section className="rounded-[22px] border border-linea">
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} className="flex min-h-14 w-full items-center justify-between px-4 text-left">
        <span className="text-[15.5px] font-semibold">Ajustes de mi familia</span>
        <span className="text-texto-2" aria-hidden="true">
          {abierto ? '▾' : '▸'}
        </span>
      </button>
      {abierto && (
        <div className="space-y-3 border-t border-linea px-4 pt-3 pb-4">
          <label className="flex min-h-12 items-center justify-between gap-3">
            <span className="text-[15px]">{g.compartir ? 'Compartiendo mi ubicación' : 'Mi ubicación está oculta'}</span>
            <input type="checkbox" role="switch" checked={g.compartir} onChange={(e) => {
                cambiarCompartir(e.target.checked)
                if (!e.target.checked) desactivarSegundoPlano()
              }} className="size-6 accent-white" aria-label="Compartir mi ubicación con mi familia" />
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              cambiarTelefono(tel)
            }}
            className="flex gap-2"
          >
            <input
              value={tel}
              onChange={(e) => setTel(e.target.value)}
              inputMode="tel"
              placeholder="+56 9 1234 5678"
              aria-label="Mi teléfono para que mi familia me llame"
              className="min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-linea bg-superficie px-4 text-[16px]"
            />
            <button type="submit" className="boton-linea min-h-12 px-4 !text-texto">
              Guardar
            </button>
          </form>
          <p className="text-[12.5px] text-texto-2">Tu teléfono viaja cifrado y solo lo ve tu familia, para llamarte o escribirte con un toque.</p>
          <CuidadoDiario g={g} />
          <button
            type="button"
            onClick={() => window.confirm('¿Salir de la familia? Dejarás de compartir y de ver sus ubicaciones.') && (desactivarSegundoPlano(), salirDeFamilia())}
            className="min-h-11 w-full text-[15px] font-semibold text-peligro"
          >
            Salir de la familia
          </button>
        </div>
      )}
    </section>
  )
}

export default function GPSFamiliar({ invitacion = null, onInvitacionUsada = () => {}, onVerMapa = () => {} }) {
  const g = useGrupo()
  const ahora = useAhora()
  const [miembros, setMiembros] = useState([])
  const [error, setError] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const [elegido, setElegido] = useState(null)
  const [eventos, setEventos] = useState(eventosDeHoy)
  const [leido, setLeido] = useState(null)
  const lugares = useMemo(() => g?.lugares?.l ?? lugaresFamilia(), [g])

  useEffect(() => {
    if (!g) return
    vigilarUbicacion()
    let vivo = true
    const leer = () =>
      leerFamilia()
        .then((l) => {
          if (!vivo) return
          setMiembros(l)
          setError(null)
          setLeido(Date.now())
          anotarRastro(l)
          avisarEventos(detectarEventos(l, lugaresFamilia()))
          setEventos(eventosDeHoy())
          window.dispatchEvent(new CustomEvent('ac:familia-ubicaciones', { detail: l }))
        })
        .catch((e) => vivo && setError(mensajeAmable(e, 'No se pudo')))
    leer()
    const t = setInterval(leer, 20e3)
    const alVolver = () => !document.hidden && leer()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vivo = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [g?.grupo, g?.compartir]) // eslint-disable-line react-hooks/exhaustive-deps

  if (invitacion && !g)
    return (
      <div className="space-y-3">
        <div className="gps-hero rounded-[26px] p-5 text-white">
          <p className="rotulo !text-[#ff6fb1]">Invitación</p>
          <h3 className="titulo-x mt-2 text-[24px]">{invitacion.de ? `${invitacion.de} te invitó a su familia en ZUMI` : 'Tu familia te invitó a su GPS familiar'}</h3>
          <p className="mt-1.5 text-[15px] text-white/80">Se verán en el mapa y, si pasa algo, cada uno avisa «Estoy bien» con un toque.</p>
        </div>
        <Formulario
          invitacion
          titulo="¿Quién eres?"
          boton="Unirme a mi familia"
          onListo={(d) => {
            unirseAFamilia(invitacion, d)
            onInvitacionUsada()
          }}
        />
      </div>
    )
  if (!g) return <Bienvenida onCrear={(d) => crearFamilia(d)} />

  const yo = miembros.find((m) => m.yo)
  const otros = miembros.filter((m) => !m.yo)
  const enVivo = miembros.filter((m) => ahora - m.t < EN_VIVO_MS).length
  const enlace = enlaceInvitacion(g)
  const invitar = async () => {
    const texto = textoInvitacion(enlace)
    if (navigator.share) return navigator.share({ title: 'GPS familiar · ZUMI', text: texto }).catch(() => {})
    await navigator.clipboard?.writeText(enlace).catch(() => {})
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <div className="space-y-3">
      {/* Solo tú todavía: una sola cosa que hacer, explicada como a un abuelo */}
      {!otros.length && <Empezar enlace={enlace} invitar={invitar} copiado={copiado} />}

      {otros.length > 0 && (
      <>
      <div className="flex items-center justify-between px-0.5 text-[13.5px] text-texto-2">
        <p className="flex items-center gap-2">
          <span className={enVivo ? 'punto-vivo' : 'size-1.5 rounded-full bg-texto-2'} aria-hidden="true" />
          {miembros.length} en tu familia
        </p>
        <p>{error ? 'Reconectando…' : leido ? `Actualizado ${haceCuanto(leido, ahora)}` : 'Conectando…'}</p>
      </div>

      <Suspense fallback={<div className="h-[19rem] animate-pulse rounded-[26px] bg-superficie" />}>
        <MapaFamilia miembros={miembros} lugares={lugares} elegido={elegido} onElegir={setElegido} />
      </Suspense>

      <ul className="space-y-2">
        {[...(yo ? [yo] : []), ...otros].map((m) => (
          <Integrante key={m.id} m={m} yo={yo} lugares={lugares} ahora={ahora} abierto={elegido === m.id} onAbrir={() => setElegido(elegido === m.id ? null : m.id)} onVerMapa={onVerMapa} />
        ))}
      </ul>

      {tocaPreguntarAmanecer() && <AmaneciBien />}
      <EstoyBien />
      <Actividad eventos={eventos} ahora={ahora} />
      <Lugares lugares={lugares} yo={yo} />
      <SegundoPlano g={g} />
      <AvisosFamilia />
      <a href={`https://wa.me/?text=${encodeURIComponent(textoInvitacion(enlace))}`} target="_blank" rel="noopener" className="boton-primario flex min-h-13 w-full items-center justify-center text-[17px]">
        Invitar a alguien más por WhatsApp
      </a>
      <button type="button" onClick={invitar} className="min-h-11 w-full text-[15px] font-semibold text-texto-2 underline">
        {copiado ? '¡Enlace copiado!' : 'Otra forma de invitar'}
      </button>
      </>
      )}

      <Ajustes g={g} />

      <p className="px-1 text-[13px] leading-relaxed text-texto-2">
        🔒 Privado: solo tu familia ve dónde está cada uno. Ni nosotros podemos verlo.
      </p>
    </div>
  )
}
