// «Cuida a ZUMI»: el juego. Cuidar a ZUMI es prepararse de verdad: simulacro de sismo, pregunta del día,
// mochila de emergencia, punto de encuentro, invitar a la familia y tomar agua. Da XP, niveles, racha y medallas.
// ZUMI nunca sufre ni se muere: si pasas días sin venir, solo tiene sueño y se alegra al verte.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MISIONES,
  MOCHILA,
  abrirCofre,
  climaDelDia,
  cofre,
  desafio,
  reclamarDesafio,
  misionesDeHoy,
  TODAS_LAS_MEDALLAS,
  animoDeZumi,
  cargar,
  cumplir,
  disponible,
  guardarEstado,
  medalla,
  nivelDe,
  preguntaDelDia,
  textoEspera,
} from '../services/cuidado'
import { hablar, callar, nombrePreferido, alCambiarNarrador, vozSilenciada } from '../services/narrador'
import ZumiCaraViva from './ZumiCaraViva'
import { esDeDia } from '../services/momento'

const RUTA = `${import.meta.env.BASE_URL}zumi/looks/videos/`
const ICONO = { saludar: '👋', simulacro: '🛡️', quiz: '🧠', agua: '💧', mochila: '🎒', encuentro: '📍', familia: '❤️', lluvia: '🌧️', frio: '🧣' }
const vibrar = (p) => {
  try {
    navigator.vibrate?.(p)
  } catch {
    /* sin vibración */
  }
}

/** Ruido grave de temblor mientras dura el simulacro (se apaga solo). */
function retumbar(seg = 8) {
  try {
    const C = window.AudioContext || window.webkitAudioContext
    const ctx = (ding.ctx ??= new C())
    const largo = ctx.sampleRate * seg
    const b = ctx.createBuffer(1, largo, ctx.sampleRate)
    const d = b.getChannelData(0)
    let ult = 0
    for (let i = 0; i < largo; i++) {
      ult = (ult + 0.02 * (Math.random() * 2 - 1)) / 1.02 // ruido café: grave, como un retumbo
      d[i] = ult * 3.5
    }
    const f = ctx.createBufferSource()
    f.buffer = b
    const filtro = ctx.createBiquadFilter()
    filtro.type = 'lowpass'
    filtro.frequency.value = 160
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.4)
    f.connect(filtro).connect(g).connect(ctx.destination)
    f.start()
    return () => {
      try {
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4)
        f.stop(ctx.currentTime + 0.45)
      } catch {
        /* ya terminó */
      }
    }
  } catch {
    return () => {}
  }
}

/** Un «ding» corto al ganar XP (sin archivos de sonido). */
function ding(subida = false) {
  try {
    const C = window.AudioContext || window.webkitAudioContext
    const ctx = (ding.ctx ??= new C())
    const notas = subida ? [523, 659, 784, 1047] : [784, 1047]
    notas.forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      const t = ctx.currentTime + i * 0.09
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.3)
    })
  } catch {
    /* sin audio */
  }
}

