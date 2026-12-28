import { useEffect, useState } from 'react'
import { leerMemoria, olvidar, olvidarTodo } from '../services/zumiMemoria'
import { activarCalma, activarMusica, alCambiarMusica, calmaActiva } from '../services/musica'
import { esNativa } from '../services/nativo'
import { useInstalar } from '../hooks/useInstalar'
import { AjustesNotificaciones } from './Notificaciones'
import BotonGoogle from './BotonGoogle'
import ConsejosCorreo from './ConsejosCorreo'
import { setVibrarActivado, vibracionSoportada, vibrar, vibrarActivado } from '../services/aviso'
import { hablar } from '../services/narrador'
import { mensajeAmable } from '../services/errores'

function AjusteVibracion() {
  const [activo, setActivo] = useState(vibrarActivado)
  const soportada = vibracionSoportada()
  const cambiar = (v) => {
    setActivo(v)
    setVibrarActivado(v)
  }
  return (
    <>
      <p className="mb-2 text-[16px]">
        Cuando llega una alerta oficial nueva o sube de nivel, la app muestra un aviso a pantalla completa
        {soportada ? ' y hace vibrar el teléfono.' : '.'}
      </p>
      {soportada ? (
        <>
          <Opciones
            nombre="Vibrar con alertas"
            valor={activo}
            onCambiar={cambiar}
            opciones={[
              { valor: true, etiqueta: 'Vibrar' },
              { valor: false, etiqueta: 'No vibrar' },
            ]}
          />
          <button
            type="button"
            onClick={() => vibrar('roja')}
            disabled={!activo}
            className="mt-2 min-h-12 w-full rounded-xl bg-superficie-2 text-[16px] font-bold disabled:opacity-50"
          >
            Probar vibración
          </button>
        </>
      ) : (
        <p className="text-[15px] text-texto-2">Este teléfono o navegador no permite que una página web lo haga vibrar (por ejemplo, el iPhone).</p>
      )}
      <p className="mt-2 text-[14px] text-texto-2">
        Con la app cerrada, el aviso llega como notificación (actívalas arriba).
      </p>
    </>
  )
}

function VozDeZumi() {
  return (
    <Seccion titulo="Voz de ZUMI">
      <p className="text-[15px] text-texto-2">
        ZUMI tiene una sola voz, la misma en el reporte, en las películas y cuando conversas con él. Necesita internet: sin
        conexión, ZUMI te muestra lo que dice en pantalla.
      </p>
      <button
        type="button"
        onClick={() => hablar(['¡Hola! Soy ZUMI. Así suena mi voz cuando te cuento el clima.'], { silencio: false })}
        className="mt-2 min-h-12 rounded-full border-2 border-borde px-4 text-[16px] font-bold"
      >
        Escuchar una prueba
      </button>
    </Seccion>
  )
}

function MusicaDeFondo() {
  const [on, setOn] = useState(false)
  const [calma, setCalma] = useState(calmaActiva())
  useEffect(() => alCambiarMusica((v) => (setOn(v), setCalma(calmaActiva()))), [])
  return (
    <Seccion titulo="Música de fondo">
      <label className="flex min-h-12 items-center justify-between gap-3">
        <span className="text-[16px]">
          La banda sonora de ZUMI: su tema cambia con el clima (sol, nubes, lluvia, viento, noche). Baja sola cuando ZUMI habla y se calla si hay una alerta.
        </span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => activarMusica(e.target.checked)} className="size-6 shrink-0 accent-emerald-500" />
      </label>
      <label className="mt-2 flex min-h-12 items-center justify-between gap-3 border-t border-linea pt-2">
        <span className="text-[16px]">
          Modo calma: música muy lenta con un pulso suave, para relajarte un rato. Se oye mejor con audífonos.
          <span className="mt-0.5 block text-[13px] text-texto-2">Es para descansar, no un tratamiento. Mientras ZUMI te guía en una ruta no suena: al volante hay que ir despierto.</span>
        </span>
        <input type="checkbox" role="switch" checked={on && calma} onChange={(e) => (activarCalma(e.target.checked), setCalma(e.target.checked))} className="size-6 shrink-0 accent-emerald-500" />
      </label>
    </Seccion>
  )
}

