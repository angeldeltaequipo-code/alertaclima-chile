// El portón de ZUMI: se entra con una cuenta (Google; Apple en iPhone) o mirando primero sin cuenta.
// Es lo primero que ve una persona nueva, así que presenta a ZUMI con cariño y sin ruido.
// Las llamadas de emergencia quedan a mano aunque no se haya entrado: eso nunca se bloquea.
import { Suspense, useEffect, useRef, useState } from 'react'
import { lazySeguro } from '../services/cargaSegura'
import { esNativa, plataforma } from '../services/nativo'
import { ocupar } from '../services/narrador'

const BotonGoogle = lazySeguro(() => import('./BotonGoogle'))
import ZumiLooks from './ZumiLooks'
import { esDeDia } from '../services/momento'

const URL_PLAY = import.meta.env.VITE_URL_PLAY || 'https://play.google.com/store/apps/details?id=cl.alertaclima.app&referrer=utm_source%3Dporton%26utm_medium%3Dorganico'
const URL_APP_STORE = import.meta.env.VITE_URL_APP_STORE || ''

const PROMESAS = [
  ['Alertas oficiales explicadas', 'SENAPRED, sismos y tsunamis, en palabras simples y al momento.'],
  ['Tu familia en el mapa', 'Sabes dónde están los tuyos y les avisas que estás bien con un toque.'],
  ['SOS en un toque', 'Llamas al 131, 132 o 133 y mandas tu ubicación exacta por SMS.'],
]

/**
 * `cuenta` viene de useCuenta. `estado`: 'cargando' (aún no se sabe si el servidor tiene cuentas),
 * 'sin-sesion' (hay que entrar), 'sin-conexion' (no se pudo consultar) .
 */