function Barra({ icono, nombre, valor, color }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between text-[13px] font-semibold text-white/75">
        <span>
          {icono} {nombre}
        </span>
        <span>{Math.round(valor)}</span>
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${valor}%`, background: color }} />
      </div>
    </div>
  )
}

/** Simulacro: tiembla y hay que tocar en orden «Agáchate», «Cúbrete», «Afírmate» antes de que se acabe el tiempo. */
function Simulacro({ onListo }) {
  const PASOS = ['Agáchate', 'Cúbrete', 'Afírmate']
  const orden = useMemo(() => [...PASOS].sort(() => Math.random() - 0.5), []) // eslint-disable-line react-hooks/exhaustive-deps
  const [hechos, setHechos] = useState(0)
  const [error, setError] = useState(false)
  const [restan, setRestan] = useState(8)
  const inicio = useRef(Date.now())
  useEffect(() => {
    hablar(['¡Está temblando! Toca en orden: agáchate, cúbrete y afírmate.'], { prioridad: 'respuesta' }).catch(() => {})
    const t = setInterval(() => setRestan((r) => Math.max(0, r - 1)), 1000)
    parar.current = retumbar(8)
    vibrar([300, 120, 400, 120, 300, 120, 500])
    return () => {
      clearInterval(t)
      parar.current?.()
    }
  }, [])
  const parar = useRef(null)
  const fuera = restan === 0 && hechos < 3
  useEffect(() => {
    if (fuera) parar.current?.()
  }, [fuera])
  const tocar = (p) => {
    if (fuera || hechos >= 3) return
    if (p !== PASOS[hechos]) {
      setError(true)
      return
    }
    setError(false)
    const n = hechos + 1
    setHechos(n)
    vibrar(30)
    if (n === 3) {
      parar.current?.()
      vibrar(0)
      const seg = (Date.now() - inicio.current) / 1000
      setTimeout(() => onListo({ bonoXp: seg < 4 ? 10 : 0, rapido: seg < 4 }), 500)
    }
  }
  const reiniciar = () => {
    setHechos(0)
    setError(false)
    setRestan(8)
    inicio.current = Date.now()
    parar.current = retumbar(8)
    vibrar([300, 120, 400, 120, 300])
  }
  return (
    <div className={`text-center ${hechos < 3 && !fuera ? 'juego-tiembla' : ''}`}>
      <p className="text-[15px] font-semibold text-white/70">Simulacro de sismo</p>
      <p className="mt-1 text-[26px] font-bold">{hechos === 3 ? '¡Lo hiciste!' : fuera ? 'Se acabó el tiempo' : `¡Está temblando! ${restan} s`}</p>
      <p className="mt-1 text-[15px] text-white/70">Toca en orden lo que harías.</p>
      <div className="mt-4 grid gap-2.5">
        {orden.map((p) => {
          const listo = PASOS.indexOf(p) < hechos
          return (
            <button
              key={p}
              type="button"
              onClick={() => tocar(p)}
              disabled={listo}
              className={`min-h-14 rounded-2xl text-[19px] font-bold transition ${listo ? 'bg-[#3ddc84] text-black' : 'bg-white/10 active:bg-white/20'}`}
            >
              {listo ? `✓ ${p}` : p}
            </button>
          )
        })}
      </div>
      {error && <p className="mt-3 text-[15px] text-amber-300">Casi. Primero agáchate, después cúbrete y al final afírmate.</p>}
      {fuera && (
        <button type="button" onClick={reiniciar} className="mt-4 min-h-12 w-full rounded-full bg-white text-[17px] font-bold text-black">
          Otra vez
        </button>
      )}
    </div>
  )
}

function Pregunta({ onListo }) {
  const q = useMemo(() => preguntaDelDia(), [])
  const [elegida, setElegida] = useState(null)
  return (
    <div>
      <p className="text-[15px] font-semibold text-white/70">Pregunta del día</p>
      <p className="mt-1 text-[21px] leading-snug font-bold">{q.p}</p>
      <div className="mt-4 grid gap-2.5">
        {q.ops.map((o, i) => {
          const marca = elegida === null ? '' : i === q.ok ? 'bg-[#3ddc84] text-black' : i === elegida ? 'bg-red-500/80' : 'opacity-50'
          return (
            <button key={o} type="button" disabled={elegida !== null} onClick={() => setElegida(i)} className={`min-h-14 rounded-2xl bg-white/10 px-4 text-left text-[17px] font-semibold ${marca}`}>
              {o}
            </button>
          )
        })}
      </div>
      {elegida !== null && (
        <>
          <p className="mt-3 text-[15px] leading-snug text-white/80">
            {elegida === q.ok ? '¡Correcto! ' : 'No era esa. '}
            {q.por}
          </p>
          <button type="button" onClick={() => onListo({ acerto: elegida === q.ok, bonoXp: elegida === q.ok ? 0 : -10 })} className="mt-4 min-h-12 w-full rounded-full bg-white text-[17px] font-bold text-black">
            Seguir
          </button>
        </>
      )}
    </div>
  )
}

function Mochila({ marcados, onListo }) {
  const [m, setM] = useState(() => new Set(marcados))
  const cambiar = (x) =>
    setM((s) => {
      const n = new Set(s)
      n.has(x) ? n.delete(x) : n.add(x)
      return n
    })
  return (
    <div>
      <p className="text-[15px] font-semibold text-white/70">Mochila de emergencia</p>
      <p className="mt-1 text-[21px] font-bold">Marca lo que ya tienes en casa</p>
      <ul className="mt-3 grid gap-2">
        {MOCHILA.map((x) => (
          <li key={x}>
            <button type="button" onClick={() => cambiar(x)} className={`flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[16px] font-semibold ${m.has(x) ? 'bg-[#3ddc84]/20 text-[#7dffb4]' : 'bg-white/10'}`}>
              <span className="text-[18px]">{m.has(x) ? '✓' : '○'}</span>
              {x}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[14px] text-white/60">
        {m.size} de {MOCHILA.length}. {m.size < MOCHILA.length ? 'Lo que falta, anótalo para comprarlo.' : '¡Completa!'}
      </p>
      <button type="button" onClick={() => onListo({ completa: m.size === MOCHILA.length, items: [...m] })} className="mt-3 min-h-12 w-full rounded-full bg-white text-[17px] font-bold text-black">
        Listo
      </button>
    </div>
  )
}

function Encuentro({ valor, onListo }) {
  const [t, setT] = useState(valor ?? '')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (t.trim().length >= 3) onListo({ encuentro: t.trim().slice(0, 80) })
      }}
    >
      <p className="text-[15px] font-semibold text-white/70">Punto de encuentro</p>
      <p className="mt-1 text-[21px] leading-snug font-bold">¿Dónde se juntan si la familia se separa?</p>
      <p className="mt-1 text-[15px] text-white/70">Un lugar abierto y conocido, cerca de la casa.</p>
      <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Ej: la plaza frente al colegio" className="mt-4 min-h-14 w-full rounded-2xl bg-white/10 px-4 text-[17px] text-white placeholder:text-white/40" maxLength={80} />
      <button type="submit" disabled={t.trim().length < 3} className="mt-3 min-h-12 w-full rounded-full bg-white text-[17px] font-bold text-black disabled:opacity-40">
        Guardar
      </button>
    </form>
  )
}

/** Celebración grande al subir de nivel: ZUMI festejando a pantalla completa. */
function SubidaDeNivel({ nivel, onSeguir, onCompartir }) {
  // ZUMI celebra con su voz justo cuando abre la boca en el clip (2,0 s)
  useEffect(() => {
    if (vozSilenciada()) return
    const a = new Audio(`${import.meta.env.BASE_URL}zumi/looks/voces/deportivo-celebra.mp3`)
    const t = setTimeout(() => a.play().catch(() => {}), 1080)
    return () => {
      clearTimeout(t)
      a.pause()
    }
  }, [])
  return (
    <div className="fixed inset-0 z-20 grid place-items-center bg-black/85 p-6 backdrop-blur" onClick={onSeguir}>
      <div className="juego-subida w-full max-w-sm text-center" onClick={(ev) => ev.stopPropagation()}>
        <video src={`${RUTA}deportivo-celebra.mp4`} autoPlay muted playsInline className="mx-auto aspect-[4/5] w-full rounded-[28px] object-cover" />
        <p className="mt-4 text-[15px] font-bold tracking-wide text-[#ffd23f]">¡SUBISTE DE NIVEL!</p>
        <p className="mt-1 text-[40px] leading-none font-black">Nivel {nivel.numero}</p>
        <p className="mt-1 text-[22px] font-bold">{nivel.titulo}</p>
        <div className="mt-5 grid gap-2.5">
          <button type="button" onClick={onCompartir} className="min-h-13 rounded-full bg-[#ffd23f] text-[17px] font-bold text-black">
            Compartir mi nivel
          </button>
          <button type="button" onClick={onSeguir} className="min-h-12 rounded-full bg-white/10 text-[16px] font-semibold">
            Seguir jugando
          </button>
        </div>
      </div>
    </div>
  )
}

/** Compartir el nivel: así más familias llegan a ZUMI. */
async function compartirNivel(nivel) {
  const texto = `Soy ${nivel.titulo} (nivel ${nivel.numero}) en ZUMI: me preparo para emergencias jugando con un panda rojo. ¿Me alcanzas?`
  const url = 'https://zumichile.com/'
  try {
    if (navigator.share) return void (await navigator.share({ title: 'ZUMI', text: texto, url }))
  } catch {
    return
  }
  try {
    await navigator.clipboard.writeText(`${texto} ${url}`)
    return 'copiado'
  } catch {
    return null
  }
}

export default function CuidaZumi({ onCerrar, ahora: climaAhora, horas }) {
  const clima = useMemo(() => climaDelDia({ ahora: climaAhora, horas }), [climaAhora, horas])
  const [subida, setSubida] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [e, setE] = useState(() => cargar())
  const [juego, setJuego] = useState(null) // id de la misión abierta (mini juego)
  const [premio, setPremio] = useState(null) // { xp, subioNivel, nivel, medallas }
  const [dia] = useState(() => esDeDia())
  const nivel = nivelDe(e.xp)
  const espera = animoDeZumi(e)
  const nombre = nombrePreferido()
  // En el juego ZUMI habla con su cara viva (la boca sigue su voz de verdad). Antes se veía un clip donde
  // decía otra cosa mientras sonaba la frase del premio, y la boca no calzaba.
  const [suena, setSuena] = useState(false)
  useEffect(() => alCambiarNarrador((n) => setSuena(Boolean(n.sonando))), [])
  const foto = dia ? 'deportivo-dia' : 'deportivo'

  useEffect(() => {
    guardarEstado(e)
  }, [e])
  useEffect(() => {
    const saludo = e.volviste
      ? `¡${nombre ? `${nombre}, v` : 'V'}olviste! Te extrañé. Vamos a prepararnos juntos.`
      : `¡Hola${nombre ? `, ${nombre}` : ''}! Cada misión que cumplimos nos deja más preparados.`
    hablar([saludo], { prioridad: 'respuesta' }).catch(() => {})
    const tecla = (ev) => ev.key === 'Escape' && onCerrar()
    addEventListener('keydown', tecla)
    return () => {
      removeEventListener('keydown', tecla)
      callar()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const celebrar = (r, extra = {}) => {
    const n = { ...r.estado }
    if (extra.encuentro) n.encuentro = extra.encuentro
    if (extra.items) n.mochila = extra.items
    setE(n)
    setPremio(r.ganado)
    ding(r.ganado.subioNivel)
    vibrar(r.ganado.subioNivel ? [60, 40, 60, 40, 120] : 40)
    const frases = [r.ganado.mision.frase]
    if (extra.rapido) frases.push('¡Y súper rápido!')
    if (r.ganado.subioNivel) frases.push(`¡Subiste a nivel ${r.ganado.nivel.numero}! Ahora eres ${r.ganado.nivel.titulo}.`)
    for (const m of r.ganado.medallas) frases.push(`Ganaste la medalla ${medalla(m).titulo}.`)
    hablar(frases, { prioridad: 'respuesta' }).catch(() => {})
    setTimeout(() => setPremio(null), 2600)
    if (r.ganado.subioNivel) setTimeout(() => setSubida(r.ganado.nivel), 1400)
  }

  const terminar = (id, extra = {}) => {
    if (id === 'agua' && clima.calor) extra = { ...extra, bonoXp: 10 } // con calor, el agua vale doble
    const r = cumplir(e, id, Date.now(), extra)
    setJuego(null)
    if (!r) return
    celebrar(r, extra)
  }
  const caja = cofre(e, Date.now(), clima)
  const reto = desafio(e)
  const reclamar = () => {
    const r = reclamarDesafio(e)
    if (r) celebrar(r)
  }
  const abrirElCofre = () => {
    const r = abrirCofre(e, Date.now(), clima)
    if (r) celebrar(r)
  }
  const compartir = async (nv) => {
    const r = await compartirNivel(nv)
    if (r === 'copiado') {
      setAviso('Copiado: pégalo en WhatsApp o donde quieras.')
      setTimeout(() => setAviso(null), 3000)
    }
  }

  const abrir = (m) => {
    if (!disponible(e, m)) return
    if (['saludar', 'agua', 'lluvia', 'frio'].includes(m.id)) return terminar(m.id)
    if (m.id === 'familia') {
      terminar('familia')
      setTimeout(() => {
        onCerrar()
        window.dispatchEvent(new CustomEvent('ac:abrir-funcion', { detail: 'familia' }))
      }, 2200)
      return
    }
    setJuego(m.id)
  }

  return createPortal(
    <div className="cuida-zumi fixed inset-0 z-[1200] overflow-y-auto bg-[#0b1020] text-white" role="dialog" aria-label="Cuida a ZUMI">
      <div className="mx-auto max-w-md px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
        {/* HUD: nivel, experiencia y racha */}
        <header className="flex items-center gap-3">
          <div className="juego-nivel grid size-14 shrink-0 place-items-center rounded-2xl text-[22px] font-black" aria-label={`Nivel ${nivel.numero}`}>
            {nivel.numero}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] leading-tight font-bold">{nivel.titulo}</p>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10">
              <div className="juego-xp h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round(nivel.progreso * 100)}%` }} />
            </div>
            <p className="mt-1 text-[12.5px] text-white/60">{nivel.hasta ? `${e.xp - nivel.desde} de ${nivel.hasta - nivel.desde} XP para el nivel ${nivel.numero + 1}` : `${e.xp} XP · nivel máximo`}</p>
          </div>
          <div className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-[15px] font-bold" aria-label={`Racha de ${e.racha} días`}>
            🔥 {e.racha}
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-[20px]">
            ×
          </button>
        </header>

        {/* ZUMI */}
        <div className="relative mt-4 aspect-[4/5] overflow-hidden rounded-[28px] bg-black">
          <img
            src={`${import.meta.env.BASE_URL}zumi/looks/${foto}.webp`}
            alt="ZUMI"
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: '50% 30%' }}
            draggable={false}
          />
          <ZumiCaraViva foto={foto} hablando={suena} style={{ objectPosition: '50% 30%' }} />
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-3">
            <span className="rounded-full bg-black/50 px-3 py-1 text-[14px] font-semibold backdrop-blur">ZUMI está {espera.texto.toLowerCase()}</span>
          </div>
          {disponible(e, MISIONES[0]) && (
            <button type="button" onClick={() => abrir(MISIONES[0])} className="absolute inset-0" aria-label="Saludar a ZUMI" />
          )}
          {premio && (
            <div className="juego-premio pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p className="juego-mas text-[44px] font-black text-[#ffd23f] drop-shadow-lg">+{premio.xp} XP</p>
                {premio.subioNivel && (
                  <p className="mt-2 rounded-2xl bg-black/60 px-4 py-2 text-[20px] font-bold backdrop-blur">
                    ¡Nivel {premio.nivel.numero}! {premio.nivel.titulo}
                  </p>
                )}
                {premio.medallas.map((m) => (
                  <p key={m} className="mt-2 rounded-2xl bg-black/60 px-4 py-2 text-[17px] font-bold backdrop-blur">
                    {medalla(m).icono} {medalla(m).titulo}
                  </p>
                ))}
              </div>
              <div className="juego-confeti" aria-hidden="true">
                {Array.from({ length: 18 }, (_, i) => (
                  <i key={i} style={{ '--i': i }} />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex gap-4">
          <Barra icono="⚡" nombre="Energía" valor={e.energia} color="#ffd23f" />
          <Barra icono="😊" nombre="Ánimo" valor={e.animo} color="#ff6fb1" />
        </div>

        {/* Cofre del día: se abre al cumplir todas las misiones diarias */}
        <button
          type="button"
          onClick={abrirElCofre}
          disabled={!caja.listo}
          className={`mt-5 flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ${caja.listo ? 'juego-cofre-listo' : 'bg-white/6'}`}
        >
          <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-[26px] ${caja.listo ? 'juego-cofre-salta' : ''}`}>{caja.abierto ? '✨' : '🎁'}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] leading-tight font-bold">{caja.abierto ? 'Cofre abierto hoy' : caja.listo ? '¡Abre el cofre del día!' : 'Cofre del día'}</span>
            <span className="mt-0.5 block text-[14px] text-white/65">
              {caja.abierto ? 'Mañana hay otro. Tu racha lo hace más grande.' : caja.listo ? 'Toca para abrirlo' : `Cumple las misiones diarias: ${caja.hechas} de ${caja.total}`}
            </span>
            {!caja.abierto && (
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[#ffd23f] transition-[width] duration-700" style={{ width: `${(caja.hechas / Math.max(1, caja.total)) * 100}%` }} />
              </span>
            )}
          </span>
        </button>

        {/* Desafío de la semana */}
        <button type="button" onClick={reclamar} disabled={!reto.listo} className={`mt-2.5 flex w-full items-center gap-3 rounded-2xl p-3.5 text-left ${reto.listo ? 'juego-cofre-listo' : 'bg-white/6'}`}>
          <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-[26px] ${reto.listo ? 'juego-cofre-salta' : ''}`}>{reto.reclamado ? '✅' : '⭐'}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] font-bold tracking-wide text-[#ffd23f]">DESAFÍO DE LA SEMANA</span>
            <span className="block text-[17px] leading-tight font-bold">{reto.titulo}</span>
            <span className="mt-0.5 block text-[14px] text-white/65">
              {reto.reclamado ? `¡Cumplido! El lunes llega un desafío nuevo.` : reto.listo ? `¡Lo lograste! Toca para ganar ${reto.xp} XP` : `${reto.sub} · ${reto.cuenta} de ${reto.meta}`}
            </span>
            {!reto.reclamado && (
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[#b9a4ff] transition-[width] duration-700" style={{ width: `${(reto.cuenta / reto.meta) * 100}%` }} />
              </span>
            )}
          </span>
          {!reto.reclamado && !reto.listo && <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[13px] font-bold">+{reto.xp} XP</span>}
        </button>

        {/* Misiones */}
        <h2 className="mt-6 text-[19px] font-bold">Misiones</h2>
        <ul className="mt-2.5 space-y-2.5">
          {misionesDeHoy(clima).map((m) => {
            const libre = disponible(e, m)
            const doble = m.id === 'agua' && clima.calor
            return (
              <li key={m.id}>
                <button type="button" onClick={() => abrir(m)} disabled={!libre} className={`juego-mision flex min-h-[4.5rem] w-full items-center gap-3 rounded-2xl p-3.5 text-left ${libre ? '' : 'opacity-60'}`}>
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/10 text-[24px]">{ICONO[m.id]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] leading-tight font-bold">{m.titulo}</span>
                    <span className="mt-0.5 block text-[14px] leading-snug text-white/65">{m.id === 'encuentro' && e.encuentro ? e.encuentro : doble ? `Hoy hace calor (${Math.round(clima.max)}°): vale doble` : m.sub}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold ${libre ? 'bg-[#ffd23f] text-black' : 'bg-white/10 text-white/70'}`}>{libre ? `+${doble ? m.xp * 2 : m.xp} XP${doble ? ' ×2' : ''}` : `✓ ${textoEspera(e, m)}`}</span>
                </button>
              </li>
            )
          })}
        </ul>

        {/* Medallas */}
        <h2 className="mt-6 text-[19px] font-bold">Medallas</h2>
        <ul className="mt-2.5 grid grid-cols-3 gap-2.5">
          {TODAS_LAS_MEDALLAS.map((id) => {
            const tiene = e.medallas.includes(id)
            return (
              <li key={id} className={`rounded-2xl p-3 text-center ${tiene ? 'bg-white/12' : 'bg-white/5 opacity-45'}`}>
                <span className={`block text-[28px] ${tiene ? '' : 'grayscale'}`}>{medalla(id).icono}</span>
                <span className="mt-1 block text-[12.5px] leading-tight font-semibold">{medalla(id).titulo}</span>
              </li>
            )
          })}
        </ul>
        <button type="button" onClick={() => compartir(nivel)} className="mt-5 min-h-13 w-full rounded-full bg-white/10 text-[16px] font-bold active:bg-white/20">
          Compartir mi nivel: {nivel.titulo}
        </button>
        {aviso && <p className="mt-2 text-center text-[14px] text-[#7dffb4]">{aviso}</p>}
        <p className="mt-5 text-center text-[13px] leading-snug text-white/50">ZUMI nunca se enferma. Si no vienes por unos días, solo le da sueño. Las alertas y el SOS funcionan siempre, juegues o no.</p>
      </div>

      {subida && <SubidaDeNivel nivel={subida} onSeguir={() => setSubida(null)} onCompartir={() => compartir(subida)} />}

      {/* Mini juego */}
      {juego && (
        <div className="fixed inset-0 z-10 grid items-end bg-black/70 backdrop-blur-sm" onClick={() => setJuego(null)}>
          <div className="mx-auto w-full max-w-md rounded-t-[28px] bg-[#141a2e] p-5 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(ev) => ev.stopPropagation()}>
            {juego === 'simulacro' && <Simulacro onListo={(x) => terminar('simulacro', x)} />}
            {juego === 'quiz' && <Pregunta onListo={(x) => terminar('quiz', x)} />}
            {juego === 'mochila' && <Mochila marcados={e.mochila} onListo={(x) => terminar('mochila', x)} />}
            {juego === 'encuentro' && <Encuentro valor={e.encuentro} onListo={(x) => terminar('encuentro', x)} />}
            <button type="button" onClick={() => setJuego(null)} className="mt-3 min-h-11 w-full text-[15px] text-white/60">
              Ahora no
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
