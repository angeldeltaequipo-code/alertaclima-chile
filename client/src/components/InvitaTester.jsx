// Invitación a ser tester de la versión de Google Play. Solo para quien usa ZUMI en el navegador de
// un Android (son quienes pueden instalarla), nunca dentro de la app instalada. Se cierra para siempre
// con la X, y tampoco vuelve después de tocar «Quiero probarla».
import { useState } from 'react'
import { esNativa } from '../services/nativo'

const CLAVE = 'ac:invita-tester'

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

export const puedeSerTester = () =>
  !esNativa() && /Android/i.test(navigator.userAgent ?? '') && !leer()

export default function InvitaTester() {
  const [ver, setVer] = useState(puedeSerTester)
  if (!ver) return null
  const cerrar = () => {
    guardar()
    setVer(false)
  }
  return (
    <section className="accion-ahora relative rounded-[22px] p-4 pr-12" aria-labelledby="invita-tester-titulo">
      <h2 id="invita-tester-titulo" className="text-[17px] leading-snug font-bold">
        Ayúdanos a llegar a Google Play
      </h2>
      <p className="mt-1 text-[15px] leading-snug text-texto-2">
        Google pide que 12 personas prueben ZUMI 14 días antes de publicarla. Si tienes Android, toma un minuto y es gratis.
      </p>
      <a
        href="/testers/"
        onClick={guardar}
        className="mt-3 inline-flex min-h-12 items-center rounded-full bg-[#c8501f] px-5 text-[16px] font-bold text-white"
      >
        Quiero probarla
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
