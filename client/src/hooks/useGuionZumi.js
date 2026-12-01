// El director de ZUMI: decide CUÁNDO habla (el guion decide qué). Un solo reloj para toda la
// conversación por iniciativa propia, así nada se pisa:
//   - Solo habla cuando su portada está a la vista, la app está abierta y ninguna otra pantalla
//     (llamada, paseo, ruta, aviso) está conversando.
//   - Nunca interrumpe: espera a que termine cualquier frase (suya o de otra pantalla) y deja una pausa.
//   - Después de una pregunta deja tiempo para que respondas; si no respondes, la primera vez te enseña
//     cómo hacerlo (el micrófono) y sigue.
//   - El ritmo baja si no tocas nada: 18–28 s si estás usando la app, 40–55 s después de 2 minutos sin
//     tocar, y 90–120 s después de 6 minutos. Entre frase y frase hace sonidos y gestos (no gastan voz).
//   - Sin permiso de sonido todavía (en la web, antes del primer toque) el saludo se lee en el globo y
//     se dice en voz alta apenas tocas la pantalla.
import { useCallback, useEffect, useRef, useState } from 'react'
import { alCambiarNarrador, hablar, ocupado, msDesdeUltimaVoz } from '../services/narrador'
import { apertura, contextoGuion, ensenarMicrofono, insistirSaludo, retorno, siguienteTurno, soltarSaludo } from '../services/guionZumi'
import { sonar } from '../services/sonidosZumi'
import { datosPropios, historiaDeComuna } from '../services/datoLugar'

const nativo = () => Boolean(window.Capacitor?.isNativePlatform?.())
const puedeSonar = () => nativo() || navigator.userActivation?.hasBeenActive !== false
const entre = (a, b) => a + Math.random() * (b - a)