function MemoriaDeZumi() {
  const [m, setM] = useState(leerMemoria)
  useEffect(() => {
    const f = () => setM(leerMemoria())
    window.addEventListener('ac:zumi-memoria', f)
    return () => window.removeEventListener('ac:zumi-memoria', f)
  }, [])
  return (
    <Seccion titulo="Lo que ZUMI recuerda de ti">
      <p className="text-[15px] text-texto-2">
        ZUMI aprende de lo que le cuentas para acompañarte mejor. Lo guarda solo en este teléfono y puedes borrarlo cuando quieras.
      </p>
      {m.hechos.length ? (
        <ul className="mt-2 space-y-1.5">
          {m.hechos.map((h, i) => (
            <li key={`${h.fecha}-${i}`} className="flex items-center gap-2 rounded-2xl bg-superficie-2 px-3 py-2 text-[16px]">
              <span className="flex-1">{h.texto}</span>
              <button type="button" onClick={() => olvidar(i)} aria-label={`Olvidar: ${h.texto}`} className="grid size-10 shrink-0 place-items-center rounded-full text-texto-2 active:scale-95">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-2xl bg-superficie-2 px-3 py-2 text-[15px]">Todavía nada. Cuéntale tu nombre, si tienes mascota o qué te gusta hacer.</p>
      )}
      {(m.hechos.length > 0 || m.temas.length > 0) && (
        <button type="button" onClick={olvidarTodo} className="mt-2 min-h-12 rounded-full border-2 border-borde px-4 text-[16px] font-bold">
          Que ZUMI olvide todo
        </button>
      )}
    </Seccion>
  )
}

function Seccion({ titulo, children }) {
  return (
    <section className="border-b-2 border-borde px-4 py-4">
      <h3 className="mb-2 text-[19px] font-bold">{titulo}</h3>
      {children}
    </section>
  )
}

function Opciones({ nombre, valor, opciones, onCambiar }) {
  return (
    <div role="radiogroup" aria-label={nombre} className="grid grid-flow-col gap-2">
      {opciones.map((o) => {
        const activo = o.valor === valor
        return (
          <button
            key={String(o.valor)}
            type="button"
            role="radio"
            aria-checked={activo}
            onClick={() => onCambiar(o.valor)}
            className={`min-h-12 rounded-lg border-2 px-2 text-[16px] font-bold ${
              activo ? 'border-senal bg-senal text-sobre-senal' : 'border-borde bg-superficie text-texto'
            }`}
          >
            {o.etiqueta}
          </button>
        )
      })}
    </div>
  )
}

function TuCuenta({ cuenta }) {
  const [confirmar, setConfirmar] = useState(false)
  const [error, setError] = useState(null)
  if (cuenta.estado === 'sin-sesion')
    return (
      <>
        <p className="mb-3 text-[16px]">Entra con Google para chatear con tus vecinos, reportar y recibir avisos. El clima y las alertas no lo necesitan.</p>
        <BotonGoogle clientId={cuenta.clientId} />
      </>
    )
  const u = cuenta.usuario
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        {u.foto ? (
          <img src={u.foto} alt="" referrerPolicy="no-referrer" className="size-12 rounded-full bg-superficie-2 object-cover" />
        ) : (
          <span className="grid size-12 place-items-center rounded-full bg-senal font-bold text-sobre-senal">{u.nombre[0]}</span>
        )}
        <div className="min-w-0">
          <p className="truncate text-[18px] font-bold">{u.nombre}</p>
          <p className="text-[14px] text-texto-2">Así te ven los demás en el chat.</p>
                  <Cumple />
        </div>
      </div>
      <ConsejosCorreo />
      <button type="button" onClick={cuenta.salir} className="min-h-12 w-full rounded-xl bg-superficie-2 text-[16px] font-bold">
        Cerrar sesión
      </button>
      {!confirmar ? (
        <button type="button" onClick={() => setConfirmar(true)} className="min-h-11 w-full text-[15px] font-bold text-peligro underline">
          Borrar mi cuenta
        </button>
      ) : (
        <div className="rounded-xl border-2 border-peligro p-3">
          <p className="text-[15px]">Se borrarán tu cuenta y todos tus mensajes del chat. No se puede deshacer.</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  await cuenta.borrar()
                } catch (e) {
                  setError(mensajeAmable(e, 'No se pudo'))
                }
              }}
              className="min-h-11 flex-1 rounded-lg bg-peligro font-bold text-white"
            >
              Sí, borrar
            </button>
            <button type="button" onClick={() => setConfirmar(false)} className="min-h-11 flex-1 rounded-lg bg-superficie-2 font-bold">
              Cancelar
            </button>
          </div>
          {error && <p className="mt-2 text-[14px] font-bold text-peligro">{error}</p>}
        </div>
      )}
    </div>
  )
}