export default function Porton({ cuenta, estado, onReintentar, invitacion = null }) {
  const [escena] = useState(() => (esDeDia() ? 'sala' : 'noche'))
  const [gesto, setGesto] = useState('saludo')
  const caja = useRef(null)
  // si la conexión tarda (servidor despertando), se dice; así la espera no parece un error
  const [lento, setLento] = useState(false)
  useEffect(() => {
    if (estado !== 'cargando') return setLento(false)
    const t = setTimeout(() => setLento(true), 6000)
    return () => clearTimeout(t)
  }, [estado])
  useEffect(() => {
    caja.current?.focus({ preventScroll: true })
    const libre = ocupar('porton') // ZUMI no habla ni saluda mientras el portón está cerrado
    const t = setTimeout(() => setGesto(null), 2600)
    return () => {
      clearTimeout(t)
      libre()
    }
  }, [])
  const nativa = esNativa()
  const ios = plataforma() === 'ios'

  return (
    <div ref={caja} tabIndex={-1} className="porton fixed inset-0 z-[1100] flex flex-col overflow-hidden bg-black text-white outline-none" role="dialog" aria-modal="true" aria-labelledby="t-porton">
      {/* ZUMI saluda arriba; el degradado deja legible lo de abajo */}
      <div className="relative min-h-0 flex-1">
        <ZumiLooks lookId="invierno" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black to-transparent" aria-hidden="true" />
        <div className="safe-top absolute top-0 left-0 flex items-center gap-2 p-3">
          <img src={`${import.meta.env.BASE_URL}zumi/zumi-portal-256.webp`} alt="" width="28" height="28" className="rounded-lg" />
          <span className="text-[15px] font-black tracking-tight">ZUMI</span>
        </div>
      </div>

      <div className="safe-bottom relative shrink-0 px-5 pb-4">
        {invitacion && (
          <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-senal/20 px-3 py-1 text-[13px] font-semibold text-senal">
            <span aria-hidden="true">👨‍👩‍👧</span>
            {invitacion.de ? `${invitacion.de} te invitó a su familia` : 'Te invitaron a una familia'}
          </p>
        )}
        <h1 id="t-porton" className="titulo-x text-[27px] leading-[1.05]">
          Hola, soy ZUMI.
          <br />
          <span className="text-white/80">{invitacion ? 'Entra con tu cuenta y quedas en el mapa de tu familia al tiro.' : 'Te cuido cuando llueve, tiembla o se quema el cerro.'}</span>
        </h1>
        <ul className="mt-3 space-y-1.5">
          {PROMESAS.map(([t, d]) => (
            <li key={t} className="flex gap-2.5 text-[13.5px] leading-snug">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-senal" aria-hidden="true" />
              <span>
                <b>{t}.</b> <span className="text-white/70">{d}</span>
              </span>
            </li>
          ))}
        </ul>

        {/* alto fijo: el botón llega después de consultar al servidor y nada debe saltar */}
        <div className={`mt-4 ${nativa && ios ? 'min-h-[118px]' : 'min-h-[56px]'}`}>
          {estado === 'cargando' && (
            <div className="mx-auto flex min-h-12 max-w-[360px] items-center justify-center rounded-full bg-white/10 text-[15px] text-white/80" aria-live="polite">
              {lento ? 'ZUMI está despertando… unos segundos más' : 'Conectando con ZUMI…'}
            </div>
          )}
          {estado === 'sin-sesion' && (
            <>
              <Suspense fallback={<div className="mx-auto min-h-12 max-w-[360px] rounded-full bg-white/10" />}>
                <BotonGoogle clientId={cuenta.clientId} onListo={() => {}} />
              </Suspense>
              {/* Mirar primero: el clima, las alertas y el SOS no necesitan cuenta. Lo demás la pide cuando toca. */}
              {!invitacion && (
                <button
                  type="button"
                  onClick={cuenta.entrarComoInvitado}
                  className="mx-auto mt-2.5 flex min-h-12 w-full max-w-[360px] items-center justify-center rounded-full border border-white/30 text-[16px] font-semibold text-white"
                >
                  Mirar primero sin cuenta
                </button>
              )}
            </>
          )}
          {estado === 'sin-conexion' && (
            <div className="mx-auto max-w-[360px] text-center">
              <p className="text-[15px] text-white/85">No pude conectar con ZUMI. Revisa tu internet e intenta de nuevo.</p>
              <button type="button" onClick={onReintentar} className="mt-3 min-h-12 w-full rounded-full bg-white text-[17px] font-semibold text-black">
                Reintentar
              </button>
              {/* nadie queda afuera por un servidor caído: se puede mirar igual, y el SOS sigue a mano */}
              {!invitacion && (
                <button type="button" onClick={cuenta.entrarComoInvitado} className="mt-2.5 min-h-12 w-full rounded-full border border-white/30 text-[16px] font-semibold text-white">
                  Mirar primero sin cuenta
                </button>
              )}
            </div>
          )}
          <p className="mx-auto mt-2.5 max-w-[360px] text-center text-[12px] leading-snug text-white/60">
            Gratis, en un toque. Con tu cuenta de {ios && nativa ? 'Apple o ' : ''}Google tu familia te encuentra, chateas con tus vecinos y tus ajustes te siguen en cualquier teléfono. Al continuar aceptas los{' '}
            <a href={`${import.meta.env.BASE_URL}terminos.html`} className="underline" target="_blank" rel="noopener">
              términos
            </a>{' '}
            y la{' '}
            <a href={`${import.meta.env.BASE_URL}privacidad.html`} className="underline" target="_blank" rel="noopener">
              privacidad
            </a>
            .
          </p>
        </div>

        {!nativa && (URL_PLAY || URL_APP_STORE) && (
          <div className="mt-4 flex items-center justify-center gap-2 text-[13px] text-white/70">
            <span>O descárgala:</span>
            {URL_PLAY && (
              <a href={URL_PLAY} className="rounded-full border border-white/25 px-3 py-1.5 font-semibold text-white" target="_blank" rel="noopener">
                Google Play
              </a>
            )}
            {URL_APP_STORE && (
              <a href={URL_APP_STORE} className="rounded-full border border-white/25 px-3 py-1.5 font-semibold text-white" target="_blank" rel="noopener">
                App Store
              </a>
            )}
          </div>
        )}

        {/* La emergencia nunca espera a que alguien inicie sesión */}
        <p className="mt-3 text-center text-[12.5px] text-white/60">
          ¿Emergencia?{' '}
          <a href="tel:131" className="font-bold text-white underline">
            131
          </a>{' '}
          SAMU ·{' '}
          <a href="tel:132" className="font-bold text-white underline">
            132
          </a>{' '}
          Bomberos ·{' '}
          <a href="tel:133" className="font-bold text-white underline">
            133
          </a>{' '}
          Carabineros
        </p>
      </div>
    </div>
  )
}
