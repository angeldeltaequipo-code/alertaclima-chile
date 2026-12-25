// Los servicios bajo ZUMI: una fila grande por servicio, con una frase de para qué sirve y un botón 🔊
// para que ZUMI lo explique en voz alta. Cada uno se abre en pantalla completa (hoja).
import { useEffect, useState, Suspense } from 'react'
import Hoja from './Hoja'
import { leerGrupo } from '../services/familiaGPS'
import { hablar } from '../services/narrador'
import { cargar, nivelDe } from '../services/cuidado'

/** «Nivel 3 · Explorador · 2 misiones hoy», o nada si todavía no ha jugado. */
function f_juego() {
  try {
    const e = cargar()
    if (!e.xp) return null
    const n = nivelDe(e.xp)
    let m = 0
    try {
      m = JSON.parse(localStorage.getItem('ac:zumi:ciudad'))?.mision ?? 0
    } catch {
      /* sin partida */
    }
    return `Nivel ${n.numero} · ${n.titulo} · ${m >= 4 ? 'ciudad segura: junta las estrellas' : `vas en la misión ${m + 1} de 5`}`
  } catch {
    return null
  }
}

// Cada servicio dice para qué sirve en una frase simple, y ZUMI lo explica en voz alta si tocas 🔊.
// Pensado para que cualquier persona, de cualquier edad, entienda qué hace cada cosa antes de abrirla.
const FUNCIONES = [
  // El juego: «ZUMI: Ciudad Segura», un mundo 3D con misiones de emergencia (components/CiudadZumi.jsx)
  {
    id: 'cuidar',
    titulo: 'ZUMI: Ciudad Segura',
    sub: 'El juego: recorre la ciudad en 3D y supera 5 misiones de emergencia.',
    voz: 'Este es mi juego. Recorres mi ciudad a pie o en bicicleta y superas cinco misiones: armar la mochila, protegerte en un sismo, reunir a los vecinos, evacuar ante un tsunami y alejarte del humo de un incendio.',
    acento: 'cuidar',
  },
  {
    id: 'familia',
    titulo: 'Mi familia',
    sub: 'Mira en el mapa dónde están tus familiares y avísales que estás bien.',
    voz: 'En Mi familia invitas a tus hijos, nietos o a quien quieras. Cada uno ve en el mapa dónde están los demás, y con un botón les avisas que estás bien. Solo lo ve tu familia.',
    acento: 'familia',
  },
  {
    id: 'vecinos',
    titulo: 'Avisos de vecinos',
    sub: 'Lo que avisan cerca de ti: cortes de luz, calles inundadas, árboles caídos.',
    voz: 'Aquí ves lo que avisan tus vecinos cerca de ti, como un corte de luz, una calle inundada o un árbol caído. Tú también puedes avisar.',
    acento: 'vecinos',
  },
  {
    id: 'aire',
    titulo: 'El aire de hoy',
    sub: 'Si el aire está limpio o con humo, y si conviene salir a caminar.',
    voz: 'Te digo si el aire de tu comuna está limpio o contaminado, por ejemplo por humo de leña o de incendios, y si conviene salir a caminar o hacer ejercicio.',
    acento: 'camaras',
  },
  {
    id: 'cielo',
    titulo: 'El cielo y el espacio',
    sub: 'Cuándo despegan cohetes, qué satélites pasan y cómo está la Luna.',
    voz: 'Aquí te cuento cuándo despegan cohetes, cuándo pasa la Estación Espacial por arriba de tu casa y cómo está la Luna.',
    acento: 'espacio',
  },
  // El juego de viajes: sobrevuela lugares reales de Chile en 3D y gana sellos
  {
    id: 'paseo',
    titulo: 'Viaja por Chile',
    sub: 'Vuela en 3D por 20 lugares reales y junta sellos.',
    voz: 'Vamos a volar por Chile en 3D: yo te cuento cada lugar y tú ganas sellos en tu pasaporte.',
    acento: 'paseo',
  },
]

