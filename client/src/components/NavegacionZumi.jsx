// Navegación con ZUMI: indicaciones giro a giro por voz, el mapa te sigue, recalcula si te desvías,
// te avisa del clima que viene en la ruta y te recuerda descansar. Todo dentro de ZUMI.
import { useEffect, useMemo, useRef, useState } from 'react'
import { fijarConduciendo } from '../services/musica'
import { createPortal } from 'react-dom'
import { calcularRuta, comunaCercana, distanciaCorta, distanciaDicha, flecha, horaCL, prepararNavegacion, ubicarEnRuta } from '../services/ruta'
import { avisoDeReporte, fraseDondeVoy, fraseNuevaRuta, hayDesvio, hitoDelViaje, nombreVia, reporteEnLaVia } from '../services/guiaRuta'
import { crearReporte, listarReportes } from '../services/reportes'
import { callar, hablar, ocupar } from '../services/narrador'
import { NARRADOR } from '../services/viajes'
import { compartirViaje, leerGrupo } from '../services/familiaGPS'

const minus = (t) => t.charAt(0).toLowerCase() + t.slice(1)

export default function NavegacionZumi({ ruta, destino, cond = [], onSeguir, onNuevaRuta, onSalir, simular = false }) {
  // Mientras esta pantalla conversa, ZUMI no comenta encima desde la portada (nunca se pisa)
  useEffect(() => ocupar('navegacion'), [])
  // manejando no suena el modo calma (música para relajarse): vuelve el tema normal del clima
  useEffect(() => (fijarConduciendo(true), () => fijarConduciendo(false)), [])
  const [nav, setNav] = useState(() => prepararNavegacion(ruta))
  const [pos, setPos] = useState(null) // { lat, lng, vel, rumbo, precision }
  const [prog, setProg] = useState({ avance: 0, i: 0, d: 0 })
  const [mudo, setMudo] = useState(false)
  const [avisar, setAvisar] = useState(false) // panel para avisar algo en la vía con un toque
  const [aviso, setAviso] = useState(null) // mensaje de ZUMI en pantalla
  const [estado, setEstado] = useState('navegando') // navegando | recalculando | llegaste
  const [familia] = useState(() => Boolean(leerGrupo()?.compartir) && !simular)
  const r = useRef({ dichos: new Set(), fuera: 0, dentro: 0, inicio: Date.now(), descanso: Date.now(), ultimo: null, i: 0, avance: 0, hastaVoz: 0, hitos: new Set(), comuna: null, tComuna: 0, tResumen: Date.now(), kPrev: null, recalc: null, tRecalc: 0, tVel: 0, reportes: [], avisados: new Set(), cutReportes: null })
  const mudoRef = useRef(mudo)
  mudoRef.current = mudo

  const decir = (texto, { mostrar = true } = {}) => {
    if (mostrar) setAviso(texto)
    r.current.hastaVoz = Date.now() + Math.max(2500, texto.length * 70) // cuánto tarda en decirlo, aprox.
    if (!mudoRef.current) hablar([texto]).catch(() => {})
  }
  // Comentarios del camino (no urgentes): solo si ZUMI no está hablando; nunca pisan una indicación.
  const comentar = (texto) => {
    if (Date.now() < r.current.hastaVoz + 1500) return false
    decir(texto)
    return true
  }
  const navRef = useRef(nav)
  navRef.current = nav
  // Avisar algo en la vía con un toque (sin escribir): queda marcado donde vas pasando
  const avisarEnVia = (categoria) => {
    setAvisar(false)
    const p = r.current.ultimo
    if (!p) return decir('Todavía no tengo tu ubicación. Inténtalo en un momento.')
    crearReporte({ categoria, lat: p.lat, lng: p.lng })
      .then((x) => (r.current.avisados.add(x.reporte.id), decir('Gracias. Ya quedó avisado para los que vienen detrás.')))
      .catch((e) => decir(e?.estado === 401 ? 'Para avisar tienes que entrar con tu cuenta.' : 'No pude enviar el aviso ahora.'))
  }
  // «¿Dónde voy?»: ZUMI dice la calle, la comuna, cuánto falta y a qué hora llegas
  const dondeVoy = () => {
    const R = r.current
    const n = navRef.current
    const resta = Math.max(0, n.total - (R.avance ?? 0))
    const seg = n.total ? (resta / n.total) * n.segundos : 0
    decir(fraseDondeVoy({ via: R.viaActual, comuna: R.comuna, resta, destino: destino.nombre, llegada: horaCL(new Date(Date.now() + seg * 1000)) }))
    R.tResumen = Date.now()
  }

  // Desvío: avisa al tiro, busca la nueva ruta con apuro (4,5 s por intento, reintenta sola) y la explica.
  const recalcular = () => {
    const R = r.current
    if (R.recalc) return
    const turno = { vivo: true }
    R.recalc = turno
    R.tRecalc = Date.now()
    R.dentro = 0
    setEstado('recalculando')
    decir('Te desviaste. Tranquilo, veamos una nueva ruta.')
    const n0 = navRef.current
    const restaAntes = n0.total ? ((n0.total - R.avance) / n0.total) * n0.segundos : 0
    const intento = (n) =>
      calcularRuta({ ...(R.ultimo ?? {}) }, destino, { signal: AbortSignal.timeout?.(n === 0 ? 4500 : 6000) })
        .then((nueva) => {
          if (!turno.vivo) return
          const lista = prepararNavegacion(nueva)
          setNav(lista)
          Object.assign(R, { dichos: new Set(), i: 0, avance: 0, kPrev: null, recalc: null, fuera: 0, tRecalc: Date.now() })
          onNuevaRuta?.(nueva)
          setEstado('navegando')
          decir(fraseNuevaRuta(lista, nueva.segundos, restaAntes))
        })
        .catch(() => {
          if (!turno.vivo) return
          if (n === 1) decir('La nueva ruta está tardando. Sigo buscando; mientras, maneja con cuidado.')
          setTimeout(() => turno.vivo && intento(n + 1), n === 0 ? 300 : 5000)
        })
    intento(0)
  }
  useEffect(() => () => {
    if (r.current.recalc) r.current.recalc.vivo = false
  }, [])

  // Pantalla siempre encendida y limpia mientras navegas.
  useEffect(() => {
    document.documentElement.classList.add('navegando')
    let lock = null
    const pedir = () => navigator.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {})
    pedir()
    const volver = () => document.visibilityState === 'visible' && pedir()
    document.addEventListener('visibilitychange', volver)
    return () => {
      document.removeEventListener('visibilitychange', volver)
      lock?.release?.().catch(() => {})
      document.documentElement.classList.remove('navegando')
      callar()
      onSeguir(null)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Tu familia ve tu viaje en vivo (cifrado): destino y hora de llegada; al llegar, se le avisa solo.
  useEffect(() => {
    if (!familia) return
    compartirViaje({ d: destino.nombre, eta: Date.now() + nav.segundos * 1000 })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!familia || estado !== 'navegando') return
    const t = setInterval(() => compartirViaje({ d: destino.nombre, eta: Date.now() + ((nav.total - r.current.avance) / nav.total) * nav.segundos * 1000 }), 4 * 60e3)
    return () => clearInterval(t)
  }, [familia, estado, nav]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (estado === 'llegaste' && familia) compartirViaje({ llego: true })
  }, [estado, familia])
  const salir = () => {
    if (familia && estado !== 'llegaste') compartirViaje(null)
    onSalir()
  }

  // Saludo de partida
  useEffect(() => {
    const llegada = new Date(Date.now() + nav.segundos * 1000)
    decir(`¡Vamos a ${destino.nombre}! Son ${distanciaDicha(nav.total)} y llegamos cerca de las ${horaCL(llegada)}.${familia ? ' Tu familia verá tu viaje.' : ''} ${nav.pasos[0]?.texto ?? ''}.`)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Posición: GPS real, o simulada para ver el recorrido antes de salir.
  useEffect(() => {
    if (simular) {
      let avance = 0
      const paso = 16.7 * 6 // ~60 km/h, a 6x
      const t = setInterval(() => {
        avance = Math.min(nav.total, avance + paso)
        const k = nav.acum.findIndex((a) => a >= avance)
        const c = nav.coords[Math.max(0, k)]
        const c0 = nav.coords[Math.max(0, k - 1)]
        const rumbo = (Math.atan2(c[0] - c0[0], c[1] - c0[1]) * 180) / Math.PI
        setPos({ lat: c[1], lng: c[0], vel: 60, rumbo: (rumbo + 360) % 360, precision: 5 })
      }, 1000)
      return () => clearInterval(t)
    }
    if (!('geolocation' in navigator)) {
      setAviso('Este teléfono no entrega su ubicación: activa el GPS para navegar.')
      return
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const anterior = r.current.ultimo
        let rumbo = p.coords.heading
        if ((rumbo == null || Number.isNaN(rumbo)) && anterior) rumbo = (Math.atan2(p.coords.longitude - anterior.lng, p.coords.latitude - anterior.lat) * 180) / Math.PI
        const nuevo = { lat: p.coords.latitude, lng: p.coords.longitude, vel: p.coords.speed != null ? p.coords.speed * 3.6 : null, rumbo: rumbo == null ? null : (rumbo + 360) % 360, precision: p.coords.accuracy }
        r.current.ultimo = nuevo
        setPos(nuevo)
      },
      () => setAviso('Necesito permiso de ubicación para guiarte. Actívalo en los ajustes del teléfono.'),
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [simular, nav]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cada nueva posición: avanzar en la ruta, anunciar maniobras, detectar desvíos, clima y descanso.
  useEffect(() => {
    if (!pos || estado === 'llegaste') return
    const R = r.current
    const u = ubicarEnRuta(nav, pos, R.i)
    // rumbo del mapa: el del GPS si te mueves; si no, el de la ruta. El mapa te sigue SIEMPRE, también
    // mientras se busca la nueva ruta (antes se quedaba pegado donde te desviaste).
    const c = nav.coords
    const a = c[u.i]
    const b = c[Math.min(c.length - 1, u.i + 1)]
    const rumboRuta = ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360
    const enRuta = u.d < 30 && !R.recalc
    onSeguir({ lat: enRuta ? u.lat : pos.lat, lng: enRuta ? u.lng : pos.lng, rumbo: pos.vel > 5 && pos.rumbo != null ? pos.rumbo : rumboRuta })

    const tolerancia = Math.max(32, (pos.precision ?? 20) * 1.3)
    if (R.recalc) {
      // ¿volviste a la ruta antes de que llegara la nueva? Entonces se sigue con la que había.
      R.dentro = u.d < tolerancia * 0.7 ? R.dentro + 1 : 0
      if (R.dentro >= 3) {
        R.recalc.vivo = false
        R.recalc = null
        R.fuera = 0
        R.i = u.i
        setEstado('navegando')
        decir('Ya volviste a la ruta. Seguimos.')
      }
      return
    }
    R.i = u.i
    R.avance = u.avance
    setProg(u)

    // ¿te saliste? Dos lecturas seguidas fuera (o una muy lejos) bastan; con GPS impreciso no se recalcula.
    R.fuera = u.d > tolerancia ? R.fuera + 1 : 0
    if (!simular && hayDesvio({ d: u.d, fuera: R.fuera, vel: pos.vel, precision: pos.precision, msDesdeUltimo: Date.now() - R.tRecalc })) {
      recalcular()
      return
    }

    // llegada
    if (nav.total - u.avance < 35) {
      setEstado('llegaste')
      decir(`¡Llegaste a ${destino.nombre}! Buen viaje.`)
      onSeguir(null)
      return
    }

    // la próxima maniobra
    const k = nav.pasos.findIndex((p, j) => j > 0 && p.metro > u.avance + 3)
    const p = nav.pasos[k]
    if (p) {
      const dist = p.metro - u.avance
      const v = pos.vel ?? 40
      const lejos = v > 70 ? 1000 : v > 40 ? 500 : 300
      const cerca = v > 70 ? 400 : 150
      const ya = v > 70 ? 120 : 45
      const anunciar = (nivel, texto) => {
        const clave = `${k}:${nivel}`
        if (r.current.dichos.has(clave)) return
        r.current.dichos.add(clave)
        // si ya se pasó un nivel más cercano, no repetir el lejano
        decir(texto)
      }
      // dos maniobras muy seguidas se avisan juntas: «…y después, gira a la izquierda»
      const sig = nav.pasos[k + 1]
      const despues = sig && sig.metro - p.metro < 250 && sig.tipo !== 'arrive' ? ` Y justo después, ${minus(sig.texto)}.` : ''
      if (dist <= ya) anunciar('ya', `Ahora, ${minus(p.texto)}.`)
      else if (dist <= cerca) (r.current.dichos.add(`${k}:lejos`), anunciar('cerca', `En ${distanciaDicha(dist)}, ${minus(p.texto)}.${despues}`))
      else if (dist <= lejos && dist > cerca + 80) anunciar('lejos', `En ${distanciaDicha(dist)}, ${minus(p.texto)}.`)
    }

    // Recién hiciste una maniobra y viene un tramo largo: ZUMI te cuenta cuánto y por dónde.
    if (p && R.kPrev != null && k > R.kPrev) {
      const tramo = p.metro - u.avance
      const via = nombreVia(nav.pasos[k - 1])
      if (tramo > 1200) comentar(`Bien. Ahora sigue ${distanciaDicha(tramo)}${via}.`) && (R.via = via)
      // tramo corto: igual te dice por qué calle vas (una vez por calle)
      else if (via && via !== R.via && tramo > 180 && comentar(`Ahora vas${via}.`)) R.via = via
    }
    if (k >= 0) R.kPrev = k
    R.viaActual = k > 0 ? nombreVia(nav.pasos[k - 1]) : ''

    // Cómo va el viaje: mitad de camino, lo que falta, resumen cada 15 minutos.
    const resta = nav.total - u.avance
    const segResta = nav.total ? (resta / nav.total) * nav.segundos : 0
    const hito = hitoDelViaje({ total: nav.total, resta, hitos: R.hitos, destino: destino.nombre, llegada: horaCL(new Date(Date.now() + segResta * 1000)), msDesdeResumen: Date.now() - R.tResumen, segResta, via: R.viaActual, comuna: R.comuna })
    if (hito && comentar(hito.texto)) {
      R.hitos.add(hito.id)
      R.tResumen = Date.now()
    }

    // Por dónde vas pasando (cada 20 s se mira la comuna más cercana)
    if (Date.now() - R.tComuna > 20_000 && (pos.vel ?? 0) > 20) {
      R.tComuna = Date.now()
      const comunaAqui = comunaCercana(pos)
      const cm = comunaAqui?.nombre
      // lo que avisaron otros en esta comuna (vehículo detenido, accidente, animal…): se trae al entrar
      if (comunaAqui?.cut && comunaAqui.cut !== R.cutReportes) {
        R.cutReportes = comunaAqui.cut
        listarReportes(comunaAqui.cut)
          .then((l) => (R.reportes = l.filter((x) => reporteEnLaVia(x.categoria) && x.lat != null)))
          .catch(() => {})
      }
      if (cm && cm !== R.comuna) {
        if (R.comuna && cm !== destino.nombre) comentar(`Vamos pasando por ${cm}.`)
        R.comuna = cm
      }
    }

    // Lo que avisaron más adelante en tu ruta: se dice una vez, con tiempo para frenar
    for (const x of R.reportes) {
      if (R.avisados.has(x.id)) continue
      const q = ubicarEnRuta(nav, x, u.i)
      const texto = avisoDeReporte({ categoria: x.categoria, dRuta: q.d, adelante: q.avance - u.avance })
      if (texto) {
        R.avisados.add(x.id)
        decir(texto)
        break
      }
    }

    // Velocidad: un recordatorio, máximo uno cada 10 minutos
    if ((pos.vel ?? 0) > 125 && Date.now() - R.tVel > 10 * 60e3 && comentar('Vas sobre los 120. Baja un poco la velocidad, llegamos igual.')) R.tVel = Date.now()

    // el clima que viene (hasta 6 km adelante)
    for (const x of cond) {
      if (!x.riesgo?.nivel) continue
      const metro = (x.kmDesde ?? 0) * 1000
      const falta = metro - u.avance
      const clave = `clima:${Math.round(metro / 500)}`
      if (falta > 0 && falta < 6000 && !r.current.dichos.has(clave)) {
        r.current.dichos.add(clave)
        decir(`Ojo: en ${distanciaDicha(falta)} viene ${x.riesgo.motivos[0]}. ${x.riesgo.nivel === 2 ? 'Baja harto la velocidad y aumenta la distancia.' : 'Maneja con cuidado.'}`)
        break
      }
    }

    // descanso cada 2 horas
    if (Date.now() - r.current.descanso > 2 * 3600e3) {
      r.current.descanso = Date.now()
      decir('Llevas dos horas manejando. ¿Paramos un ratito a estirar las piernas y tomar agua?')
    }
  }, [pos]) // eslint-disable-line react-hooks/exhaustive-deps

  // el aviso de ZUMI se va solo
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 7000)
    return () => clearTimeout(t)
  }, [aviso])

  const k = nav.pasos.findIndex((p, j) => j > 0 && p.metro > prog.avance + 3)
  const paso = nav.pasos[k] ?? nav.pasos.at(-1)
  const siguiente = nav.pasos[k + 1]
  const dist = paso ? Math.max(0, paso.metro - prog.avance) : 0
  const resta = Math.max(0, nav.total - prog.avance)
  const segRestantes = useMemo(() => (nav.total ? (resta / nav.total) * nav.segundos : 0), [resta, nav])
  const llegada = new Date(Date.now() + segRestantes * 1000)

  return createPortal(
    <div className="navegacion-zumi pointer-events-none fixed inset-0 z-[1300] flex flex-col justify-between">
      {/* Indicación principal */}
      <div className="pointer-events-auto px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
        <div className="nav-indicacion rounded-[24px] px-4 py-3.5 text-white" aria-live="polite">
          {estado === 'recalculando' ? (
            <p className="titulo-x py-2 text-[22px]">Recalculando la ruta…</p>
          ) : estado === 'llegaste' ? (
            <p className="titulo-x py-2 text-[24px]">◉ Llegaste a {destino.nombre}</p>
          ) : (
            <div className="flex items-center gap-3.5">
              <span className="nav-flecha grid size-16 shrink-0 place-items-center rounded-2xl text-[40px] leading-none" aria-hidden="true">
                {flecha(paso)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="cifra text-[38px]">{distanciaCorta(dist)}</p>
                <p className="mt-1 line-clamp-2 text-[18px] leading-tight font-semibold">{paso?.texto}</p>
              </div>
            </div>
          )}
          {siguiente && estado === 'navegando' && (
            <p className="mt-2.5 flex items-center gap-2 border-t border-white/15 pt-2 text-[14px] text-white/75">
              <span className="rotulo !text-white/50">Luego</span>
              <span aria-hidden="true">{flecha(siguiente)}</span>
              <span className="truncate">{siguiente.texto}</span>
            </p>
          )}
        </div>
      </div>

      {/* ZUMI habla */}
      <div className="pointer-events-auto px-3">
        {avisar && (
          <div className="vidrio-solido mb-2 grid grid-cols-3 gap-2 rounded-[22px] p-2.5" role="group" aria-label="¿Qué viste en la vía?">
            {[
              ['vehiculo_detenido', 'Vehículo detenido'],
              ['accidente', 'Accidente'],
              ['animal', 'Animal en la vía'],
            ].map(([id, nombre]) => (
              <button key={id} type="button" onClick={() => avisarEnVia(id)} className="min-h-16 rounded-2xl bg-white px-2 text-[15px] leading-tight font-bold text-black active:scale-[0.97]">
                {nombre}
              </button>
            ))}
          </div>
        )}
        {aviso && (
          <div className="nav-zumi mb-2 flex items-center gap-2.5 rounded-[22px] bg-white px-3 py-2.5 text-black">
            <img src={NARRADOR.avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" />
            <p className="text-[15px] leading-snug font-medium">{aviso}</p>
          </div>
        )}

        {estado === 'llegaste' ? (
          <div className="vidrio-solido safe-bottom mb-3 space-y-2 rounded-[26px] p-4">
            {familia && <p className="text-center text-[15px] font-semibold text-[#3ddc84]">✓ Tu familia ya sabe que llegaste bien</p>}
            <button type="button" onClick={onSalir} className="boton-primario w-full text-[16px]">
              Terminar
            </button>
          </div>
        ) : (
          <div className="nav-barra vidrio-solido mb-[calc(env(safe-area-inset-bottom)+10px)] flex items-center gap-3 rounded-[26px] px-4 py-3">
            <div className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-white/80" aria-label={`Vas a ${Math.round(pos?.vel ?? 0)} kilómetros por hora`}>
              <span className="mono text-[18px] leading-none font-semibold">{Math.round(pos?.vel ?? 0)}</span>
              <span className="mono -mt-2 text-[8.5px] text-white/60">KM/H</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="mono text-[22px] leading-none font-semibold">{horaCL(llegada)}</p>
              <p className="mono mt-1 text-[12.5px] text-white/60">
                {distanciaCorta(resta)} · {Math.round(segRestantes / 60)} min{simular ? ' · VISTA PREVIA' : familia ? ' · FAMILIA VE TU VIAJE' : ''}
              </p>
            </div>
            <button type="button" onClick={() => setAvisar((v) => !v)} aria-expanded={avisar} aria-label="Avisar algo en la vía" className="boton-vidrio grid h-12 place-items-center rounded-full px-4 text-[15px] font-bold">
              Avisar
            </button>
            <button type="button" onClick={dondeVoy} aria-label="¿Dónde voy? ZUMI te dice por dónde vas y cuánto falta" className="boton-vidrio grid h-12 place-items-center rounded-full px-4 text-[15px] font-bold">
              ¿Dónde voy?
            </button>
            <button type="button" onClick={() => (setMudo(!mudo), !mudo && callar())} aria-pressed={mudo} aria-label={mudo ? 'Activar la voz de ZUMI' : 'Silenciar a ZUMI'} className="boton-vidrio grid size-12 place-items-center rounded-full">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                {mudo ? <path d="M22 9l-6 6M16 9l6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}
              </svg>
            </button>
            <button type="button" onClick={salir} className="grid min-h-12 place-items-center rounded-full bg-[#ff3b30] px-4 text-[15px] font-semibold text-white">
              Salir
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
