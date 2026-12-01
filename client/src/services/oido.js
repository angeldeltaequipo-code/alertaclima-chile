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
