// Invitación a instalar ZUMI desde Google Play. Solo para quien la usa en el navegador de un Android,
// nunca dentro de la app instalada. Se cierra para siempre con la X o al tocar «Instalar ZUMI».
import { useState } from 'react'
import { esNativa } from '../services/nativo'

const CLAVE = 'ac:invita-play'

const leer = () => {
  try {
    return localStorage.getItem(CLAVE)
  } catch {
    return '1'
  }
}
const guardar = () => {
  try {
    localStorage.setItem(CLAVE, '1')
  } catch {
    /* sin almacenamiento: solo se oculta por ahora */
  }
}

export const puedeInstalar = () =>
  !esNativa() && /Android/i.test(navigator.userAgent ?? '') && !leer()

export default function InvitaPlay() {
  const [ver, setVer] = useState(puedeInstalar)
  if (!ver) return null
  const cerrar = () => {
    guardar()
    setVer(false)
  }
  return (
    <section className="accion-ahora relative rounded-[22px] p-4 pr-12" aria-labelledby="invita-play-titulo">
      <h2 id="invita-play-titulo" className="text-[17px] leading-snug font-bold">
        ZUMI ya está en Google Play
      </h2>
      <p className="mt-1 text-[15px] leading-snug text-texto-2">
        Instálala gratis en tu Android y entra con la misma cuenta: tu familia y tus comunas siguen ahí.
      </p>
      <a
        href="https://play.google.com/store/apps/details?id=cl.alertaclima.app&referrer=utm_source%3Dappweb%26utm_medium%3Dorganico"
        onClick={guardar}
        className="mt-3 inline-flex min-h-12 items-center rounded-full bg-[#c8501f] px-5 text-[16px] font-bold text-white"
      >
        Instalar ZUMI
      </a>
      <button
        type="button"
        onClick={cerrar}
        aria-label="Cerrar invitación"
        className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-[20px] opacity-70"
      >
        ×
      </button>
    </section>
  )
}
