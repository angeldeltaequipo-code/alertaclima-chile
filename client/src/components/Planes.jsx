import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { cancelarWeb, compraEnApp, comprarEnTienda, empezarPruebaGratis, gestionarEnTienda, sincronizarTienda, ofertasTienda, pagarEnWeb, planCompartido, restaurarCompras, sacarDelPlan, salirDelPlan, unirseAlPlan } from '../services/planes'
import { esNativa } from '../services/nativo'
import { poseZumi } from './ZumiTeCuenta'
import { rastro } from '../services/rastro'
import { mensajeAmable } from '../services/errores'

const clp = (n) => `$${Math.round(n).toLocaleString('es-CL')}`

const MOTIVOS = {
  familia: 'Para cuidar a más de un familiar necesitas el plan Familia.',
  comunas: 'Para recibir avisos de más comunas, elige un plan.',
  zumi: 'Usaste tus preguntas de hoy a ZUMI. Con ZUMI+ tienes 150 preguntas al día.',
  general: null,
  'pago-gracias': '¡Listo! Estamos confirmando tu suscripción, tarda unos segundos.',
  'pago-cancelado': 'No se completó el pago. Puedes intentarlo de nuevo cuando quieras.',
  'pago-pendiente': 'Mercado Pago está confirmando tu pago. Tu plan se activa apenas lo apruebe, en unos minutos.',
  'codigo-ok': '¡Listo! Ya tienes el plan Familia.',
  'pago-error': 'Hubo un problema con el pago. No se te cobró nada; inténtalo de nuevo en un momento.',
}

// Comparación honesta, con los mismos límites que aplica el servidor (server/services/planes.js).
const TABLA = [
  ['Alertas oficiales, sismos, tsunamis y SOS', '✓', '✓', '✓'],
  ['GPS familiar cifrado y «Estoy bien»', '✓', '✓', '✓'],
  ['Viajes guiados por ZUMI con clima en ruta', '✓', '✓', '✓'],
  ['Preguntas a ZUMI con inteligencia artificial', '15 al día', '150 al día', '300 al día'],
  ['Comunas con avisos', '1', '5', '10'],
  ['Personas con ZUMI+', '—', '1', '5'],
  ['Familiares con clima y alertas en «Mi familia»', '1', '1', '5'],
]

// Lo que trae cada nivel (lo que protege la vida es gratis en todos)
const NIVELES = {
  zumi: {
    nombre: 'ZUMI+',
    lema: 'Tu amigo del clima, cuando quieras',
    beneficios: [
      ['📞', 'Llama a ZUMI cuando quieras', 'Conversa por voz y pregúntale lo que quieras del clima.'],
      ['🔔', 'Avisos de 5 comunas', 'Tu casa, tu trabajo, tu familia y tus lugares favoritos.'],
    ],
  },
  familia: {
    nombre: 'Familia',
    lema: 'Todo ZUMI+ para hasta 5 personas',
    beneficios: [
      ['👨‍👩‍👧', 'Hasta 5 familiares', 'Mira el clima y las alertas de donde vive cada uno.'],
      ['🔔', 'Avisos de 10 comunas', 'Tu casa, la de tus padres, la de tus hijos y más.'],
      ['📞', 'ZUMI para todos', 'Cada uno conversa con ZUMI cuando quiera.'],
    ],
  },
}