// Íconos de línea, del mismo trazo que la barra inferior.
const ICONO = {
  cuidar: (
    <>
      <path d="M6 11h12a3 3 0 0 1 3 3v1a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5v-1a3 3 0 0 1 3-3z" />
      <path d="M8 15h3M9.5 13.5v3M15.5 14.2v.1M17.5 16.2v.1M12 11V7a2 2 0 0 1 2-2h1" />
    </>
  ),
  paseo: (
    <>
      <circle cx="13" cy="4.5" r="1.8" />
      <path d="M10 21l2-6 3 3v3M9 12l2.5-4.5 3.5 1 2 3M11.5 7.5L10 13l2 2" />
    </>
  ),
  familia: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  vecinos: (
    <>
      <path d="M4 10v4h3l6 4V6L7 10H4z" />
      <path d="M17 9.5a3.5 3.5 0 0 1 0 5M19.5 7a7 7 0 0 1 0 10" />
    </>
  ),
  aire: (
    <>
      <path d="M3 8h11a3 3 0 1 0-3-3" />
      <path d="M3 12h16a3 3 0 1 1-3 3" />
      <path d="M3 16h7" />
    </>
  ),
  cielo: (
    <>
      <path d="M12 3c3 2.2 4.5 5.6 4.5 9.2V16h-9v-3.8C7.5 8.6 9 5.2 12 3z" />
      <path d="M7.5 13.5L5 16.5V19l2.5-1.5M16.5 13.5l2.5 3V19l-2.5-1.5M10 19.5c.6 1 1.3 1.5 2 1.5s1.4-.5 2-1.5" />
      <circle cx="12" cy="9.5" r="1.4" />
    </>
  ),
}

export default function Funciones({ familia, reportes, nReportes = 0, aire, cielo }) {
  const [abierta, setAbierta] = useState(() => {
    const p = pendiente
    pendiente = null
    return p
  })
  const grupo = leerGrupo()
  // los atajos de otras pantallas (ZUMI, avisos) pueden abrir una función directo
  useEffect(() => {
    const f = (e) => {
      if (!FUNCIONES.some((x) => x.id === e.detail)) return
      pendiente = null
      setAbierta(e.detail)
    }
    window.addEventListener('ac:abrir-funcion', f)
    return () => window.removeEventListener('ac:abrir-funcion', f)
  }, [])
  const contenido = { familia, vecinos: reportes, aire, cielo, paseo: true, cuidar: true }
  const actual = FUNCIONES.find((f) => f.id === abierta && f.id !== 'paseo' && f.id !== 'cuidar')
  const juego = f_juego()
  const sub = (f) => (f.id === 'cuidar' && juego ? juego : f.id === 'vecinos' && nReportes ? `Hay ${nReportes} ${nReportes === 1 ? 'aviso' : 'avisos'} cerca de ti. Toca para verlos.` : f.id === 'familia' && grupo ? 'Toca para ver dónde está cada uno.' : f.sub)

  return (
    <section aria-label="Más cosas que hace ZUMI" className="pt-1">
      <h2 className="mb-2.5 px-0.5 text-[18px] font-bold">Más cosas que hace ZUMI</h2>
      <ul className="space-y-2.5">
        {/* Mi familia ya tiene su tarjeta arriba (con quién está en vivo); aquí no se repite */}
        {FUNCIONES.filter((f) => contenido[f.id] && f.id !== 'familia').map((f, i) => (
          <li key={f.id} className={`funcion acento-${f.acento} entrar flex items-stretch overflow-hidden`} style={{ animationDelay: `${80 + i * 60}ms` }}>
            <button type="button" onClick={() => (f.id === 'paseo' ? window.dispatchEvent(new CustomEvent('ac:paseo')) : f.id === 'cuidar' ? window.dispatchEvent(new CustomEvent('ac:cuidar')) : setAbierta(f.id))} className="flex min-h-[5.5rem] min-w-0 flex-1 items-center gap-3 p-4 text-left">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="funcion-icono shrink-0" aria-hidden="true">
                {ICONO[f.id]}
              </svg>
              <span className="min-w-0">
                <span className="block text-[19px] leading-tight font-bold">{f.titulo}</span>
                <span className="mt-1 block text-[15px] leading-snug text-texto-2">{sub(f)}</span>
              </span>
            </button>
            {/* ZUMI te explica qué es, en voz alta */}
            <button type="button" onClick={() => hablar([f.voz], { prioridad: 'respuesta' }).catch(() => {})} aria-label={`Que ZUMI explique ${f.titulo}`} className="grid w-14 shrink-0 place-items-center border-l border-white/10 text-[22px] active:bg-white/10">
              🔊
            </button>
          </li>
        ))}
      </ul>
      {actual && (
        <Hoja titulo={actual.titulo} onCerrar={() => setAbierta(null)}>
          <div className="space-y-3 px-4 pb-6">
            <Suspense fallback={<p className="py-6 text-center text-[15px] text-texto-2">Cargando…</p>}>{contenido[actual.id]}</Suspense>
          </div>
        </Hoja>
      )}
    </section>
  )
}

// Si todavía no se muestra la portada (cargando el clima), la función se abre apenas aparezca.
let pendiente = null
export const abrirFuncion = (id) => {
  pendiente = id
  window.dispatchEvent(new CustomEvent('ac:abrir-funcion', { detail: id }))
}
