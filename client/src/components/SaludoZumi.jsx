// ZUMI te recibe: la primera vez del día que abres la app, te saluda con tu informe, te pregunta cómo
// estás y te da opciones grandes y simples (pensado para cualquier edad). Si los avisos están apagados,
// ZUMI explica por qué conviene activarlos y los activa con un toque.
import { useEffect, useRef, useState } from 'react'
import { hablar } from '../services/narrador'
import { alertaPrincipal, NIVELES } from '../services/alertas'
import { avisarAmaneci, tocaPreguntarAmanecer } from '../services/familiaGPS'
import { mensajeAmable } from '../services/errores'

const K = 'ac:saludo-dia'
const hoyClave = () => new Date().toISOString().slice(0, 10)
export const yaSaludo = () => {
  try {
    return localStorage.getItem(K) === hoyClave()
  } catch {
    return false
  }
}
const marcar = () => {
  try {
    localStorage.setItem(K, hoyClave())
  } catch {
    /* sin almacenamiento */
  }
}
const avisosApagados = () => typeof Notification !== 'undefined' && Notification.permission === 'default'

function informe({ quien, datos }) {
  const h = new Date().getHours()
  const hola = h >= 6 && h < 12 ? 'Buenos días' : h >= 12 && h < 20 ? 'Buenas tardes' : 'Buenas noches'
  const ahora = datos.ahora
  const lugar = datos.comuna?.nombre ?? datos.nombreComuna ?? 'tu comuna'
  const clima = ahora?.temperatura != null ? `En ${lugar} hay ${Math.round(ahora.temperatura)}° y está ${String(ahora.texto ?? '').toLowerCase()}.` : ''
  const p = datos.alertas?.alertas && alertaPrincipal(datos.alertas.alertas)
  const g = p ? NIVELES[p.nivel]?.gravedad ?? 0 : 0
  const alerta = !p
    ? 'No hay alertas oficiales en tu comuna.'
    : g >= 2
      ? `Ojo: hay ${NIVELES[p.nivel].etiqueta} por ${p.amenaza.toLowerCase()}. Te explico qué hacer.`
      : `Hay una alerta preventiva por ${p.amenaza.toLowerCase()}, nada grave por ahora.`
  return `¡${hola}${quien ? `, ${quien}` : ''}! ${clima} ${alerta}`.replace(/\s+/g, ' ').trim()
}

export default function SaludoZumi({ datos, quien, textoHola, onPreguntar, onEscuchar, onGesto, onCerrar, onFamilia }) {
  const [paso, setPaso] = useState(() => (yaSaludo() ? null : 'hola'))
  const [aviseFamilia, setAviseFamilia] = useState(false)
  const [expandido, setExpandido] = useState(false)
  const [error, setError] = useState(null)
  const textoRef = useRef({})
  useEffect(() => {
    if (paso) onGesto?.(paso)
    // El saludo («hola») lo dice el director al abrir; cada respuesta tuya ZUMI la contesta en voz alta
    if (paso && paso !== 'hola') hablar([textoRef.current[paso]], { prioridad: 'respuesta' }).catch(() => {})
  }, [paso]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!paso) return null

  const cerrar = () => {
    marcar()
    setPaso(null)
    onCerrar?.()
  }
  const despues = () => (avisosApagados() ? setPaso('avisos') : cerrar())
  const preguntar = (q) => {
    marcar()
    setPaso(null)
    onCerrar?.()
    onPreguntar(q)
  }
  const activarAvisos = async () => {
    setError(null)
    try {
      const n = await import('../services/notificaciones')
      const cut = datos.comuna?.cut
      await n.activar(cut ? [cut] : [])
      setPaso('listo')
      setTimeout(cerrar, 2600)
    } catch (e) {
      setError(mensajeAmable(e, 'No pude activar los avisos'))
    }
  }

  const TEXTO = {
    // lo mismo que ZUMI dice en voz alta al abrir (lo arma el guion)
    hola: textoHola ?? `${informe({ quien, datos })} ¿Cómo estás hoy?`,
    bien: aviseFamilia
      ? '¡Me alegra! Ya le avisé a tu familia que amaneciste bien. ¿Te digo qué ponerte hoy?'
      : '¡Me alegra mucho! ¿Te digo qué ponerte hoy? También puedo cuidar a tu familia: te aviso si hay alerta donde están ellos.',
    preocupado: 'Te entiendo. Estoy aquí contigo. ¿Qué te preocupa?',
    avisos: '¿Me dejas avisarte aunque tengas el teléfono en el bolsillo? Solo cuando importa: las alertas oficiales de SENAPRED para tu comuna y los sismos fuertes cerca.',
    listo: '¡Listo! Desde ahora te aviso al tiro si pasa algo en tu comuna.',
  }
  textoRef.current = TEXTO
  const OPCIONES = {
    hola: [
      [
        'Bien',
        () => {
          // Cuidado diario: el «Bien» de la mañana le avisa a la familia que amanecí bien
          if (tocaPreguntarAmanecer()) {
            setAviseFamilia(true)
            avisarAmaneci().catch(() => {})
          }
          setPaso('bien')
        },
      ],
      ['Preocupado', () => setPaso('preocupado')],
      ['Cuéntame el día', () => (marcar(), setPaso(null), onCerrar?.(), onEscuchar())],
    ],
    bien: [
      ['¿Qué me pongo?', () => preguntar('¿Qué me pongo hoy?')],
      ['Cuidar a mi familia', () => (marcar(), setPaso(null), onCerrar?.(), onFamilia?.())],
      ['Gracias, ZUMI', despues],
    ],
    preocupado: [
      ['Un temblor', () => preguntar('¿Qué hago si tiembla?')],
      ['La lluvia', () => preguntar('¿Va a llover mañana?')],
      ['Mi familia', () => (marcar(), setPaso(null), onCerrar?.(), onFamilia?.())],
    ],
    avisos: [
      ['Sí, avísame', activarAvisos],
      ['Ahora no', cerrar],
    ],
    listo: [],
  }

  return (
    <section className="saludo-zumi mb-3" aria-live="polite" aria-label="ZUMI te saluda">
      {/* Texto corto y translúcido: ZUMI se sigue viendo. Tocarlo lo muestra completo. */}
      <button type="button" key={paso} onClick={() => setExpandido((x) => !x)} className="saludo-globo w-full text-left" aria-expanded={expandido}>
        <span className={expandido ? '' : 'line-clamp-2'}>{TEXTO[paso]}</span>
      </button>
      {error && <p className="mt-2 text-[14px] text-[#ffd27a]">{error}</p>}
      {OPCIONES[paso].length > 0 && (
        <div className={`mt-2.5 grid gap-2 ${OPCIONES[paso].length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {OPCIONES[paso].map(([t, f], i) => (
            <button key={t} type="button" onClick={f} className={`saludo-opcion ${i === 0 ? 'principal' : ''}`}>
              {t}
            </button>
          ))}
        </div>
      )}
      {paso !== 'listo' && (
        <button type="button" onClick={paso === 'avisos' ? cerrar : despues} className="mt-1.5 w-full py-1.5 text-[13px] text-white/60">
          Ahora no, gracias
        </button>
      )}
    </section>
  )
}
