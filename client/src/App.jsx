import { useFocos } from './hooks/useFocos'
import { distanciaKm as distanciaSismo } from './services/riesgos'
import Cosmos from './components/Cosmos'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { lazySeguro } from './services/cargaSegura'
import AvisoAlerta from './components/AvisoAlerta' // fijo: el aviso de emergencia nunca espera una descarga
import BandaEstado from './components/BandaEstado'
import VistaAhora, { InformesClima } from './components/VistaAhora'
import Navegacion from './components/Navegacion'
import ListaReportes from './components/ListaReportes'
import { useConexion } from './hooks/useConexion'
import { useAhorro, useComunaGuardada, useLetra, useTema } from './hooks/usePreferencias'
import { useRadar } from './hooks/useRadar'
import { useClima } from './hooks/useClima'
import { useReportes } from './hooks/useReportes'
import { useAlertas } from './hooks/useAlertas'
import { useObservacion } from './hooks/useObservacion'
import { useCamaras, useCamarasChile } from './hooks/useCamaras'
import Resumen from './components/Resumen'
import { useNotificaciones } from './hooks/useNotificaciones'
import { useCuenta } from './hooks/useCuenta'
import { useRiesgos } from './hooks/useRiesgos'
import { useComunidad } from './hooks/useComunidad'
import { resumenParaZumi, ubicar, volcanesConNivel } from './services/comunidad'
import EscenarioZumi, { escenaDeZumi } from './components/EscenarioZumi'
const RutaZumi = lazySeguro(() => import('./components/RutaZumi'))
const PaseoZumi = lazySeguro(() => import('./components/PaseoZumi'))
const VistaCalle = lazySeguro(() => import('./components/VistaCalle'))
// Lo que no se ve en la primera pantalla se descarga al necesitarlo (arranque más liviano en celulares lentos).
const ControlRadar = lazySeguro(() => import('./components/ControlRadar'))
const DetalleReporte = lazySeguro(() => import('./components/DetalleReporte'))
const CamarasCercanas = lazySeguro(() => import('./components/Camaras'))
const FichaCamara = lazySeguro(() => import('./components/Camaras').then((m) => ({ default: m.FichaCamara })))
const VisorCamara = lazySeguro(() => import('./components/Camaras').then((m) => ({ default: m.VisorCamara })))
const FichaVolcan = lazySeguro(() => import('./components/FichaVolcan'))
const FichaSismo = lazySeguro(() => import('./components/FichaSismo'))
const MiFamilia = lazySeguro(() => import('./components/MiFamilia'))
const PanelRios = lazySeguro(() => import('./components/PanelRios'))
const PanelEvacuacion = lazySeguro(() => import('./components/PanelEvacuacion'))
const ControlesMapa = lazySeguro(() => import('./components/ControlesMapa'))
const ViajeZumi = lazySeguro(() => import('./components/ViajeZumi'))
const ViajeCine = lazySeguro(() => import('./components/ViajeCine'))
const CiudadZumi = lazySeguro(() => import('./components/CiudadZumi'))
const GPSFamiliar = lazySeguro(() => import('./components/GPSFamiliar'))
import { fijarAmbiente } from './services/musica'
import { usePlan } from './hooks/usePlan'
const Planes = lazySeguro(() => import('./components/Planes'))
import { BotonZumi } from './components/Zumi'
import { leerGrupo as leerGrupoFamilia } from './services/familiaGPS'
import { callar, elegirTraje, hablar, modoNarrador } from './services/narrador'
import { entenderOrden } from './services/ordenesVoz'
import { reanudarSegundoPlano } from './services/segundoPlano'
import { enviarAliado, tomarAliadoDeLaDireccion, tomarAliadoDeLaInstalacion } from './services/aliado'
import { InvitacionNotificaciones } from './components/Notificaciones'
import { NIVELES, alertaPrincipal } from './services/alertas'
import { marcarVista, vibrar, yaVista } from './services/aviso'
import { condicionesActuales } from './services/clima'
import { comunaPorCut } from './services/comunas'
import { hhmm } from './services/formato'
import { leer, guardar } from './services/almacen'
import { enlaceStreetView } from './services/fotos'
import { obtenerEvacuacion } from './services/evacuacion'
import { CAMARAS_OBSERVATORIOS } from './services/camarasObservatorios'
import Resguardo from './components/Resguardo'
import { abrirFuncion } from './components/Funciones'
import { invitacionEnDireccion, leerGrupo, vigilarUbicacion } from './services/familiaGPS'
import { vigiaFamiliar } from './services/familiaAlertas'
import { irASeccion } from './components/Desplegable'
import { LUGARES, NARRADOR, leerPasaporte, lugarPorId } from './services/viajes'
import TirarParaActualizar from './components/TirarParaActualizar'

// El mapa (maplibre) se carga aparte: al abrir «Mapa» o precargado más tarde (ver abajo).
const Mapa = lazySeguro(() => import('./components/Mapa'))
if (typeof window !== 'undefined') {
  // El mapa (maplibre, el trozo más pesado) se precarga cuando la persona ya interactuó, o tras 12 s:
  // así no compite con la primera pantalla en celulares lentos.
  let listo = false
  const precargar = () => {
    if (listo) return
    listo = true
    import('./components/Mapa').catch(() => {})
  }
  window.addEventListener('pointerdown', () => setTimeout(precargar, 400), { once: true, passive: true })
  setTimeout(() => (window.requestIdleCallback ?? ((f) => f()))(precargar, { timeout: 4000 }), 12000)
}
const FormReporte = lazySeguro(() => import('./components/FormReporte'))
// Lo que no se ve al abrir la app se descarga recién cuando hace falta: la primera carga es más liviana.
const VistaRiesgos = lazySeguro(() => import('./components/VistaRiesgos'))
const VistaChat = lazySeguro(() => import('./components/VistaChat'))
const Ajustes = lazySeguro(() => import('./components/Ajustes'))
const EstudioZumi = lazySeguro(() => import('./components/EstudioZumi'))
const DetalleAlertas = lazySeguro(() => import('./components/DetalleAlertas'))
const Bienvenida = lazySeguro(() => import('./components/Bienvenida'))
const SelectorComuna = lazySeguro(() => import('./components/SelectorComuna'))
const PuertaCuenta = lazySeguro(() => import('./components/PuertaCuenta'))
import Porton from './components/Porton'
import Seguimiento from './components/Seguimiento'
import EnviarUbicacion from './components/EnviarUbicacion'
import { retomarEnvio, seguimientoEnDireccion } from './services/ubicacionViva'
import { hayOido } from './services/oido'
const FichaFoco = lazySeguro(() => import('./components/FichaFoco'))
const TrasSismo = lazySeguro(() => import('./components/TrasSismo'))
const PantallaSOS = lazySeguro(() => import('./components/SOS').then((m) => ({ default: m.PantallaSOS })))
const Cargando = () => <div className="grid h-full min-h-40 place-items-center text-texto-2">Cargando…</div>

/** Cámaras cercanas + las del país, sin repetir (las cercanas traen la distancia). */
function unirCamaras(cerca = [], pais = []) {
  const ids = new Set(cerca.map((c) => c.id))
  return [...cerca, ...pais.filter((c) => !ids.has(c.id))]
}