export function useGuionZumi({ datos, quien, animo, visible, pausa, conversando, onCerrarSaludo, onGesto, onPregunta, onEscena, hayMicrofono, escenas }) {
  const [dicho, setDicho] = useState(null)
  const [textoApertura, setTextoApertura] = useState(null)
  // Historia y cultura de la comuna (llega del servidor; el saludo la espera unos segundos)
  const [historia, setHistoria] = useState(null)
  const cut = datos.comuna?.cut
  useEffect(() => {
    let vivo = true
    setHistoria(null)
    historiaDeComuna(datos.comuna).then((h) => vivo && setHistoria(h))
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cut])
  const ctxRef = useRef(null)
  ctxRef.current = contextoGuion(datos, { quien, animo, historia: historia ?? [], propios: datosPropios(datos) })
  const historiaLista = useRef(false)
  historiaLista.current = historia !== null
  const montado = useRef(Date.now())
  const props = useRef({})
  props.current = { visible, pausa, conversando, onCerrarSaludo, onGesto, onPregunta, onEscena, hayMicrofono, escenas }

  const mem = useRef({ paso: 0, dichos: new Set() })
  const estado = useRef({
    abierto: false, // ya dijo el saludo de apertura
    aperturaEn: 0,
    proximo: 0, // hora del próximo turno
    ultimoToque: Date.now(),
    pregunta: null, // { texto, en }
    ensenoMic: false,
    insistio: false,
    misFrases: null,
  })

  // Lo que está diciendo ahora (frase por frase) va al globo
  useEffect(
    () =>
      alCambiarNarrador((e) => {
        const mias = estado.current.misFrases
        if (e.hablando && mias && e.frases === mias && e.frase >= 0) {
          const f = mias[e.frase]
          setDicho(typeof f === 'string' ? f : (f?.texto ?? null))
        }
      }),
    [],
  )

  /** ZUMI dice algo por iniciativa propia (nunca encima de otra voz). Devuelve true si lo dijo. */
  const decir = useCallback(async (frases, { gesto, prioridad = 'ambiente', esperar = false } = {}) => {
    if (!frases?.length) return false
    // por iniciativa propia nunca encima de otra voz ni de otra pantalla (y el globo no adelanta nada)
    if (prioridad === 'ambiente' && (msDesdeUltimaVoz() === 0 || ocupado())) return false
    if (gesto) props.current.onGesto?.(gesto)
    setDicho(frases[0])
    estado.current.misFrases = frases
    const ok = await hablar(frases, { prioridad, esperar })
    return ok
  }, [])

  const programar = (ms) => (estado.current.proximo = Date.now() + ms)
  const ritmo = () => {
    const quieto = Date.now() - estado.current.ultimoToque
    const k = ctxRef.current.noche ? 1.5 : 1
    if (quieto < 120_000) return entre(18_000, 28_000) * k
    if (quieto < 360_000) return entre(40_000, 55_000) * k
    return entre(90_000, 120_000) * k
  }

  // Cada toque cuenta como «estás aquí» (el ritmo sube) y, en la web, habilita el sonido
  useEffect(() => {
    const f = () => (estado.current.ultimoToque = Date.now())
    window.addEventListener('pointerdown', f, { capture: true, passive: true })
    return () => window.removeEventListener('pointerdown', f, { capture: true })
  }, [])

  // El reloj del director: revisa cada segundo si es su turno
  useEffect(() => {
    let vivo = true
    let ocupadoTurno = false
    const tic = async () => {
      if (!vivo || ocupadoTurno) return
      const p = props.current
      const s = estado.current
      const c = ctxRef.current
      if (!p.visible() || document.hidden || p.pausa || ocupado()) return
      if (msDesdeUltimaVoz() < 2500) return // respira entre una frase y otra (aunque sea de otra pantalla)

      // 1. Apertura
      if (!s.abierto) {
        if (!historiaLista.current && Date.now() - montado.current < 4500) return
        const a = apertura(c)
        for (const u of a.usadas ?? []) mem.current.dichos.add(u)
        if (!s.aperturaEn) {
          s.aperturaEn = Date.now()
          // en el globo, una frase a la vez (todo junto tapaba a ZUMI); el resto llega mientras habla
          setDicho(typeof a.frases[0] === 'string' ? a.frases[0] : (a.frases[0]?.texto ?? null))
          setTextoApertura(a.frases.join(' '))
          p.onGesto?.(a.gesto)
        }
        if (!puedeSonar()) {
          // sin sonido aún: espera el primer toque (hasta 2 minutos); si no llega, sigue con gestos
          if (Date.now() - s.aperturaEn < 120_000) return
          s.abierto = true
          programar(ritmo())
          return
        }
        s.abierto = true
        ocupadoTurno = true
        const ok = await decir(a.frases, { gesto: a.gesto })
        ocupadoTurno = false
        if (ok && a.pregunta) {
          s.pregunta = { texto: a.pregunta, en: Date.now() }
          p.onPregunta?.(a.pregunta)
        }
        programar(ritmo() + (a.pregunta ? 12_000 : 0))
        return
      }

      // 2. El saludo del día espera tu respuesta: un recordatorio y, si no contestas, se despide
      if (p.conversando) {
        // cuenta desde lo último que hiciste: si estás tocando los botones del saludo, ZUMI no te apura
        const espera = Date.now() - Math.max(s.aperturaEn, s.ultimoToque)
        if (s.pregunta && s.ultimoToque > s.pregunta.en) s.pregunta = null
        if (espera > 40_000 && !s.insistio) {
          s.insistio = true
          ocupadoTurno = true
          await decir([insistirSaludo()], { gesto: 'senalar' })
          ocupadoTurno = false
        } else if (espera > 95_000) {
          ocupadoTurno = true
          await decir([soltarSaludo()], { gesto: 'saludo' })
          ocupadoTurno = false
          p.onCerrarSaludo?.()
          programar(ritmo())
        }
        return
      }

      if (Date.now() < s.proximo) return

      // 3. Preguntó y no respondiste (ni tocaste nada): la primera vez te enseña a responder
      if (s.pregunta && s.ultimoToque > s.pregunta.en) s.pregunta = null
      if (s.pregunta && !s.ensenoMic && Date.now() - s.pregunta.en > 15_000) {
        s.ensenoMic = true
        s.pregunta = null
        ocupadoTurno = true
        await decir([ensenarMicrofono(p.hayMicrofono)], { gesto: 'senalar' })
        ocupadoTurno = false
        programar(ritmo())
        return
      }
      s.pregunta = null

      // 4. El siguiente turno de la ronda
      const t = siguienteTurno(c, mem.current, { escenas: p.escenas })
      if (t.tipo === 'sonido') {
        if (t.gesto) p.onGesto?.(t.gesto)
        if (t.globo) setDicho(t.globo)
        sonar(t.sonido)
        programar(ritmo() / 2)
        return
      }
      if (t.tipo === 'escena') {
        p.onEscena?.(t.escena)
        // ZUMI actúa la escena y la cuenta con su voz (el video va sin sonido)
        const texto = p.escenas?.[t.escena]?.texto
        if (texto) decir([texto])
        programar(ritmo())
        return
      }
      ocupadoTurno = true
      const ok = await decir(t.frases, { gesto: t.gesto })
      ocupadoTurno = false
      // la oferta del plan pagado se dice una vez al día como máximo
      if (ok && t.plan) {
        try {
          localStorage.setItem('zumi:venta-plan', new Date().toDateString())
        } catch {
          /* sin almacenamiento */
        }
      }
      if (ok && t.pregunta) {
        s.pregunta = { texto: t.pregunta, en: Date.now() }
        p.onPregunta?.(t.pregunta)
      }
      programar(ritmo() + (t.pregunta ? 12_000 : 0))
    }
    const id = setInterval(tic, 1000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [decir])

  // 5. Retorno: si te fuiste más de minuto y medio, al volver te saluda y te cuenta si cambió algo
  useEffect(() => {
    let fuera = 0
    let tempAntes = null
    const f = () => {
      if (document.hidden) {
        fuera = Date.now()
        tempAntes = ctxRef.current.t
        return
      }
      if (!fuera || Date.now() - fuera < 90_000 || !estado.current.abierto) return
      fuera = 0
      estado.current.ultimoToque = Date.now()
      setTimeout(() => {
        if (!props.current.visible() || props.current.pausa || ocupado()) return
        const r = retorno(ctxRef.current, tempAntes)
        sonar(r.sonido)
        decir(r.frases, { gesto: r.gesto }).then(() => programar(ritmo()))
      }, 900)
    }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decir])

  /** La persona respondió (con audio o tocando una pregunta): ZUMI no insiste con el micrófono. */
  const respondio = useCallback(() => {
    estado.current.pregunta = null
    estado.current.ensenoMic = true
    estado.current.abierto = true // ya están conversando: el saludo de apertura sobra
    estado.current.ultimoToque = Date.now()
    programar(ritmo() + 8000)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return { dicho, setDicho, decir, respondio, textoApertura }
}
