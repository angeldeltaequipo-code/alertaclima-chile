// El oído de ZUMI: reconoce lo que dices mientras mantienes apretado el botón (como un audio de WhatsApp).
// - En la app de Android usa el reconocedor de voz del teléfono (plugin nativo): el del navegador no existe
//   dentro de la app.
// - En el navegador (web, iPhone) usa el reconocimiento de voz del navegador.
import { Capacitor } from '@capacitor/core'

const nativo = () => Capacitor.isNativePlatform?.() === true
const WebSR = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null)

/** ¿Este teléfono puede escuchar? (en la app nativa se confirma al empezar) */
export const hayOido = () => nativo() || Boolean(WebSR())

/**
 * Crea un oído. `alParcial(texto)` recibe lo que va entendiendo. `empezar()` abre el micrófono y
 * `terminar()` lo cierra y devuelve todo lo que entendió ('' si nada).
 */
export function crearOido({ alParcial = () => {}, idioma = 'es-CL' } = {}) {
  let texto = ''
  if (nativo()) {
    let plugin = null
    let escucha = null
    return {
      async empezar() {
        const m = await import('@capacitor-community/speech-recognition')
        plugin = m.SpeechRecognition
        const { available } = await plugin.available().catch(() => ({ available: false }))
        if (!available) throw new Error('Este teléfono no tiene reconocimiento de voz.')
        let p = await plugin.checkPermissions().catch(() => null)
        if (p?.speechRecognition !== 'granted') p = await plugin.requestPermissions()
        if (p?.speechRecognition !== 'granted') throw new Error('Necesito permiso para usar el micrófono.')
        escucha = await plugin.addListener('partialResults', (d) => {
          const t = d?.matches?.[0]
          if (t) {
            texto = t
            alParcial(t)
          }
        })
        await plugin.start({ language: idioma, maxResults: 1, partialResults: true, popup: false })
      },
      async terminar() {
        await plugin?.stop().catch(() => {})
        // el último resultado puede llegar justo después de soltar
        await new Promise((ok) => setTimeout(ok, 350))
        await escucha?.remove?.()
        return texto.trim()
      },
      cancelar() {
        plugin?.stop().catch(() => {})
        escucha?.remove?.()
        texto = ''
      },
    }
  }
  const SR = WebSR()
  let r = null
  let fin = null
  return {
    async empezar() {
      if (!SR) throw new Error('Tu navegador no permite hablarle a ZUMI. Prueba con Chrome.')
      r = new SR()
      r.lang = idioma
      r.interimResults = true
      r.continuous = true
      const termino = new Promise((ok) => (fin = ok))
      r.onresult = (ev) => {
        texto = Array.from(ev.results)
          .map((x) => x[0].transcript)
          .join(' ')
          .trim()
        alParcial(texto)
      }
      r.onend = () => fin?.()
      r.onerror = () => fin?.()
      r.termino = termino
      r.start()
    },
    async terminar() {
      if (!r) return ''
      try {
        r.stop()
      } catch {
        /* ya estaba detenido */
      }
      await Promise.race([r.termino, new Promise((ok) => setTimeout(ok, 1500))])
      return texto.trim()
    },
    cancelar() {
      try {
        r?.abort()
      } catch {
        /* nada */
      }
      texto = ''
    },
  }
}

/**
 * Un turno de la llamada en la app de Android: abre el micrófono, escucha hasta que la persona se
 * calla y devuelve lo que dijo. Así ZUMI conversa sin tener que mantener apretado nada, como en Duet.
 * Devuelve { stop(), abort(), termino } donde `termino` es una promesa con el texto ('' si no oyó nada)
 * o un error con `permiso: true` si el teléfono no dio permiso al micrófono.
 */
export function escucharTurnoNativo({ alParcial = () => {}, idioma = 'es-CL', silencioMs = 1300, esperaMs = 7000, maxMs = 25000 } = {}) {
  let texto = ''
  let plugin = null
  const escuchas = []
  let listo = false
  let ok
  let falla
  const termino = new Promise((a, b) => {
    ok = a
    falla = b
  })
  let reloj = null
  let parado = false // Android ya detectó el fin de la frase
  const tope = setTimeout(() => cerrar(), maxMs)
  const programar = (ms) => {
    clearTimeout(reloj)
    reloj = setTimeout(() => cerrar(), ms)
  }
  async function soltar() {
    clearTimeout(reloj)
    clearTimeout(tope)
    await plugin?.stop().catch(() => {})
    for (const e of escuchas) await e?.remove?.().catch?.(() => {})
  }
  async function cerrar({ cancelado = false } = {}) {
    if (listo) return
    listo = true
    await soltar()
    ok(cancelado ? '' : texto.trim())
  }
  ;(async () => {
    try {
      const m = await import('@capacitor-community/speech-recognition')
      plugin = m.SpeechRecognition
      const { available } = await plugin.available().catch(() => ({ available: false }))
      if (!available) throw Object.assign(new Error('Este teléfono no tiene reconocimiento de voz.'), { sinOido: true })
      let p = await plugin.checkPermissions().catch(() => null)
      if (p?.speechRecognition !== 'granted') p = await plugin.requestPermissions().catch(() => null)
      if (p?.speechRecognition !== 'granted')
        throw Object.assign(new Error('Necesito permiso para usar el micrófono.'), { permiso: true })
      if (listo) return
      escuchas.push(
        await plugin.addListener('partialResults', (d) => {
          const t = d?.matches?.[0]
          if (!t || listo) return
          texto = t
          alParcial(t)
          // cuando deja de hablar un ratito, se terminó su turno
          programar(parado ? 250 : silencioMs)
        }),
      )
      escuchas.push(
        await plugin.addListener('listeningState', (d) => {
          // Android detectó el fin de la frase: espera el último resultado y cierra el turno
          if (d?.status === 'stopped' && !listo) {
            parado = true
            programar(texto ? 450 : 900)
          }
        }),
      )
      if (listo) return soltar()
      // si no dice nada en unos segundos, cuenta como silencio
      programar(esperaMs)
      await plugin.start({ language: idioma, maxResults: 1, partialResults: true, popup: false })
    } catch (e) {
      if (listo) return
      listo = true
      await soltar()
      falla(e)
    }
  })()
  return {
    termino,
    /** termina el turno ya, con lo que alcanzó a oír */
    stop: () => cerrar(),
    /** lo descarta */
    abort: () => cerrar({ cancelado: true }),
  }
}

/** ¿Este teléfono es la app nativa (Android/iPhone) y no el navegador? */
export const esAppNativa = nativo