/** Mi cumpleaños (solo día y mes, guardado en este teléfono): ZUMI te saluda ese día. */
function Cumple() {
  const [v, setV] = useState(() => {
    try {
      return localStorage.getItem('ac:cumple') ?? ''
    } catch {
      return ''
    }
  })
  const [dia, mes] = v ? v.split('-') : ['', '']
  const fijar = (d, m) => {
    const nuevo = d && m ? `${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}` : ''
    setV(nuevo)
    try {
      if (nuevo) localStorage.setItem('ac:cumple', nuevo)
      else localStorage.removeItem('ac:cumple')
    } catch {
      /* sin almacenamiento */
    }
  }
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-[15px]">🎂 Mi cumpleaños</span>
      <select value={dia} onChange={(e) => fijar(e.target.value, mes)} aria-label="Día" className="min-h-11 rounded-xl border border-linea bg-superficie px-2 text-[16px]">
        <option value="">Día</option>
        {Array.from({ length: 31 }, (_, i) => (
          <option key={i + 1} value={String(i + 1).padStart(2, '0')}>
            {i + 1}
          </option>
        ))}
      </select>
      <select value={mes} onChange={(e) => fijar(dia || '01', e.target.value)} aria-label="Mes" className="min-h-11 rounded-xl border border-linea bg-superficie px-2 text-[16px]">
        <option value="">Mes</option>
        {MESES.map((m, i) => (
          <option key={m} value={String(i + 1).padStart(2, '0')}>
            {m}
          </option>
        ))}
      </select>
      {v && (
        <button type="button" onClick={() => fijar('', '')} className="min-h-11 text-[14px] text-texto-2 underline">
          Quitar
        </button>
      )}
      <span className="w-full text-[13px] text-texto-2">Solo se guarda en este teléfono. Ese día ZUMI te saluda distinto.</span>
    </div>
  )
}