export default function Planes({ abierto, motivo = 'general', onCerrar, plan, cuenta }) {
  const [periodo, setPeriodo] = useState('anual')
  const [nivel, setNivel] = useState(motivo === 'familia' ? 'familia' : 'zumi')
  const [correo, setCorreo] = useState('')
  const [pidiendoCorreo, setPidiendoCorreo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)
  const [ofertas, setOfertas] = useState(null)
  const enApp = compraEnApp()
  // en la web, con Mercado Pago (Ecobrick Chile) la suscripción se paga sin días de prueba: la prueba es aparte, sin tarjeta
  const mp = !enApp && plan.pagos?.proveedorWeb === 'mercadopago'
  const todos = plan.precios ?? { pruebaDias: 7 }
  const preciosDe = (n) => todos.planes?.[n] ?? (n === 'familia' ? { mensual: todos.mensual ?? 5990, anual: todos.anual ?? 49990 } : { mensual: 3990, anual: 34990 })
  const p = { ...preciosDe(nivel), pruebaDias: todos.pruebaDias ?? 7 }
  const usuarioId = cuenta.usuario?.id

  useEffect(() => {
    if (!abierto || !enApp) return
    ofertasTienda(usuarioId).then(setOfertas).catch(() => setOfertas({}))
  }, [abierto, enApp, usuarioId])

  useEffect(() => {
    if (!abierto) {
      setError(null)
      setPidiendoCorreo(false)
    } else setNivel(motivo === 'familia' ? 'familia' : 'zumi')
  }, [abierto, motivo])

  if (!abierto) return null

  // Precio a mostrar: el de la tienda (en su moneda) o el nuestro en pesos.
  const precioTienda = (per) => ofertas?.[nivel]?.[per]?.product?.priceString
  const precioMes = precioTienda('mensual') ?? clp(p.mensual)
  const precioAnio = precioTienda('anual') ?? clp(p.anual)
  const ahorro = Math.round((1 - p.anual / (p.mensual * 12)) * 100)
  const disponible = enApp ? Boolean(ofertas?.[nivel]?.[periodo]) : plan.pagos?.web

  const empezar = async () => {
    setError(null)
    if (!cuenta.token) return cuenta.pedir('plan')
    if (enApp) {
      setOcupado(true)
      try {
        rastro('plan', `comprar:${nivel}:${periodo}`)
        const ok = await comprarEnTienda(usuarioId, ofertas[nivel][periodo])
        rastro('plan', ok ? `compra-ok:${nivel}:${periodo}` : 'compra-cancelada')
        if (ok) {
          // El servidor confirma con RevenueCat de inmediato; si el aviso tarda, se consulta unas veces más.
          await sincronizarTienda().catch(() => {})
          await plan.refrescar()
          for (let i = 0; i < 4 && !(plan.mio?.plan && plan.mio.plan !== 'gratis'); i++) {
            await new Promise((r) => setTimeout(r, 2500))
            await plan.refrescar()
          }
          onCerrar()
        }
      } catch (e) {
        setError(mensajeAmable(e, 'No se pudo'))
      } finally {
        setOcupado(false)
      }
      return
    }
    if (!pidiendoCorreo) return setPidiendoCorreo(true)
    setOcupado(true)
    try {
      rastro('plan', `web:${nivel}:${periodo}`)
      await pagarEnWeb(nivel, periodo, correo.trim())
    } catch (e) {
      setError(mensajeAmable(e, 'No se pudo'))
      setOcupado(false)
    }
  }

  // Prueba gratis sin tarjeta, como las apps de Shopify: un toque y listo; al terminar vuelve sola a Gratis.
  const ofrecerPrueba = plan.cobro && p.pruebaDias > 0 && (!cuenta.token || plan.pruebaDisponible)
  const probarGratis = async () => {
    setError(null)
    if (!cuenta.token) {
      rastro('plan', 'crear-cuenta-para-prueba')
      return cuenta.pedir('plan')
    }
    setOcupado(true)
    try {
      await empezarPruebaGratis(nivel)
      rastro('plan', `prueba-iniciada:${nivel}`)
      await plan.refrescar()
      onCerrar()
    } catch (e) {
      setError(mensajeAmable(e, 'No se pudo'))
    } finally {
      setOcupado(false)
    }
  }

  const contenido = (
    <div className="fixed inset-0 z-[4000] flex items-end justify-center bg-black/55 sm:items-center" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="t-planes"
        onClick={(e) => e.stopPropagation()}
        className="hoja-capas safe-bottom max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-[32px] px-5 pt-4 pb-6 shadow-2xl sm:rounded-[32px]"
      >
        <div className="flex items-start justify-between">
          <img src={poseZumi(plan.pago ? 'celebrando' : 'corazon')} alt="" width="96" height="128" className="zumi-pose -mb-2 h-28 w-auto" />
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="grid size-12 place-items-center rounded-full text-[28px]">
            ×
          </button>
        </div>

        {plan.pago && !(plan.plan === 'zumi' && motivo === 'familia') ? (
          <TuPlan plan={plan} onCerrar={onCerrar} />
        ) : (
          <>
            <p className="rotulo">Planes ZUMI</p>
            <h2 id="t-planes" className="titulo-x mt-1.5 text-[30px]">
              Lo que protege tu vida
              <br />
              es gratis. Siempre.
            </h2>
            {plan.prueba && (
              <p className="mt-3 rounded-2xl bg-senal/15 px-3 py-2.5 text-[15px] leading-snug">
                <b>Estás probando {plan.plan === 'zumi' ? 'ZUMI+' : 'Familia'} gratis.</b> Quedan {plan.prueba.dias} {plan.prueba.dias === 1 ? 'día' : 'días'}. Si no eliges un plan, vuelves solo a Gratis y no se cobra nada.
              </p>
            )}
            <p className="mt-2 text-[16px] leading-snug text-texto-2">{MOTIVOS[motivo] ?? 'Alertas, SOS, GPS familiar y viajes guiados no se cobran nunca. Con ZUMI+, ZUMI conversa contigo sin apuro y te avisa de todos tus lugares.'}</p>

            <div role="radiogroup" aria-label="Plan" className="mt-4 grid grid-cols-2 gap-2">
              {['zumi', 'familia'].map((n) => {
                const pr = preciosDe(n)
                const mes = ofertas?.[n]?.mensual?.product?.priceString ?? clp(pr.mensual)
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={nivel === n}
                    onClick={() => setNivel(n)}
                    className={`relative rounded-2xl px-3 pt-3 pb-3 text-left ring-2 transition ${nivel === n ? 'bg-senal/15 ring-senal' : 'ring-linea'}`}
                  >
                    {n === 'zumi' && <span className="absolute -top-3 right-2 mono rounded-full bg-texto px-2 py-0.5 text-[10.5px] font-medium tracking-[0.08em] text-fondo uppercase">Recomendado</span>}
                    <span className="block text-[19px] font-black">{NIVELES[n].nombre}</span>
                    <span className="block text-[13px] leading-tight text-texto-2">{NIVELES[n].lema}</span>
                    <span className="mt-1.5 block text-[16px] font-bold">{mes}/mes</span>
                    <span className="mono block text-[11px] text-texto-2">
                      {n === 'familia' ? `≈ ${clp(pr.mensual / 30 / 5)} por persona al día` : `≈ ${clp(pr.mensual / 30)} al día`}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-linea" role="table" aria-label="Comparación de planes">
              <div role="row" className="grid grid-cols-[1fr_3.6rem_4.4rem_4.4rem] items-end gap-1 border-b border-linea bg-superficie-2 px-3 py-2">
                <span role="columnheader" className="rotulo !text-[12.5px]">Incluye</span>
                {['Gratis', 'ZUMI+', 'Familia'].map((h, i) => (
                  <span key={h} role="columnheader" className={`text-center text-[12.5px] font-semibold ${(i === 1 && nivel === 'zumi') || (i === 2 && nivel === 'familia') ? 'text-texto' : 'text-texto-2'}`}>
                    {h}
                  </span>
                ))}
              </div>
              {TABLA.map(([t, ...v]) => (
                <div key={t} role="row" className="grid grid-cols-[1fr_3.6rem_4.4rem_4.4rem] items-center gap-1 border-b border-linea px-3 py-2 last:border-0">
                  <span role="cell" className="text-[13.5px] leading-snug">
                    {t}
                  </span>
                  {v.map((x, i) => (
                    <span
                      key={i}
                      role="cell"
                      className={`text-center text-[12.5px] ${x === '✓' ? 'text-[#3ddc84]' : ''} ${(i === 1 && nivel === 'zumi') || (i === 2 && nivel === 'familia') ? 'font-semibold' : 'text-texto-2'}`}
                    >
                      {x}
                    </span>
                  ))}
                </div>
              ))}
            </div>

            <ul className="mt-4 hidden space-y-3">
              {NIVELES[nivel].beneficios.map(([i, t, d]) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-senal/15 text-[22px]" aria-hidden="true">
                    {i}
                  </span>
                  <span>
                    <span className="block text-[18px] font-bold">{t}</span>
                    <span className="block text-[15px] text-texto-2">{d}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div role="radiogroup" aria-label="Forma de pago" className="mt-5 grid grid-cols-2 gap-2">
              {[
                ['anual', 'Anual', `${precioAnio} al año · ≈ ${clp(p.anual / 12)}/mes`, ahorro > 0 ? `Ahorras ${ahorro} %` : null],
                ['mensual', 'Mensual', `${precioMes} al mes`, null],
              ].map(([k, t, precio, etiqueta]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={periodo === k}
                  onClick={() => setPeriodo(k)}
                  className={`relative rounded-2xl px-3 pt-3 pb-3 text-left ring-2 ${periodo === k ? 'bg-senal/15 ring-senal' : 'ring-linea'}`}
                >
                  {etiqueta && <span className="absolute -top-3 right-2 mono rounded-full bg-texto px-2 py-0.5 text-[10.5px] font-medium tracking-[0.08em] text-fondo uppercase">{etiqueta}</span>}
                  <span className="block text-[17px] font-bold">{t}</span>
                  <span className="block text-[16px]">{precio}</span>
                </button>
              ))}
            </div>

            {pidiendoCorreo && !enApp && (
              <div className="mt-4">
                <label htmlFor="correo-pago" className="block text-[16px] font-bold">
                  Tu correo para el comprobante
                </label>
                <input
                  id="correo-pago"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="nombre@correo.cl"
                  className="mt-1 min-h-12 w-full rounded-xl border-2 border-borde bg-superficie px-3 text-[17px]"
                />
                <p className="mt-1 text-[13px] text-texto-2">
                  {mp
                    ? 'Usa el mismo correo de tu cuenta de Mercado Pago: si es otro, Mercado Pago rechaza el pago. No lo usamos para nada más.'
                    : 'Lo usa nuestro sistema de pago para enviarte los comprobantes. No lo usamos para nada más.'}
                </p>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-3 rounded-xl bg-peligro/10 px-3 py-2 text-[15px] font-bold text-peligro">
                {error}
              </p>
            )}

            {ofrecerPrueba && (
              <div className="mt-5">
                <button type="button" disabled={ocupado} onClick={probarGratis} className="min-h-14 w-full rounded-full bg-senal text-[18px] font-semibold text-sobre-senal disabled:opacity-60">
                  {ocupado ? 'Un momento…' : !cuenta.token ? `Crear cuenta y probar ${p.pruebaDias} días gratis` : `Probar ${NIVELES[nivel].nombre} ${p.pruebaDias} días gratis`}
                </button>
                <p className="mt-2 text-center text-[13.5px] leading-snug text-texto-2">Sin tarjeta y sin compromiso. Al terminar vuelves solo al plan Gratis: no se cobra nada si no eliges un plan.</p>
                <p className="mt-4 text-center text-[13px] text-texto-2">¿Prefieres suscribirte de una vez?</p>
              </div>
            )}

            {!enApp && !plan.pagos?.web && <SuscribirEnApp />}

            <button
              type="button"
              hidden={(!enApp && !plan.pagos?.web && Boolean(cuenta.token)) || (ofrecerPrueba && !cuenta.token)}
              disabled={ocupado || (!disponible && Boolean(cuenta.token))}
              onClick={empezar}
              className={`min-h-14 w-full rounded-full text-[18px] font-semibold disabled:opacity-60 ${ofrecerPrueba ? 'mt-2 bg-superficie-2 text-texto' : 'mt-5 bg-senal text-sobre-senal'}`}
            >
              {ocupado
                ? 'Un momento…'
                : !cuenta.token
                  ? 'Crear cuenta y probar gratis'
                  : !disponible
                    ? 'Muy pronto disponible'
                    : pidiendoCorreo
                      ? mp
                        ? 'Pagar con Mercado Pago'
                        : 'Registrar mi tarjeta en Flow'
                      : p.pruebaDias > 0 && !ofrecerPrueba && !plan.prueba && !mp
                        ? `Probar ${p.pruebaDias} días gratis`
                        : `Activar ${NIVELES[nivel].nombre}`}
            </button>

            {cuenta.token && <TengoCodigo plan={plan} />}

            <p className="mt-3 text-center text-[13px] leading-snug text-texto-2">
              {p.pruebaDias > 0 && !ofrecerPrueba && !plan.prueba && !mp ? `Gratis por ${p.pruebaDias} días; después ` : ''}
              {periodo === 'anual' ? `${precioAnio} cada año` : `${precioMes} cada mes`}. Se renueva solo y puedes cancelar cuando quieras
              {enApp ? ' desde los ajustes de tu teléfono' : ''}. Las alertas oficiales, el SOS y la evacuación siguen gratis siempre.
            </p>
            <p className="mt-2 text-center text-[13px]">
              <a href="./terminos.html" target="_blank" rel="noopener" className="underline">
                Términos
              </a>{' '}
              ·{' '}
              <a href="./privacidad.html" target="_blank" rel="noopener" className="underline">
                Privacidad
              </a>
              {enApp && (
                <>
                  {' '}
                  ·{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={async () => {
                      setOcupado(true)
                      try {
                        const ok = await restaurarCompras(usuarioId)
                        if (ok) await sincronizarTienda().catch(() => {})
                        await plan.refrescar()
                        setError(ok ? null : 'No encontramos compras anteriores en esta cuenta de la tienda.')
                      } catch {
                        setError('No se pudieron restaurar las compras.')
                      } finally {
                        setOcupado(false)
                      }
                    }}
                  >
                    Restaurar compras
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  )
  return createPortal(contenido, document.querySelector('.con-cosmos') ?? document.body)
}

// Sin cobro en la web: el plan se compra en la app del teléfono (Apple o Google cobran) y vale
// también aquí, con la misma cuenta. VITE_URL_APP_STORE se define cuando la app esté publicada.
const URL_PLAY = import.meta.env.VITE_URL_GOOGLE_PLAY || 'https://play.google.com/store/apps/details?id=cl.alertaclima.app&referrer=utm_source%3Dplanes%26utm_medium%3Dorganico'
const URL_APPLE = import.meta.env.VITE_URL_APP_STORE || ''

function SuscribirEnApp() {
  return (
    <div className="mt-5 rounded-2xl bg-superficie-2 p-4">
      <p className="text-[17px] font-bold">Suscríbete desde la app de tu teléfono</p>
      <p className="mt-1 text-[15px] text-texto-2">Paga de forma segura con tu cuenta de Apple o Google. El plan queda activo también aquí, con la misma cuenta.</p>
      <div className="mt-3 grid gap-2">
        {URL_APPLE && (
          <a href={URL_APPLE} target="_blank" rel="noopener" className="flex min-h-12 items-center justify-center rounded-xl bg-texto text-[16px] font-bold text-superficie">
            Descargar en App Store
          </a>
        )}
        {URL_PLAY && (
          <a href={URL_PLAY} target="_blank" rel="noopener" className="flex min-h-12 items-center justify-center rounded-xl bg-texto text-[16px] font-bold text-superficie">
            Descargar en Google Play
          </a>
        )}
        {!URL_PLAY && !URL_APPLE && <p className="mono rounded-xl border border-linea px-3 py-2.5 text-center text-[12px] tracking-[0.08em] text-texto-2">MUY PRONTO EN APP STORE Y GOOGLE PLAY</p>}
      </div>
    </div>
  )
}

/** Quien no paga, pero recibió el código del plan Familia de otra persona. */
function TengoCodigo({ plan }) {
  const [abierto, setAbierto] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)
  if (!abierto)
    return (
      <button type="button" onClick={() => setAbierto(true)} className="mt-3 min-h-11 w-full text-center text-[15px] font-semibold underline">
        Tengo un código del plan Familia
      </button>
    )
  return (
    <form
      className="mt-4 rounded-2xl bg-superficie-2 p-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setOcupado(true)
        setError(null)
        try {
          await unirseAlPlan(codigo)
          await plan.refrescar()
        } catch (x) {
          setError(mensajeAmable(x, 'No se pudo'))
          setOcupado(false)
        }
      }}
    >
      <label htmlFor="codigo-plan" className="block text-[16px] font-bold">
        Código que te dio tu familiar
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="codigo-plan"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck="false"
          placeholder="8 letras o números"
          className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-borde bg-superficie px-3 text-[18px] font-bold tracking-[0.12em] placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal"
        />
        <button type="submit" disabled={ocupado || codigo.length !== 8} className="min-h-12 rounded-xl bg-senal px-5 text-[16px] font-bold text-sobre-senal disabled:opacity-60">
          Usar
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[15px] font-bold text-peligro">
          {error}
        </p>
      )}
    </form>
  )
}

/** Quien paga el plan Familia: su código, el enlace para invitar y quiénes lo usan. */
function Compartir() {
  const [d, setD] = useState(null)
  const [msg, setMsg] = useState(null)
  const [saca, setSaca] = useState(null)
  useEffect(() => {
    planCompartido().then(setD).catch((e) => setMsg(mensajeAmable(e, 'No se pudo cargar')))
  }, [])
  if (!d) return msg ? <p className="mt-3 text-[15px]">{msg}</p> : null
  const enlace = `https://zumichile.com/app/?codigo=${d.codigo}`
  const invitar = async () => {
    const texto = `Te comparto mi plan ZUMI Familia. Abre este enlace y entra con tu cuenta, o escribe el código ${d.codigo} en Planes: ${enlace}`
    try {
      if (navigator.share) await navigator.share({ text: texto })
      else {
        await navigator.clipboard.writeText(texto)
        setMsg('Invitación copiada. Pégala en WhatsApp.')
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setMsg(`Dale este código: ${d.codigo}`)
    }
  }
  return (
    <section className="mt-4 rounded-2xl bg-superficie-2 p-4" aria-labelledby="t-compartir-plan">
      <h3 id="t-compartir-plan" className="text-[18px] font-bold">Comparte tu plan</h3>
      <p className="mt-1 text-[15px] leading-snug text-texto-2">Vale para ti y 4 personas más. Cada una entra con su propia cuenta y tiene sus propias preguntas.</p>
      <p className="mt-3 text-center text-[26px] font-black tracking-[0.16em]">{d.codigo}</p>
      {d.cupos > 0 ? (
        <button type="button" onClick={invitar} className="mt-3 min-h-12 w-full rounded-full bg-senal text-[16px] font-semibold text-sobre-senal">
          Invitar ({d.cupos === 1 ? 'queda 1 lugar' : `quedan ${d.cupos} lugares`})
        </button>
      ) : (
        <p className="mt-2 text-center text-[15px]">Tu plan ya tiene sus 5 personas.</p>
      )}
      {d.personas.length > 0 && (
        <ul className="mt-3 divide-y divide-linea">
          {d.personas.map((x) => (
            <li key={x.id} className="flex min-h-12 items-center justify-between gap-3 text-[16px]">
              {x.nombre}
              <button
                type="button"
                className={`min-h-11 text-[15px] font-semibold ${saca === x.id ? 'text-peligro' : 'underline'}`}
                onClick={() => (saca === x.id ? sacarDelPlan(x.id).then(setD).catch((e) => setMsg(mensajeAmable(e, 'No se pudo'))) : setSaca(x.id))}
              >
                {saca === x.id ? 'Sí, quitar' : 'Quitar'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="mt-2 text-[15px]" role="status">{msg}</p>}
    </section>
  )
}

function TuPlan({ plan, onCerrar }) {
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState(null)
  const [confirmar, setConfirmar] = useState(false)
  const m = plan.mio ?? {}
  const vence = m.venceEn ? new Date(m.venceEn).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }) : null
  const estado = { compartido: 'Activo', bienvenida: 'Regalo de bienvenida: 3 meses gratis', prueba: 'En prueba gratis', activa: 'Activo', cancelada: 'Cancelado (sigue vigente hasta el final del periodo)', problema_pago: 'Hay un problema con el pago' }[m.estado] ?? 'Activo'
  return (
    <>
      <h2 id="t-planes" className="text-[28px] leading-tight font-bold">Tienes el plan {plan.plan === 'zumi' ? 'ZUMI+' : 'Familia'}</h2>
      <p className="mt-1 text-[17px]">¡Gracias por cuidar a los tuyos con ZUMI!</p>
      <dl className="mt-4 space-y-2 rounded-2xl bg-superficie-2 p-4 text-[16px]">
        <div className="flex justify-between gap-3">
          <dt className="text-texto-2">Estado</dt>
          <dd className="text-right font-bold">{estado}</dd>
        </div>
        {vence && (
          <div className="flex justify-between gap-3">
            <dt className="text-texto-2">{m.estado === 'cancelada' || m.estado === 'compartido' ? 'Vigente hasta' : m.estado === 'bienvenida' ? 'Gratis hasta' : 'Próxima renovación'}</dt>
            <dd className="text-right font-bold">{vence}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="text-texto-2">Pago</dt>
          <dd className="text-right font-bold">{{ flow: 'Web (Flow)', mercadopago: 'Mercado Pago', apple: 'App Store', google: 'Google Play', compartido: `Te lo comparte ${m.de || 'tu familia'}`, cortesia: 'Regalo de ZUMI' }[m.origen] ?? '—'}</dd>
        </div>
      </dl>
      {msg && <p className="mt-3 text-[15px]">{msg}</p>}
      {plan.plan === 'familia' && m.origen !== 'compartido' && <Compartir />}
      {m.origen === 'compartido' && (
        <button
          type="button"
          disabled={ocupado}
          onClick={async () => {
            if (!confirmar) return setConfirmar(true)
            setOcupado(true)
            try {
              await salirDelPlan()
              await plan.refrescar()
            } catch (e) {
              setMsg(mensajeAmable(e, 'No se pudo'))
            } finally {
              setOcupado(false)
              setConfirmar(false)
            }
          }}
          className={`mt-4 min-h-12 w-full rounded-2xl text-[16px] font-bold ${confirmar ? 'bg-peligro text-white' : 'bg-superficie-2'}`}
        >
          {confirmar ? 'Sí, salir de este plan' : 'Salir de este plan'}
        </button>
      )}
      {(m.origen === 'apple' || m.origen === 'google') && (
        <button type="button" onClick={gestionarEnTienda} className="mt-4 min-h-12 w-full rounded-2xl bg-superficie-2 text-[16px] font-bold">
          Cambiar o cancelar en la tienda
        </button>
      )}
      {['flow', 'mercadopago'].includes(m.origen) && m.estado !== 'cancelada' && !esNativa() && (
        <button
          type="button"
          disabled={ocupado}
          onClick={async () => {
            if (!confirmar) return setConfirmar(true)
            setOcupado(true)
            try {
              await cancelarWeb()
              await plan.refrescar()
              setMsg('Listo. No se harán más cobros; el plan sigue hasta el final del periodo pagado.')
            } catch (e) {
              setMsg(e.message)
            } finally {
              setOcupado(false)
            }
          }}
          className={`mt-4 min-h-12 w-full rounded-2xl text-[16px] font-bold ${confirmar ? 'bg-peligro text-white' : 'bg-superficie-2'}`}
        >
          {confirmar ? 'Sí, cancelar la suscripción' : 'Cancelar la suscripción'}
        </button>
      )}
      <button type="button" onClick={onCerrar} className="mt-2 min-h-12 w-full rounded-full bg-senal text-[17px] font-semibold text-sobre-senal">
        Listo
      </button>
    </>
  )
}