export default function App() {
  const [tema, setTema] = useTema()
  const [letra, setLetra] = useLetra()
  const ahorro = useAhorro()
  const enLinea = useConexion()
  const [cut, setCut] = useComunaGuardada()
  const comuna = cut ? comunaPorCut(cut) : null
  const radar = useRadar({ ahorro: ahorro.activo, enLinea })
  const clima = useClima({ comuna, ahorro: ahorro.activo, enLinea })
  const rep = useReportes({ comuna, enLinea })
  const alertas = useAlertas({ comuna, enLinea, ahorro: ahorro.activo })
  // Despierta al servidor apenas abre la app (el plan gratis de Render se duerme): cuando la persona
  // le hable a ZUMI, el cerebro y la voz ya están listos y responde al tiro.
  useEffect(() => {
    import('./services/reportes').then(
      ({ API_URL }) => API_URL && fetch(`${API_URL}/api/salud`, { cache: 'no-store' }).catch(() => {}),
    )
    const t = setInterval(
      () =>
        document.visibilityState === 'visible' &&
        import('./services/reportes').then(
          ({ API_URL }) => API_URL && fetch(`${API_URL}/api/salud`, { cache: 'no-store' }).catch(() => {}),
        ),
      10 * 60e3,
    )
    return () => clearInterval(t)
  }, [])
  // Panel de métricas (sin datos personales): un latido al día por instalación
  useEffect(() => {
    if (cut) import('./services/metricas').then((m) => m.latido(cut)).catch(() => {})
    import('./services/rastro').then((r) => r.fijarComuna(cut)).catch(() => {})
  }, [cut])
  // Comportamiento para el panel del dueño (pantallas, botones, sesiones)
  useEffect(() => {
    import('./services/rastro').then((r) => r.instalarRastro()).catch(() => {})
  }, [])
  // Widget de la pantalla de inicio (app nativa): se actualiza con lo último que se cargó.
  useEffect(() => {
    import('./services/widget')
      .then((w) => w.actualizarWidget({ comuna, clima: clima.datos, alertas: alertas.estado }))
      .catch(() => {})
  }, [comuna, clima.datos, alertas.estado])
  const obs = useObservacion({ cut, punto: clima.datos?.punto, enLinea, ahorro: ahorro.activo })
  const camaras = useCamaras({ punto: clima.datos?.punto, enLinea })
  // Todas las cámaras públicas del país (para el mapa y el contador).
  const camarasChile = useCamarasChile({ activo: true, enLinea })
  const camarasMapa = useMemo(
    () => unirCamaras(camaras.camaras, [...camarasChile.camaras, ...CAMARAS_OBSERVATORIOS]),
    [camaras.camaras, camarasChile.camaras],
  )
  const cuenta = useCuenta({ enLinea })
  // Plan Familia (SaaS): límites, precios y la pantalla de planes.
  const plan = usePlan({ enLinea, token: cuenta.token })
  const planRef = useRef(plan)
  planRef.current = plan
  // Programa de aliados: el código del QR del almacén se guarda al llegar y se asigna al tener cuenta
  useEffect(() => {
    tomarAliadoDeLaDireccion()
    tomarAliadoDeLaInstalacion().then(() => cuentaTokenRef.current && enviarAliado(cuentaTokenRef.current))
  }, [])
  const cuentaTokenRef = useRef(null)
  cuentaTokenRef.current = cuenta.token
  useEffect(() => {
    if (cuenta.token) enviarAliado(cuenta.token)
  }, [cuenta.token])
  // Al volver de Mercado Pago o Flow (?plan=gracias|cancelado|pendiente|error) se abre la pantalla de planes con el resultado.
  const [planes, setPlanes] = useState(() => {
    const r = new URLSearchParams(location.search).get('plan')
    return { gracias: 'pago-gracias', cancelado: 'pago-cancelado', pendiente: 'pago-pendiente', error: 'pago-error' }[r] ?? null
  }) // null | motivo
  const [reabrirPlanes, setReabrirPlanes] = useState(null)
  // Llegó con la invitación al plan Familia de otra persona: apenas tiene cuenta, se une solo.
  useEffect(() => {
    import('./services/planes').then(async (p) => {
      const codigo = p.codigoPendiente()
      if (!codigo || !cuenta.token) return
      p.olvidarCodigo()
      try {
        await p.unirseAlPlan(codigo)
        await planRef.current.refrescar()
        setPlanes('codigo-ok')
      } catch (e) {
        import('./services/errores').then((x) => x.reportarError?.(e, 'plan-codigo')).catch(() => {})
        setPlanes('general')
      }
    }).catch(() => {})
  }, [cuenta.token])
  useEffect(() => {
    const abrir = (e) => setPlanes(e.detail ?? 'general')
    const anotar = (e) =>
      import('./services/rastro').then((r) => r.rastro('plan', `abierto:${e.detail ?? 'general'}`)).catch(() => {})
    window.addEventListener('ac:abrir-planes', anotar)
    window.addEventListener('ac:abrir-planes', abrir)
    return () => {
      window.removeEventListener('ac:abrir-planes', abrir)
      window.removeEventListener('ac:abrir-planes', anotar)
    }
  }, [])
  // Si pidió el plan sin cuenta: al terminar de iniciar sesión vuelve a la pantalla de planes.
  useEffect(() => {
    if (cuenta.token && reabrirPlanes) {
      setPlanes(reabrirPlanes)
      setReabrirPlanes(null)
    }
  }, [cuenta.token, reabrirPlanes])
  const riesgos = useRiesgos({ enLinea })
  const focos = useFocos({ enLinea })
  const [capaSismos, setCapaSismos] = useState(false)
  const [capaFocos, setCapaFocos] = useState(false)
  const [focoSel, setFocoSel] = useState(null)
  const comunidad = useComunidad({ enLinea })
  const comunidadItems = useMemo(() => ubicar(comunidad.datos?.items, comuna), [comunidad.datos, comuna])
  const volcanesNivel = useMemo(
    () => volcanesConNivel(riesgos.datos?.volcanes, comunidadItems),
    [riesgos.datos, comunidadItems],
  )
  const [capaVolcanes, setCapaVolcanes] = useState(false)
  const [volcanSel, setVolcanSel] = useState(null)
  const [sismoSel, setSismoSel] = useState(null)
  const [enfocarMapa, setEnfocarMapa] = useState(null)
  const [capaNubes, setCapaNubes] = useState(() => leer('mapa:nubes', false))
  const [capaCamaras, setCapaCamaras] = useState(() => leer('mapa:camaras', true))
  const [relieve3d, setRelieve3d] = useState(() => leer('mapa:3d', false))
  // Viaja con ZUMI: lugar histórico al que vuela el mapa (null = sin viaje)
  const [viaje, setViaje] = useState(null)
  const [volcan3d, setVolcan3d] = useState(null) // volcán que se está mirando en 3D sobre el relieve real
  // «Viaja por Chile» en modo documental 3D (maqueta real de Google); si no se puede, el viaje en el mapa
  const [cine, setCine] = useState(null)
  const tokenCine = useRef(null)
  const abrirViaje = (lugar) => {
    const l = lugar ?? LUGARES.find((x) => !leerPasaporte()[x.id]) ?? LUGARES[0]
    // El motor 3D se empieza a bajar al mismo tiempo que se pide el permiso del mapa (antes iba después)
    import('./components/ViajeCine').catch(() => {})
    const pedirToken = () =>
      import('./services/reportes')
        .then(({ API_URL }) => fetch(`${API_URL}/api/calle/mundo`, { signal: AbortSignal.timeout(12000) }))
        .then((r) => r.json())
        .then((c) => {
          const t = c.fotorreal && c.cesium ? c.cesium : null
          guardar('cine:permiso', t ? { t, en: Date.now() } : null)
          return t
        })
        .catch(() => null)
    // La segunda vez entra al tiro: el permiso del mapa queda guardado un día (y se renueva por detrás)
    const guardado = leer('cine:permiso')
    if (!tokenCine.current && guardado?.t && Date.now() - guardado.en < 86_400_000) {
      tokenCine.current = Promise.resolve(guardado.t)
      pedirToken()
    }
    tokenCine.current ??= pedirToken()
    tokenCine.current.then((t) => {
      if (t) {
        setCine({ lugar: l, token: t })
        import('./services/metricas').then((m) => m.evento('viaje-cine')).catch(() => {})
      } else {
        tokenCine.current = null
        setVista('radar')
        setViaje(l)
      }
    })
  }
  const abrirViajeRef = useRef(abrirViaje)
  abrirViajeRef.current = abrirViaje
  const [paseo, setPaseo] = useState(null)
  const [cuidar, setCuidar] = useState(false)
  const [calle, setCalle] = useState(null)
  useEffect(() => {
    // La ciudad 3D de bloques se reemplazó por el viaje documental por Chile
    const f = () => abrirViajeRef.current(null)
    window.addEventListener('ac:paseo', f)
    const cu = () => setCuidar(true)
    window.addEventListener('ac:cuidar', cu)
    const pel = (e) => e.detail && setZumi(e.detail)
    window.addEventListener('ac:pelicula', pel)
    const z = (e) => setZumi(e.detail ?? true)
    window.addEventListener('ac:zumi', z)
    const c = (e) => e.detail && setCalle(e.detail)
    window.addEventListener('ac:calle', c)
    // «Llegar» a un familiar u otro punto: la ruta la guía ZUMI dentro de la app (nunca Google Maps)
    const ru = (e) => {
      if (!e.detail) return
      setViaje(null)
      setVista('radar')
      setRutaAbierta(e.detail)
    }
    window.addEventListener('ac:ruta', ru)
    return () => {
      window.removeEventListener('ac:paseo', f)
      window.removeEventListener('ac:cuidar', cu)
      window.removeEventListener('ac:pelicula', pel)
      window.removeEventListener('ac:zumi', z)
      window.removeEventListener('ac:calle', c)
      window.removeEventListener('ac:ruta', ru)
    }
  }, [])
  const [rutaAbierta, setRutaAbierta] = useState(false)
  // Ubicación que llegó con «Compartir → ZUMI» (WhatsApp, Google Maps): se abre la ruta hacia ella
  const [consultaRuta, setConsultaRuta] = useState(() => {
    const p = new URLSearchParams(location.search)
    return p.has('compartir') ? [p.get('text'), p.get('url'), p.get('title')].filter(Boolean).join(' ').trim() : ''
  })
  useEffect(() => {
    if (!consultaRuta) return
    setVista('radar')
    setRutaAbierta(true)
    history.replaceState(null, '', location.pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [rutaMapa, setRutaMapa] = useState(null)
  const [navPos, setNavPos] = useState(null) // posición mientras ZUMI te guía
  // GPS familiar: invitación que llegó en el enlace, y ubicaciones para pintar en el mapa
  const [invitacionFamilia, setInvitacionFamilia] = useState(() => invitacionEnDireccion())
  const [seguido, setSeguido] = useState(() => seguimientoEnDireccion())
  // Primeros pasos: para quien entra por primera vez (sin comuna guardada). Quien ya usaba ZUMI no los ve.
  const [primerosPasos, setPrimerosPasos] = useState(() => !leer('primeros-pasos', false) && !leer('comuna', null))
  const [posSeguido, setPosSeguido] = useState(null)
  const [hojaUbicacion, setHojaUbicacion] = useState(false)
  const [familiaMapa, setFamiliaMapa] = useState([])
  useEffect(() => {
    if (leerGrupo()) {
      vigilarUbicacion()
      vigiaFamiliar()
      reanudarSegundoPlano() // Android: si la persona lo activó, sigue compartiendo con la app cerrada
    }
    const alCrear = () => leerGrupo() && (vigilarUbicacion(), vigiaFamiliar())
    window.addEventListener('ac:familia-gps', alCrear)
    if (invitacionFamilia) {
      setVista('ahora')
      abrirFuncion('familia')
    }
    if (seguido) setVista('radar')
    retomarEnvio()
    const f = (e) => setFamiliaMapa(e.detail ?? [])
    window.addEventListener('ac:familia-ubicaciones', f)
    return () => {
      window.removeEventListener('ac:familia-ubicaciones', f)
      window.removeEventListener('ac:familia-gps', alCrear)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [sellos, setSellos] = useState(leerPasaporte)
  useEffect(() => {
    const f = () => setSellos(leerPasaporte())
    window.addEventListener('ac:pasaporte', f)
    return () => window.removeEventListener('ac:pasaporte', f)
  }, [])
  const lugaresMapa = useMemo(
    () => LUGARES.map((l) => ({ ...l, avatar: NARRADOR.avatar, sellado: Boolean(sellos[l.id]) })),
    [sellos],
  )
  // Vías de evacuación: { estado: 'cargando' | 'listo' | 'error', datos, error }
  const [evac, setEvac] = useState(null)
  const notifBase = useNotificaciones({ enLinea })
  // Participar (notificaciones, reportes, votos, chat) pide cuenta cuando el inicio de sesión está activo.
  const notif = {
    ...notifBase,
    activar: async (cuts) => {
      if (cuenta.activa && !cuenta.token) {
        cuenta.pedir('notificaciones')
        return false
      }
      return notifBase.activar(cuts)
    },
  }
  const [camaraSel, setCamaraSel] = useState(null)
  const [camaraVisor, setCamaraVisor] = useState(null)
  const [zumi, setZumi] = useState(false)
  const [sos, setSos] = useState(false)
  // Abrir el SOS desde cualquier pantalla (portada, voz)
  useEffect(() => {
    const f = (e) => {
      if (!comuna) return
      setSos(e.detail === 'atrapado' ? 'atrapado' : true)
      import('./services/rastro')
        .then((r) => r.rastro('sos', e.detail === 'atrapado' ? 'atrapado' : 'abierto'))
        .catch(() => {})
    }
    window.addEventListener('ac:sos', f)
    return () => window.removeEventListener('ac:sos', f)
  }, [comuna])
  // Al tocar el aviso de un sismo fuerte: se abre Riesgos, donde está el sismo y qué hacer
  const [trasSismo, setTrasSismo] = useState(false)
  useEffect(() => {
    const ver = () => (setVista('riesgos'), setTrasSismo(true))
    if (new URLSearchParams(location.search).get('ver') === 'sismos') ver()
    window.addEventListener('ac:ver-sismos', ver)
    return () => window.removeEventListener('ac:ver-sismos', ver)
  }, [])
  // «Incendios» en la pantalla de inicio: abre el mapa con los focos de calor y el más cercano seleccionado
  useEffect(() => {
    const ver = (e) => {
      setVista('radar')
      setCapaFocos(true)
      setSismoSel(null)
      setFocoSel(e.detail ?? null)
    }
    window.addEventListener('ac:ver-focos', ver)
    return () => window.removeEventListener('ac:ver-focos', ver)
  }, [])
  // Para pruebas automáticas: simula una orden dicha al botón ZUMI
  useEffect(() => {
    window.__zumiOrden = (t) => {
      const o = entenderOrden(t)
      return o && ejecutarOrdenRef.current(o) ? o.tipo : 'conversar'
    }
  }, [])
  // El motor de funciones del botón ZUMI: hace lo que pediste por voz (ver services/ordenesVoz.js)
  const ejecutarOrden = (o) => {
    const decir = () => o.frase && hablar([o.frase], { prioridad: 'respuesta' }).catch(() => {})
    switch (o.tipo) {
      case 'callar':
        callar()
        return true
      case 'sos':
        if (!comuna) return false
        setSos(o.atrapado ? 'atrapado' : true)
        decir()
        return true
      case 'ruta':
        // abre el buscador de ruta con lo que dijiste ya escrito (tú eliges el resultado correcto)
        setViaje(null)
        setConsultaRuta(o.destino)
        setVista('radar')
        setRutaAbierta(true)
        decir()
        return true
      case 'vista':
        setVista(o.vista)
        if (o.focos) {
          setCapaFocos(true)
          const punto = ubicacion ?? clima.datos?.punto
          let cerca = null
          for (const f of focos.datos?.focos ?? []) {
            const km = punto ? distanciaSismo(punto, f) : Infinity
            if (km <= 50 && (!cerca || km < cerca.km)) cerca = { ...f, km }
          }
          if (cerca) setFocoSel(cerca)
          const total = focos.datos?.focos?.length
          const frase = !focos.datos
            ? 'Estoy revisando los satélites. Aquí verás los focos de calor apenas lleguen.'
            : cerca
              ? `El foco de calor más cercano está a ${Math.max(1, Math.round(cerca.km))} kilómetros${cerca.comuna ? `, en ${cerca.comuna}` : ''}. Puede ser un incendio o una quema. Si ves humo o fuego, llama al 130.`
              : `No veo focos de calor a menos de 50 kilómetros de ti. En todo Chile los satélites vieron ${total} en las últimas 24 horas.`
          hablar([frase], { prioridad: 'respuesta' }).catch(() => {})
          return true
        }
        if (o.sismos) {
          // «¿tembló?» se contesta con el dato, no solo abriendo la pantalla
          const l = riesgos.datos?.sismos ?? []
          const s = l.reduce((a, b) => (new Date(b.hora) > new Date(a?.hora ?? 0) ? b : a), null)
          if (s) {
            const min = Math.max(1, Math.round((Date.now() - new Date(s.hora).getTime()) / 60000))
            const cuando =
              min < 60
                ? `hace ${min} ${min === 1 ? 'minuto' : 'minutos'}`
                : min < 1440
                  ? `hace ${Math.round(min / 60)} ${Math.round(min / 60) === 1 ? 'hora' : 'horas'}`
                  : `hace ${Math.round(min / 1440)} ${Math.round(min / 1440) === 1 ? 'día' : 'días'}`
            const mag = String(Math.round(s.magnitud * 10) / 10).replace('.', ',')
            hablar(
              [
                `El último temblor en Chile fue de ${mag}${s.lugar ? `, ${s.lugar}` : ''}, ${cuando}. Aquí los ves todos en el mapa.`,
              ],
              { prioridad: 'respuesta' },
            ).catch(() => {})
            return true
          }
        }
        decir()
        return true
      case 'alertas':
        setVerAlertas(true)
        decir()
        return true
      case 'viajar':
        window.dispatchEvent(new CustomEvent('ac:viajar'))
        decir()
        return true
      case 'familia':
      case 'funcion':
        setVista('ahora')
        setTimeout(() => abrirFuncion(o.tipo === 'familia' ? 'familia' : o.funcion), 150)
        decir()
        return true
      default:
        return false
    }
  }
  const ejecutarOrdenRef = useRef(ejecutarOrden)
  ejecutarOrdenRef.current = ejecutarOrden
  const [narradoUnaVez, setNarradoUnaVez] = useState(false)
  useEffect(() => {
    // En la página de registro no se abre el reporte encima (taparía la bienvenida).
    if (
      !narradoUnaVez &&
      modoNarrador() &&
      clima.datos &&
      comuna &&
      !new URLSearchParams(location.search).has('registro')
    ) {
      setNarradoUnaVez(true)
      setZumi(true)
    }
  }, [clima.datos, comuna, narradoUnaVez])
  const [baseMapa, setBaseMapaState] = useState(() => leer('mapa:base', 'mapa'))
  const setBaseMapa = (b) => {
    setBaseMapaState(b)
    guardar('mapa:base', b)
  }
  const [modoCalle, setModoCalle] = useState(false)
  const [pedirRios, setPedirRios] = useState(null) // { n, punto, origen }
  const [rios, setRios] = useState(null)
  const [rioEnfocado, setRioEnfocado] = useState(null)
  const verCalle = ({ lat, lng }) => {
    setModoCalle(false)
    window.open(enlaceStreetView(lat, lng), '_blank', 'noopener')
  }

  // Alerta nueva (o que subió de nivel) que esta persona todavía no ha visto: aviso grande y vibración.
  const [, setVistas] = useState(0)
  const principal = alertaPrincipal(alertas.estado?.alertas ?? [])
  // La Temprana Preventiva (aviso informativo, frecuente) va en la banda y ZUMI la cuenta; no tapa la pantalla.
  // Pantalla completa solo desde Amarilla: así el aviso grande nunca se vuelve ruido y se sigue tomando en serio.
  const avisoPendiente = principal && NIVELES[principal.nivel]?.gravedad >= 2 && !yaVista(principal) ? principal : null
  useEffect(() => {
    if (avisoPendiente) vibrar(avisoPendiente.nivel)
  }, [avisoPendiente?.id, avisoPendiente?.nivel]) // eslint-disable-line react-hooks/exhaustive-deps
  const cerrarAviso = (verDetalle) => {
    marcarVista(avisoPendiente)
    setVistas((n) => n + 1)
    if (verDetalle) setVerAlertas(true)
  }
  const [verAlertas, setVerAlertas] = useState(false)
  useEffect(() => {
    const abrir = () => setVerAlertas(true)
    window.addEventListener('ac:abrir-alertas', abrir)
    return () => window.removeEventListener('ac:abrir-alertas', abrir)
  }, [])
  const [seleccionado, setSeleccionado] = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [aviso, setAviso] = useState(null)

  // …/app/?perfil (desde el botón «Entrar con Google» del sitio) abre directo tu cuenta en Ajustes
  const [vista, setVistaState] = useState(() =>
    new URLSearchParams(location.search).has('perfil') ? 'ajustes' : 'ahora',
  ) // al abrir, siempre ZUMI primero
  useEffect(() => {
    import('./services/rastro').then((r) => r.rastro('pantalla', vista)).catch(() => {})
  }, [vista])
  const [mapaMontado, setMapaMontado] = useState(vista === 'radar')
  // Pestañas ya abiertas: se montan la primera vez que se visitan y quedan vivas después.
  const [visitadas, setVisitadas] = useState(() => new Set([vista]))
  useEffect(() => {
    setVisitadas((v) => (v.has(vista) ? v : new Set([...v, vista])))
  }, [vista])
  const [selector, setSelector] = useState(false)
  // Enlace directo a la página de registro: …/alertaclima-chile/?registro
  const [verRegistro, setVerRegistro] = useState(() => new URLSearchParams(location.search).has('registro'))
  const [ubicacion, setUbicacion] = useState(null)
  const [centrarEn, setCentrarEn] = useState(0)
  const [avisoUbicacion, setAvisoUbicacion] = useState(null)

  // Punto de búsqueda de ríos: la localidad de la comuna elegida, o la ubicación de la persona
  // (por defecto, la ubicación solo si está dentro o cerca de la comuna que está mirando).
  const puntoComuna = comuna ? (clima.datos?.punto ?? { lat: comuna.centro[0], lng: comuna.centro[1] }) : null
  // Con la app abierta: si hubo un sismo fuerte cerca hace poco, ZUMI pregunta «¿Estás bien?» (una vez por sismo)
  useEffect(() => {
    if (!puntoComuna) return
    const radio = (m) => (m >= 7.5 ? 1000 : m >= 7 ? 700 : m >= 6.5 ? 450 : m >= 6 ? 300 : m >= 5.5 ? 200 : 120)
    const q = (riesgos.datos?.sismos ?? []).find(
      (x) =>
        x.magnitud >= 5 &&
        Date.now() - new Date(x.hora).getTime() < 30 * 60e3 &&
        distanciaSismo(puntoComuna, x) <= radio(x.magnitud),
    )
    if (!q) return
    // la clave es la hora (en bloques de 2 min), no el id: CSN y USGS publican el mismo sismo con ids distintos
    const clave = `sismo:visto:${Math.round(new Date(q.hora).getTime() / 120e3)}`
    if (leer(clave, false)) return
    guardar(clave, true)
    setTrasSismo(true)
    window.dispatchEvent(new CustomEvent('ac:zumi-momento', { detail: 'sismo' }))
  }, [riesgos.datos, puntoComuna?.lat]) // eslint-disable-line react-hooks/exhaustive-deps
  const ubicacionEnComuna =
    ubicacion &&
    comuna?.bbox &&
    ubicacion.lat >= comuna.bbox[0][0] - 0.05 &&
    ubicacion.lat <= comuna.bbox[1][0] + 0.05 &&
    ubicacion.lng >= comuna.bbox[0][1] - 0.05 &&
    ubicacion.lng <= comuna.bbox[1][1] + 0.05
  const buscarRios = (origen = ubicacionEnComuna ? 'ubicacion' : 'comuna') => {
    const punto = origen === 'ubicacion' && ubicacion ? ubicacion : puntoComuna
    if (!punto) return
    setRioEnfocado(null)
    setCamaraSel(null)
    setSeleccionado(null)
    setVista('radar')
    setPedirRios((p) => ({
      n: (p?.n ?? 0) + 1,
      punto,
      origen: origen === 'ubicacion' && ubicacion ? 'ubicacion' : 'comuna',
    }))
  }

  const setVista = (v) => {
    setVistaState(v)
    guardar('vista', v)
    if (v === 'radar') setMapaMontado(true)
    window.scrollTo(0, 0)
  }
  // «Viaja con ZUMI» desde cualquier pantalla: abre el mapa y despega
  useEffect(() => {
    const f = (e) => abrirViajeRef.current(lugarPorId(e.detail))
    window.addEventListener('ac:viajar', f)
    return () => window.removeEventListener('ac:viajar', f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (vista !== 'radar') setViaje(null)
  }, [vista])

  // La ficha abierta se actualiza si llegan votos nuevos, y se cierra si el reporte se retira.
  const fichaActual = seleccionado ? (rep.reportes.find((r) => r.id === seleccionado.id) ?? null) : null

  const verReporte = (r) => {
    setSeleccionado(r)
    setVista('radar')
  }
  // Llegó desde un aviso vecinal (#reporte=ID): abre esa ficha apenas esté en la lista
  useEffect(() => {
    const m = location.hash.match(/reporte=(\d+)/)
    if (!m) return
    const r = rep.reportes.find((x) => x.id === Number(m[1]))
    if (!r) return
    history.replaceState(null, '', location.pathname + location.search)
    verReporte(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rep.reportes])

  const abrirFormulario = () => cuenta.conCuenta('reportar', abrirFormularioYa)
  const abrirFormularioYa = () => {
    const punto =
      ubicacion ??
      (comuna ? (clima.datos?.punto ?? { lat: comuna.centro[0], lng: comuna.centro[1] }) : { lat: -33.45, lng: -70.66 })
    setFormulario({ punto: { lat: punto.lat, lng: punto.lng }, esGps: Boolean(ubicacion) })
  }

  const enviarReporte = async (datos, foto) => {
    const res = await rep.reportar(datos, foto)
    setFormulario(null)
    if (res.enCola)
      setAviso(
        res.fotoDescartada
          ? 'Sin señal: tu reporte se enviará apenas vuelva la conexión (sin la foto, que no se puede guardar).'
          : 'Sin señal: tu reporte se enviará apenas vuelva la conexión.',
      )
    else {
      setAviso(
        res.errorFoto
          ? `Reporte enviado, pero la foto no se pudo subir: ${res.errorFoto}`
          : 'Reporte enviado. Gracias por avisar a tus vecinos.',
      )
      setSeleccionado(res.reporte)
      setVista('radar')
    }
    setTimeout(() => setAviso(null), 6000)
  }

  const elegirComuna = (nuevo, punto) => {
    setCut(nuevo)
    setSeleccionado(null)
    setRios(null)
    setRioEnfocado(null)
    document.getElementById('vista-ahora')?.scrollTo(0, 0)
    if (punto) setUbicacion(punto)
    setSelector(false)
  }

  const ubicarme = () => {
    setAvisoUbicacion(null)
    if (!navigator.geolocation) return setAvisoUbicacion('Este navegador no permite usar tu ubicación.')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setUbicacion({ lat: coords.latitude, lng: coords.longitude })
        setCentrarEn((n) => n + 1)
        // Con la lista de ríos abierta, se vuelve a buscar desde donde está la persona.
        if (rios)
          setPedirRios((p) => ({
            n: (p?.n ?? 0) + 1,
            punto: { lat: coords.latitude, lng: coords.longitude },
            origen: 'ubicacion',
          }))
      },
      (err) =>
        setAvisoUbicacion(
          err.code === err.PERMISSION_DENIED ? 'No diste permiso de ubicación.' : 'No se pudo obtener tu ubicación.',
        ),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  }

  // Hablar con ZUMI por voz: en la app usa el oído del teléfono; en la web, el del navegador (Chrome, Safari, Edge).
  const puedeLlamarZumi = hayOido()
  const datosZumi = {
    comuna,
    ahora: condicionesActuales(clima.datos?.ahora, obs),
    horas: clima.datos?.horas,
    dias: clima.datos?.dias,
    elevacion: clima.datos?.elevacion ?? null,
    // para que ZUMI se recomiende con datos ciertos (plan, precios, avisos, familia)
    negocio: {
      cobro: plan.cobro,
      plan: plan.plan,
      regaloDias: plan.regalo?.dias ?? null,
      pruebaDias: plan.prueba?.dias ?? null,
      pruebaDisponible: plan.pruebaDisponible,
      conCuenta: Boolean(cuenta.usuario),
      precios: plan.precios,
      avisos: notif.soporte === 'ok' ? Boolean(notif.activas) : null,
      familia: Boolean(leerGrupoFamilia()),
      yaOfrecioHoy: (() => {
        try {
          return localStorage.getItem('zumi:venta-plan') === new Date().toDateString()
        } catch {
          return false
        }
      })(),
    },
    alertas: alertas.estado,
    reportes: rep.reportes,
    sismos: riesgos.datos?.sismos,
    comunidad: comunidad.datos ? resumenParaZumi(comunidadItems, comunidad.datos.tendencias) : null,
  }
  const traje = elegirTraje({ ...datosZumi, hoy: clima.datos?.dias?.[0], vista })

  // La primera vez en la sesión que entras a Mapa, Riesgos, Chat o Ajustes, ZUMI te cuenta qué hay ahí
  // (por iniciativa propia: nunca encima de otra voz). Usa el guion, igual que la portada.
  const guiasDichas = useRef(new Set())
  const datosZumiRef = useRef(datosZumi)
  datosZumiRef.current = datosZumi
  useEffect(() => {
    if (vista === 'ahora' || guiasDichas.current.has(vista)) return
    const t = setTimeout(async () => {
      const { contextoGuion, guiaPestana } = await import('./services/guionZumi')
      const f = guiaPestana(vista, contextoGuion(datosZumiRef.current))
      if (!f) return
      const { hablar } = await import('./services/narrador')
      if (await hablar([f], { prioridad: 'ambiente' })) guiasDichas.current.add(vista)
    }, 1200)
    return () => clearTimeout(t)
  }, [vista])
  // Música de fondo: sigue el clima (y calla si hay alerta oficial)
  const escenaMusica = clima.datos ? escenaDeZumi(datosZumi) : null
  const vientoFuerte = Math.max(datosZumi.ahora?.viento ?? 0, (datosZumi.ahora?.rafagas ?? 0) * 0.7) >= 40
  const ambienteMusica = !escenaMusica
    ? null
    : escenaMusica === 'alerta'
      ? 'alerta'
      : escenaMusica === 'lluvia'
        ? 'lluvia'
        : vientoFuerte
          ? 'viento'
          : escenaMusica === 'noche'
            ? 'noche'
            : /nubl|cubierto|niebla|neblina/i.test(datosZumi.ahora?.texto ?? '')
              ? 'nublado'
              : 'despejado'
  useEffect(() => {
    if (ambienteMusica) fijarAmbiente(ambienteMusica)
  }, [ambienteMusica])
  const ultimoDato = [clima.datos?.obtenido, radar.ultimaCarga].filter(Boolean).sort((a, b) => b - a)[0]

  // Se entra con cuenta (Google; Apple en iPhone) o mirando primero sin cuenta. Hasta elegir, solo se ve el portón.
  if (cuenta.porton) {
    return (
      <Porton cuenta={cuenta} estado={cuenta.porton} onReintentar={cuenta.reintentar} invitacion={invitacionFamilia} />
    )
  }

  return (
    <div className="con-cosmos relative isolate flex h-full flex-col">
      <Cosmos vista={vista} ahora={clima.datos?.ahora} />
      {!enLinea && (
        <div role="status" className="safe-top bg-senal px-4 py-2 text-[15px] font-bold text-sobre-senal">
          Sin conexión{ultimoDato ? ` — datos de las ${hhmm(ultimoDato)}` : ' — aún no hay datos guardados'}
        </div>
      )}

      <BandaEstado
        comuna={comuna}
        estado={alertas.estado}
        ahora={condicionesActuales(clima.datos?.ahora, obs)}
        onCambiar={() => setSelector(true)}
        onVerAlertas={() => setVerAlertas(true)}
        onSOS={comuna ? () => setSos(true) : null}
        letra={letra}
        setLetra={setLetra}
      />

      <main className="relative z-[1] min-h-0 flex-1">
        <h1 className="sr-only">ZUMI{comuna ? ` · ${comuna.nombre}` : ''}</h1>
        {/* Ahora */}
        {vista === 'ahora' && (
          <TirarParaActualizar
            idContenedor="vista-ahora"
            onActualizar={() =>
              Promise.allSettled([clima.recargar(), alertas.recargar?.(), rep.recargar?.(), riesgos.recargar?.()])
            }
          />
        )}
        <div id="vista-ahora" hidden={vista !== 'ahora'} className="h-full overflow-y-auto overscroll-contain">
          <div className="escala-letra mx-auto max-w-xl">
            {comuna && (
              <VistaAhora
                alertas={alertas.estado}
                onIr={setVista}
                clima={clima}
                focos={focos.datos?.focos ?? null}
                sismos={riesgos.datos?.sismos}
                reportesLista={rep.reportes}
                comuna={comuna}
                nombre={cuenta.usuario?.nombre}
                enLinea={enLinea}
                obs={obs}
                resumen={
                  <Resumen
                    alertas={alertas.estado}
                    ahora={condicionesActuales(clima.datos?.ahora, obs)}
                    horas={clima.datos?.horas}
                    reportes={rep.reportes}
                    reportesDisponibles={rep.disponible}
                    comuna={comuna}
                    nombre={cuenta.usuario?.nombre}
                    onVerAlertas={() => setVerAlertas(true)}
                    onVerMapa={() => setVista('radar')}
                    onIr={(id) => {
                      setVista('riesgos')
                      setTimeout(() => irASeccion(id === 't-horas' ? 'a-horas' : id), 250)
                    }}
                  />
                }
                invitacion={<InvitacionNotificaciones notif={notif} comuna={comuna} />}
                emergencia={
                  (NIVELES[(alertas.estado?.alertas && alertaPrincipal(alertas.estado.alertas))?.nivel]?.gravedad ??
                    0) >= 2 ||
                  (riesgos.datos?.sismos ?? []).some(
                    (q) => q.magnitud >= 6 && Date.now() - new Date(q.hora).getTime() < 6 * 3600e3,
                  )
                }
                zumi={({ hoy, cargando = false }) => (
                  <EscenarioZumi
                    datos={{ ...datosZumi, nombre: cuenta.usuario?.nombre }}
                    hoy={hoy}
                    cargando={cargando}
                    puedeLlamar={puedeLlamarZumi}
                    conCuenta={cuenta.estado === 'con-sesion'}
                    onLlamar={() => {
                      setZumi({ modo: 'llamada' })
                      import('./services/metricas').then((m) => m.evento('llamada')).catch(() => {})
                    }}
                    onEscuchar={() => setZumi(true)}
                    onPreguntar={(pregunta, porVoz, contexto) =>
                      setZumi({ pregunta, porVoz: Boolean(porVoz), contexto: contexto ?? null })
                    }
                    onPelicula={(id) => setZumi(id)}
                  />
                )}
                familia={
                  <>
                    <GPSFamiliar
                      invitacion={invitacionFamilia}
                      onInvitacionUsada={() => setInvitacionFamilia(null)}
                      onVerMapa={(m) => {
                        setVista('radar')
                        setEnfocarMapa({ lat: m.lat, lng: m.lng, zoom: 16, t: Date.now() })
                      }}
                    />
                    {/* Opción aparte y escondida: no compite con lo principal (invitar a la familia) */}
                    <details className="mt-3 rounded-[22px] border border-linea px-4 py-3">
                      <summary className="cursor-pointer text-[15.5px] font-semibold">
                        ¿Algún familiar no usa la app? Te aviso de alertas donde vive
                      </summary>
                      <div className="pt-3">
                        <Suspense fallback={null}>
                          <MiFamilia limite={plan.limites.familiares} onLimite={() => setPlanes('familia')} />
                        </Suspense>
                      </div>
                    </details>
                  </>
                }
                reportes={
                  rep.disponible ? <ListaReportes datos={rep} onVer={verReporte} onReportar={abrirFormulario} /> : null
                }
                camaras={
                  <Suspense fallback={null}>
                    <CamarasCercanas
                      datos={camaras}
                      comuna={comuna}
                      onAbrir={setCamaraVisor}
                      totalChile={camarasChile.total ? camarasChile.total + CAMARAS_OBSERVATORIOS.length : 0}
                      onVerMapa={() => setVista('radar')}
                    />
                  </Suspense>
                }
                onVerRios={() => buscarRios()}
              />
            )}
          </div>
        </div>

        {/* Radar: el mapa se queda montado al cambiar de pestaña para no recargarlo */}
        <div hidden={vista !== 'radar'} className="absolute inset-0">
          {mapaMontado && (
            <Resguardo mensaje="El mapa tuvo un problema.">
              <Suspense fallback={<div className="grid h-full place-items-center text-texto-2">Cargando mapa…</div>}>
                <Mapa
                  comuna={comuna}
                  cuadros={radar.cuadros}
                  indice={radar.indice}
                  ubicacion={ubicacion}
                  centrarEn={centrarEn}
                  visible={vista === 'radar'}
                  reportes={rep.reportes}
                  seleccionado={fichaActual}
                  onSeleccionar={(r) => {
                    setCamaraSel(null)
                    setSeleccionado(r)
                  }}
                  camaras={camarasMapa}
                  onCamara={(c) => {
                    setSeleccionado(null)
                    setCamaraSel(c)
                  }}
                  base={baseMapa}
                  modoCalle={modoCalle}
                  onCalle={verCalle}
                  pedirRios={pedirRios}
                  onRios={(r) =>
                    setRios({
                      ...r,
                      origen: pedirRios?.origen,
                      comuna: comuna?.nombre,
                      hayUbicacion: Boolean(ubicacion),
                    })
                  }
                  rioEnfocado={rioEnfocado}
                  sismos={capaSismos ? riesgos.datos?.sismos : null}
                  focos={capaFocos ? (focos.datos?.focos ?? []) : null}
                  onFoco={(f) => (setFocoSel(f), setSismoSel(null))}
                  evacuacion={evac?.estado === 'listo' ? evac.datos : null}
                  verCamaras={capaCamaras}
                  volcanes={capaVolcanes ? volcanesNivel : null}
                  onVolcan={(v) => {
                    setSeleccionado(null)
                    setCamaraSel(null)
                    setSismoSel(null)
                    setVolcan3d(null)
                    setVolcanSel(v)
                  }}
                  vuelo3d={viaje ? null : volcan3d}
                  onSismo={(q) => {
                    setSeleccionado(null)
                    setCamaraSel(null)
                    setVolcanSel(null)
                    setSismoSel(q)
                  }}
                  enfocar={enfocarMapa}
                  nubes={capaNubes}
                  relieve3d={relieve3d}
                  lugares={lugaresMapa}
                  onLugar={(l) => abrirViaje(lugarPorId(l.id))}
                  viaje={viaje}
                  familia={
                    posSeguido && seguido
                      ? [
                          ...familiaMapa,
                          {
                            id: `vivo-${seguido.grupo}`,
                            nombre: posSeguido.nombre || seguido.de || 'En vivo',
                            lat: posSeguido.lat,
                            lng: posSeguido.lng,
                            t: posSeguido.t,
                            precision: posSeguido.precision,
                          },
                        ]
                      : familiaMapa
                  }
                  ruta={rutaMapa}
                  seguir={navPos}
                />
              </Suspense>
            </Resguardo>
          )}
          {calle && (
            <Suspense fallback={null}>
              <VistaCalle punto={calle} onCerrar={() => setCalle(null)} />
            </Suspense>
          )}
          {paseo && (
            <Suspense fallback={null}>
              <PaseoZumi lugar={paseo === true ? undefined : paseo} comuna={comuna} onCerrar={() => setPaseo(null)} />
            </Suspense>
          )}
          {cuidar && (
            <Suspense fallback={null}>
              <CiudadZumi onCerrar={() => setCuidar(false)} />
            </Suspense>
          )}
          {cine && (
            <Suspense fallback={null}>
              <ViajeCine
                lugar={cine.lugar}
                token={cine.token}
                onCambiar={(l) => setCine((c) => ({ ...c, lugar: l }))}
                onCerrar={() => setCine(null)}
                onFalla={() => {
                  setVista('radar')
                  setViaje(cine.lugar)
                  setCine(null)
                }}
              />
            </Suspense>
          )}
          {viaje && (
            <Suspense fallback={null}>
              <ViajeZumi lugar={viaje} onCambiar={setViaje} onCerrar={() => setViaje(null)} />
            </Suspense>
          )}
          {rutaAbierta && vista === 'radar' && (
            <Suspense fallback={null}>
              <RutaZumi
                destinoInicial={typeof rutaAbierta === 'object' ? rutaAbierta : null}
                consultaInicial={consultaRuta}
                origen={
                  ubicacion
                    ? { lat: ubicacion.lat, lng: ubicacion.lng, nombre: 'Tu ubicación' }
                    : {
                        lat: clima.datos?.punto?.lat ?? comuna?.centro?.[0],
                        lng: clima.datos?.punto?.lng ?? comuna?.centro?.[1],
                        nombre: comuna?.nombre,
                      }
                }
                onRuta={setRutaMapa}
                onSeguir={setNavPos}
                onCerrar={() => {
                  setRutaAbierta(false)
                  setConsultaRuta('')
                  setRutaMapa(null)
                }}
              />
            </Suspense>
          )}
          {seguido && vista === 'radar' && !rutaAbierta && (
            <Seguimiento
              seguido={seguido}
              miPos={ubicacion}
              onPosicion={(p) => {
                setPosSeguido(p)
                if (!posSeguido) setEnfocarMapa({ lat: p.lat, lng: p.lng, zoom: 15, t: Date.now() })
              }}
              onRuta={(destino) => (setViaje(null), setRutaAbierta(destino))}
              onCerrar={() => (setSeguido(null), setPosSeguido(null))}
            />
          )}
          {hojaUbicacion && (
            <EnviarUbicacion nombre={cuenta.usuario?.nombre ?? ''} onCerrar={() => setHojaUbicacion(false)} />
          )}
          {!navPos && !viaje && (
            <Suspense fallback={null}>
              <ControlesMapa
                onEnviarUbicacion={() => setHojaUbicacion(true)}
                relieve3d={relieve3d}
                onRelieve3d={(v) => {
                  guardar('mapa:3d', v)
                  setRelieve3d(v)
                }}
                onViajar={viaje || rutaMapa ? null : (id) => abrirViaje(lugarPorId(id))}
                onRuta={viaje || rutaAbierta ? null : () => (setViaje(null), setRutaAbierta(true))}
                base={baseMapa}
                onBase={setBaseMapa}
                modoCalle={modoCalle}
                onModoCalle={setModoCalle}
                onRios={rios ? () => setRios(null) : () => buscarRios()}
                riosActivo={Boolean(rios)}
                focosActivo={capaFocos}
                nFocos={focos.datos?.focos?.length}
                onFocos={() => {
                  setCapaFocos(!capaFocos)
                  setFocoSel(null)
                }}
                sismosActivo={capaSismos}
                onSismos={() => {
                  setCapaSismos(!capaSismos)
                  setSismoSel(null)
                }}
                camarasActivo={capaCamaras}
                onCamaras={() => {
                  guardar('mapa:camaras', !capaCamaras)
                  setCapaCamaras(!capaCamaras)
                  setCamaraSel(null)
                }}
                volcanesActivo={capaVolcanes}
                onVolcanes={() => {
                  setCapaVolcanes(!capaVolcanes)
                  setVolcanSel(null)
                }}
                nubesActivo={capaNubes}
                onNubes={() => {
                  guardar('mapa:nubes', !capaNubes)
                  setCapaNubes(!capaNubes)
                }}
                evacActivo={Boolean(evac)}
                onEvac={() => {
                  if (evac) return setEvac(null)
                  const p =
                    ubicacion ??
                    clima.datos?.punto ??
                    (comuna ? { lat: comuna.centro[0], lng: comuna.centro[1] } : null)
                  if (!p) return
                  setRios(null)
                  setEvac({ estado: 'cargando' })
                  obtenerEvacuacion(p)
                    .then((datos) => setEvac((e) => (e ? { estado: 'listo', datos, punto: p } : e)))
                    .catch((err) => setEvac((e) => (e ? { estado: 'error', error: err.message } : e)))
                }}
              />
            </Suspense>
          )}
          {!viaje && (
            <button
              type="button"
              onClick={ubicarme}
              aria-label="Centrar el mapa en mi ubicación"
              className="absolute top-3 right-3 z-[500] grid size-12 place-items-center rounded-full bg-white text-black shadow-[0_10px_30px_rgba(0,0,0,.35)] active:scale-95"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="12" r="6.5" />
                  <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </g>
                <circle cx="12" cy="12" r="2.4" fill="currentColor" />
              </svg>
            </button>
          )}
          {rep.disponible && !viaje && (
            <button
              type="button"
              onClick={abrirFormulario}
              aria-label="Reportar un problema en el mapa"
              className="absolute right-3 bottom-[9.75rem] z-[500] flex size-14 flex-col items-center justify-center rounded-full bg-senal text-sobre-senal shadow-[0_10px_30px_rgba(0,0,0,.35)] active:scale-95"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 3v14M3 10h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <span className="text-[9.5px] leading-none font-black" aria-hidden="true">
                Avisar
              </span>
            </button>
          )}
          <div className="panel-mapa-inferior pointer-events-none absolute inset-x-0 bottom-0 z-[500] p-3">
            <div className="pointer-events-auto mx-auto max-w-xl space-y-2">
              {avisoUbicacion && (
                <p role="alert" className="rounded-lg border-2 border-borde bg-superficie px-3 py-2 text-[15px]">
                  {avisoUbicacion}
                </p>
              )}
              <Suspense fallback={null}>
                {evac ? (
                  <PanelEvacuacion
                    evac={evac}
                    punto={evac.punto ?? ubicacion}
                    comuna={comuna?.nombre}
                    onCerrar={() => setEvac(null)}
                  />
                ) : rios ? (
                  <PanelRios
                    rios={rios}
                    enfocado={rioEnfocado}
                    onEnfocar={setRioEnfocado}
                    onOrigen={buscarRios}
                    onCerrar={() => {
                      setRios(null)
                      setRioEnfocado(null)
                    }}
                  />
                ) : focoSel ? (
                  <Suspense fallback={null}>
                    <FichaFoco
                      foco={focoSel}
                      punto={ubicacion ?? clima.datos?.punto}
                      onCerrar={() => setFocoSel(null)}
                    />
                  </Suspense>
                ) : sismoSel ? (
                  <FichaSismo
                    sismo={sismoSel}
                    punto={ubicacion ?? clima.datos?.punto}
                    enMapa
                    comuna={comuna}
                    onCerrar={() => setSismoSel(null)}
                  />
                ) : volcanSel ? (
                  <FichaVolcan
                    volcan={volcanSel}
                    punto={ubicacion ?? clima.datos?.punto}
                    en3d={Boolean(volcan3d)}
                    onVer3D={() => setVolcan3d(volcan3d ? null : { id: `volcan-${volcanSel.nombre}`, lng: volcanSel.lng, lat: volcanSel.lat, zoom: 11.4, rumbo: 20 })}
                    onCerrar={() => (setVolcan3d(null), setVolcanSel(null))}
                  />
                ) : camaraSel ? (
                  <FichaCamara camara={camaraSel} onCerrar={() => setCamaraSel(null)} onAbrir={setCamaraVisor} />
                ) : fichaActual ? (
                  <DetalleReporte
                    key={fichaActual.id}
                    reporte={fichaActual}
                    onVotar={(id, voto) =>
                      cuenta.activa && !cuenta.token
                        ? (cuenta.pedir('votar'), Promise.resolve(null))
                        : rep.votar(id, voto)
                    }
                    onCerrar={() => setSeleccionado(null)}
                  />
                ) : viaje ? null : (
                  <ControlRadar radar={radar} ahorro={ahorro.activo} enLinea={enLinea} />
                )}
              </Suspense>
            </div>
          </div>
        </div>

        {/* Riesgos: sismos, tsunamis y volcanes */}
        <div hidden={vista !== 'riesgos'} className="h-full overflow-y-auto overscroll-contain">
          <div className="escala-letra mx-auto max-w-xl">
            {visitadas.has('riesgos') && (
              <Suspense fallback={<Cargando />}>
                <VistaRiesgos
                  alertas={alertas.estado}
                  onVerAlertas={() => setVerAlertas(true)}
                  informes={
                    <InformesClima
                      clima={clima}
                      obs={obs}
                      sismos={riesgos.datos?.sismos}
                      reportesLista={rep.reportes}
                      enLinea={enLinea}
                      comuna={comuna}
                      onVerRios={() => buscarRios()}
                    />
                  }
                  riesgos={riesgos}
                  comuna={comuna}
                  punto={clima.datos?.punto ?? (comuna ? { lat: comuna.centro[0], lng: comuna.centro[1] } : null)}
                  onVerMapa={() => {
                    setCapaSismos(true)
                    setVista('radar')
                  }}
                  onVerSismo={(q) => {
                    setCapaSismos(true)
                    setSeleccionado(null)
                    setCamaraSel(null)
                    setVolcanSel(null)
                    setSismoSel(q)
                    setEnfocarMapa({ lat: q.lat, lng: q.lng, t: Date.now() })
                    setVista('radar')
                  }}
                  onVerVolcanes={() => {
                    setCapaVolcanes(true)
                    setVista('radar')
                  }}
                  comunidad={comunidad}
                  comunidadItems={comunidadItems}
                  volcanesNivel={volcanesNivel}
                />
              </Suspense>
            )}
          </div>
        </div>

        {/* Chat de la comuna */}
        <div hidden={vista !== 'chat'} className="h-full">
          <div className="mx-auto h-full max-w-xl">
            {visitadas.has('chat') && (
              <Suspense fallback={<Cargando />}>
                <VistaChat cuenta={cuenta} comuna={comuna} enLinea={enLinea} visible={vista === 'chat'} />
              </Suspense>
            )}
          </div>
        </div>

        {/* Ajustes */}
        <div hidden={vista !== 'ajustes'} className="h-full overflow-y-auto overscroll-contain">
          {visitadas.has('ajustes') && (
            <Suspense fallback={<Cargando />}>
              <div className="escala-letra">
                <Ajustes
                  tema={tema}
                  setTema={setTema}
                  letra={letra}
                  setLetra={setLetra}
                  ahorro={ahorro}
                  notif={notif}
                  comuna={comuna}
                  cuenta={cuenta}
                  plan={plan}
                  onPlanes={() => setPlanes('general')}
                />
              </div>
            </Suspense>
          )}
        </div>
      </main>

      <Navegacion
        vista={vista}
        onCambiar={(v) => {
          // Tocar a ZUMI estando con él: te recuerda que lo mantengas apretado para hablarle
          if (v === 'ahora' && vista === 'ahora') window.dispatchEvent(new CustomEvent('ac:zumi-pista'))
          else setVista(v)
        }}
        onVoz={(texto) => {
          // Le hablaste manteniendo apretado. Si es una orden («llévame a…», «¿tembló?», «SOS»), la app la
          // hace y ZUMI lo confirma con su voz; si no, ZUMI te responde en su portada.
          const o = entenderOrden(texto)
          if (o && ejecutarOrden(o)) return
          setVista('ahora')
          setTimeout(() => window.dispatchEvent(new CustomEvent('ac:voz-zumi', { detail: { texto } })), 120)
        }}
      />

      {cuenta.puerta && cuenta.clientId && (
        <Suspense fallback={null}>
          <PuertaCuenta cuenta={cuenta} />
        </Suspense>
      )}

      {planes && (
        <Suspense fallback={null}>
          <Planes
            abierto
            motivo={planes}
            plan={plan}
            cuenta={{
              ...cuenta,
              pedir: (motivo) => {
                setReabrirPlanes(planes)
                setPlanes(null)
                cuenta.pedir(motivo)
              },
            }}
            onCerrar={() => setPlanes(null)}
          />
        </Suspense>
      )}
      {trasSismo && !sos && (
        <Suspense fallback={null}>
          <TrasSismo
            comuna={comuna}
            sismo={(riesgos.datos?.sismos ?? [])
              .filter((q) => q.magnitud >= 5)
              .reduce((a, b) => (new Date(b.hora) > new Date(a?.hora ?? 0) ? b : a), null)}
            onCerrar={() => setTrasSismo(false)}
            onSOS={() => (setTrasSismo(false), comuna && setSos(true))}
          />
        </Suspense>
      )}
      {sos && (
        <Suspense fallback={null}>
          <PantallaSOS nombre={cuenta.usuario?.nombre} atrapado={sos === 'atrapado'} onCerrar={() => setSos(false)} />
        </Suspense>
      )}
      {comuna &&
        vista !== 'chat' &&
        vista !== 'ahora' &&
        !zumi &&
        !avisoPendiente &&
        !(
          vista === 'radar' &&
          (viaje || evac || rios || fichaActual || camaraSel || sismoSel || volcanSel || focoSel)
        ) && <BotonZumi traje={traje} onAbrir={() => setZumi(true)} />}
      {zumi && comuna && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[1150] grid place-items-center bg-[#050a18] text-white/80">
              Llamando a ZUMI…
            </div>
          }
        >
          <EstudioZumi
            nombreCuenta={cuenta.usuario?.nombre?.split(' ')[0]}
            conCuenta={cuenta.estado === 'con-sesion'}
            traje={traje}
            onCerrar={() => setZumi(false)}
            peliculaInicial={typeof zumi === 'string' ? zumi : null}
            inicio={typeof zumi === 'object' ? zumi : null}
            datos={datosZumi}
          />
        </Suspense>
      )}

      {camaraVisor && (
        <Suspense fallback={null}>
          <VisorCamara camara={camaraVisor} onCerrar={() => setCamaraVisor(null)} />
        </Suspense>
      )}

      {aviso && (
        <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-[1100] flex justify-center px-4">
          <p className="max-w-md rounded-xl border-2 border-sobre-senal bg-senal px-4 py-3 text-[16px] font-bold text-sobre-senal shadow-lg">
            {aviso}
          </p>
        </div>
      )}

      {formulario && (
        <Suspense fallback={null}>
          <FormReporte inicio={formulario} onEnviar={enviarReporte} onCerrar={() => setFormulario(null)} />
        </Suspense>
      )}

      {avisoPendiente && comuna && !verAlertas && (
        <AvisoAlerta
          alerta={avisoPendiente}
          comuna={comuna}
          nombre={cuenta.usuario?.nombre?.split(' ')[0]}
          onVerDetalle={() => cerrarAviso(true)}
          onEntendido={() => cerrarAviso(false)}
        />
      )}

      {verAlertas && comuna && (
        <Suspense fallback={null}>
          <DetalleAlertas comuna={comuna} estado={alertas.estado} onCerrar={() => setVerAlertas(false)} />
        </Suspense>
      )}

      {(!cut || verRegistro || primerosPasos) && !selector && (
        <Suspense fallback={null}>
          <Bienvenida
            cuenta={cuenta}
            comunaActual={comuna}
            onTerminar={() => {
              guardar('primeros-pasos', true)
              setPrimerosPasos(false)
            }}
            onElegir={(c, p) => {
              setVerRegistro(false)
              history.replaceState(null, '', location.pathname)
              elegirComuna(c, p)
            }}
            onBuscar={() => {
              setVerRegistro(false)
              history.replaceState(null, '', location.pathname)
              setSelector(true)
            }}
          />
        </Suspense>
      )}
      {selector && (
        <Suspense fallback={null}>
          <SelectorComuna actual={comuna} onElegir={elegirComuna} onCerrar={() => setSelector(false)} />
        </Suspense>
      )}
    </div>
  )
}