export default function Ajustes({ tema, setTema, letra, setLetra, ahorro, notif, comuna, cuenta, plan, onPlanes }) {
  const { instalada, puedeInstalar, esIOS, instalar } = useInstalar()

  return (
    <div className="mx-auto max-w-xl">
      <h2 className="sr-only">Ajustes</h2>
      {plan?.cobro && (
        <Seccion titulo="Tu plan">
          <button type="button" onClick={onPlanes} className="flex w-full items-center gap-3 rounded-2xl bg-superficie-2 p-3 text-left">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-senal/20 text-[24px]" aria-hidden="true">
              {plan.pago ? '💛' : '🎁'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[18px] font-bold">{plan.prueba ? `Probando ${plan.plan === 'zumi' ? 'ZUMI+' : 'Familia'} gratis` : plan.regalo ? 'Plan Familia de regalo' : plan.familia ? 'Plan Familia' : plan.plan === 'zumi' ? 'Plan ZUMI+' : 'Plan gratis'}</span>
              <span className="block text-[15px] text-texto-2">
                {plan.prueba
                  ? `Quedan ${plan.prueba.dias} ${plan.prueba.dias === 1 ? 'día' : 'días'}. Después vuelves solo al plan Gratis, sin cobros.`
                  : plan.regalo
                    ? `Gratis hasta el ${plan.regalo.venceEn.toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })} (quedan ${plan.regalo.dias} días). Después, desde $3.990 al mes.`
                    : plan.pruebaDisponible
                      ? `Prueba ZUMI+ ${plan.precios?.pruebaDias ?? 7} días gratis, sin tarjeta`
                      : plan.pago
                    ? 'Ver detalles, renovación o cancelar'
                    : 'Conversa con ZUMI cuando quieras desde $3.990 al mes'}
              </span>
            </span>
            <span aria-hidden="true" className="text-[22px]">›</span>
          </button>
        </Seccion>
      )}
      {cuenta && (cuenta.estado === 'con-sesion' || cuenta.estado === 'sin-sesion') && (
        <Seccion titulo="Tu cuenta">
          <TuCuenta cuenta={cuenta} />
        </Seccion>
      )}
      <Seccion titulo="Tamaño de letra">
        <div role="radiogroup" aria-label="Tamaño de letra" className="grid grid-cols-3 gap-2">
          {[
            ['normal', 'Normal', 18],
            ['grande', 'Grande', 24],
            ['muy', 'Muy grande', 30],
          ].map(([v, t, px]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={letra === v}
              onClick={() => setLetra?.(v)}
              className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border-2 px-1 ${letra === v ? 'border-senal bg-senal text-sobre-senal' : 'border-borde'}`}
            >
              <span className="leading-none font-bold" style={{ fontSize: px }} aria-hidden="true">
                Aa
              </span>
              <span className="mt-1 text-[14px] font-bold">{t}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[15px] text-texto-2">Agranda los textos y botones de toda la app. Elige el que leas cómodo sin lentes.</p>
      </Seccion>

      <VozDeZumi />
      <MusicaDeFondo />
      <MemoriaDeZumi />

      <Seccion titulo="Pantalla">
        <Opciones
          nombre="Tema"
          valor={tema}
          onCambiar={setTema}
          opciones={[
            { valor: 'auto', etiqueta: 'Automático' },
            { valor: 'claro', etiqueta: 'Claro' },
            { valor: 'oscuro', etiqueta: 'Oscuro' },
          ]}
        />
        <p className="mt-2 text-[15px] text-texto-2">
          Automático sigue la configuración de tu teléfono. El claro se lee mejor a pleno sol; el oscuro gasta menos batería.
        </p>
      </Seccion>

      <Seccion titulo="Notificaciones de alertas">
        <AjustesNotificaciones notif={notif} comuna={comuna} />
      </Seccion>

      <Seccion titulo="Aviso con la app abierta">
        <AjusteVibracion />
      </Seccion>

      <Seccion titulo="Modo ahorro">
        <Opciones
          nombre="Modo ahorro"
          valor={ahorro.manual}
          onCambiar={ahorro.setManual}
          opciones={[
            { valor: null, etiqueta: 'Automático' },
            { valor: true, etiqueta: 'Siempre' },
            { valor: false, etiqueta: 'Nunca' },
          ]}
        />
        <p className="mt-2 text-[15px] text-texto-2">
          Pausa la animación del radar y lo actualiza cada 20 minutos en vez de cada 5. En automático se activa con
          batería bajo 20 %.
          {ahorro.activo && <strong className="text-texto"> Ahora está activo.</strong>}
        </p>
      </Seccion>

      {/* En la app de la tienda (Android/iPhone) no hay nada que instalar */}
      {!esNativa() && (
      <Seccion titulo="Instalar en tu celular">
        {instalada ? (
          <p className="text-[16px]">La app ya está instalada en este dispositivo.</p>
        ) : puedeInstalar ? (
          <>
            <p className="mb-3 text-[16px]">Queda en tu pantalla de inicio y abre aunque no tengas señal.</p>
            <button type="button" onClick={instalar} className="min-h-12 w-full rounded-lg bg-senal px-4 font-bold text-sobre-senal">
              Instalar ZUMI
            </button>
          </>
        ) : esIOS ? (
          <ol className="list-decimal space-y-1 pl-5 text-[16px]">
            <li>Abre esta página en Safari.</li>
            <li>Toca el botón Compartir (el cuadrado con una flecha hacia arriba).</li>
            <li>Elige «Agregar a inicio».</li>
          </ol>
        ) : (
          <p className="text-[16px]">Abre el menú de tu navegador y elige «Instalar app» o «Agregar a pantalla de inicio».</p>
        )}
      </Seccion>
      )}

      <Seccion titulo="De dónde vienen los datos">
        <ul className="space-y-2 text-[15px] text-texto-2">
          <li>
            <strong className="text-texto">Radar de lluvia:</strong> RainViewer, últimas 2 horas cada 10 minutos. La
            cobertura de radar en Chile es parcial: que no se vea lluvia no garantiza que no esté lloviendo.
          </li>
          <li>
            <strong className="text-texto">Clima y pronóstico:</strong> Open-Meteo (licencia CC BY 4.0), calculado para
            la localidad principal de tu comuna.
          </li>
          <li>
            <strong className="text-texto">Comunas:</strong> 346 comunas con su código único territorial. Límites
            comunales simplificados, solo como referencia.
          </li>
          <li>
            <strong className="text-texto">Mapa:</strong> © colaboradores de OpenStreetMap.
          </li>
          <li>
            <strong className="text-texto">Alertas oficiales:</strong> ZUMI lee las alertas publicadas en senapred.cl cada 3 minutos y muestra cada una con su enlace y hora. Si SENAPRED no responde, se muestra lo último confirmado, nunca algo inventado. Ante una emergencia, sigue
            siempre las instrucciones de SENAPRED y de tu municipalidad.
          </li>
        </ul>
      </Seccion>
    </div>
  )
}
