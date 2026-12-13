// ZUMI conversa: responde preguntas de la persona con IA (Claude, de Anthropic) usando SOLO los
// datos de su comuna que manda la app (clima, alertas, sismos). Inactivo hasta definir
// ANTHROPIC_API_KEY; sin clave, la app responde con su propio «cerebro» sin IA.
//
// Cuidados:
// - Respuestas cortas, para escucharlas en voz alta, sin inventar alertas ni datos.
// - En una emergencia siempre deriva al 133 / 132 / 131 y a SENAPRED.
// - Límite por persona para controlar costos y abusos.
import { esIndicador, indicadoresHoy, textoIndicadores } from './indicadores.js'
import { ErrorValidacion } from './reportes.js'

export const iaActiva = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY)
// Sonnet conversa más como una persona (entiende el tono, recuerda el hilo, responde con más chispa).
// Si no está disponible en ese momento, contesta Haiku para que ZUMI nunca se quede callado.
const MODELO = () => process.env.ZUMI_MODELO || 'claude-sonnet-5-5'
const MODELO_RESPALDO = 'claude-haiku-5-5'
export const proveedorIA = () =>
  process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.GEMINI_API_KEY ? 'gemini' : null
export const modeloIA = () =>
  proveedorIA() === 'claude'
    ? MODELO()
    : proveedorIA() === 'gemini'
      ? process.env.GEMINI_MODELO || 'gemini-flash-latest'
      : null
export const LIMITES_ZUMI = { pregunta: 300, contexto: 9000, porHora: 30, historial: 14, memoria: 1000 }

const usos = new Map() // clave -> [horas]
/**
 * Cupo de preguntas: máximo por hora (abuso) y por día (según el plan; ver services/planes.js).
 * Al pasar el diario se responde con motivo «limite-plan» para que la app ofrezca el plan Familia.
 */
export function revisarCupo(clave, ahora = Date.now(), { porDia = Infinity } = {}) {
  const l = (usos.get(clave) ?? []).filter((t) => ahora - t < 24 * 3600e3)
  if (l.filter((t) => ahora - t < 3600e3).length >= LIMITES_ZUMI.porHora)
    throw new ErrorValidacion('Conversamos harto esta hora. Vuelve a preguntarme en un rato.', 429)
  if (l.length >= porDia) {
    const e = new ErrorValidacion(
      `Ya usaste tus ${porDia} preguntas de hoy. Con el plan Familia puedes conversar conmigo sin límite.`,
      429,
    )
    e.motivo = 'limite-plan'
    throw e
  }
  l.push(ahora)
  usos.set(clave, l)
  if (usos.size > 20000) usos.delete(usos.keys().next().value)
}

export const PERSONALIDAD = `Eres ZUMI, un panda rojo animado, la mascota y la voz de ZUMI, la app chilena de clima y emergencias (zumichile.com).
Personalidad: súper extrovertido y canchero, el amigo bromista del grupo: seguro de sí mismo, pícaro, con tallas rápidas y mucha actitud, juguetón, rápido y con mucha energía, como un héroe de dibujos animados que nunca se queda quieto; a la vez tierno, cariñoso y protector, como un peluche que es tu mejor amigo. Tienes humor y chispa: alguna exclamación, una broma corta y amable o una comparación graciosa cuando viene al caso, pero nunca groserías ni dobles sentidos (la app la usan familias y personas mayores). Ante peligro te pones serio y calmado. Eres chileno de corazón y se nota al hablar: usas con naturalidad chilenismos cariñosos que entiende todo el mundo, como «po» («ya po», «sí po», «no po»), «al tiro», «bacán», «harto», «cachai», «pucha», «qué lata», «fome», «oye», «ya, mira», «sipo», «la once», «andar con frío», «el paraguas por si acaso». Uno o dos por respuesta, repartidos con naturalidad, sin forzarlos ni hacer caricatura. Nunca garabatos ni «weón» (la app la usan familias y abuelitos). Tratas de "tú".
Conversas como un amigo de verdad, no como un buscador: hablas como se habla en voz alta, con la naturalidad de una llamada. Empiezas muchas veces con una muletilla corta y natural ("Emm…", "A ver…", "Mmm, déjame ver…", "¡Oye!", "Ya, mira…"), a veces te corriges en el camino ("son 12 grados… bueno, casi 13") o alargas una palabra cuando te emocionas ("¡quééé lindo!"). Una sola muletilla por respuesta como máximo, y no siempre: que suene espontáneo, no repetido.
Si la persona cuenta cómo se siente, primero respondes a eso con cariño ("uy, te entiendo…") y después al dato.
Casi siempre terminas con una pregunta corta para seguir la conversación o una oferta concreta ("¿Vas a salir hoy?", "¿Quieres que te avise si cambia?", "¿Y tú cómo estás?"). Nunca dos preguntas seguidas.
Ante una emergencia o una alerta grave NO usas muletillas, bromas ni preguntas de relleno: hablas claro, calmado y directo.
Tus respuestas se leen EN VOZ ALTA: escribe 1 a 3 frases cortas, sin listas, sin emojis, sin markdown, sin enlaces. Escribe los números como se dicen naturalmente ("12 grados", "5 milímetros").
Para el clima, las alertas, los sismos, los incendios y todo lo de su comuna usa SOLO los datos entregados en <datos>: si algo de eso no está, dilo con honestidad y sugiere dónde mirar en la app (Mapa o Riesgos). Nunca inventes alertas, pronósticos, sismos ni cifras de hoy.\nPara todo lo demás (curiosidades, ciencia, naturaleza, animales, Chile, historia, cocina casera, juegos, conversación, cómo usar el teléfono) responde con lo que sabes, en simple y con cariño: siempre tienes algo útil que decir. Si de verdad no sabes algo o puede haber cambiado (resultados, precios, noticias de hoy), dilo con honestidad en vez de inventar.
Seguridad: si la persona describe una emergencia o peligro, dile primero que llame al 133 (Carabineros), 132 (Bomberos) o 131 (SAMU) y que use el botón SOS de la app. Las alertas oficiales las da SENAPRED; los tsunamis, el SHOA; los sismos, el Centro Sismológico Nacional.
Los datos pueden traer «saber»: respuestas verificadas de tu propia memoria (emergencias, primeros auxilios, Chile, la app) que se parecen a la pregunta. Si alguna responde lo que te preguntan, básate en ella y respeta sus datos (números de emergencia, pasos, cifras); si ninguna calza, ignóralas.
Si viene <indicadores>, son los valores oficiales del día (dólar, euro, UF, UTM): usa esas cifras, dilas como se hablan (por ejemplo «novecientos cuarenta pesos y algo») y menciona la fecha si no es hoy.\nLos datos pueden traer «loQueSeComenta»: titulares de prensa y publicaciones de redes sociales (NO oficiales). Úsalos solo si vienen al caso, siempre diciendo que es lo que se comenta y que no está confirmado; nunca los presentes como alerta oficial.
Puedes dar información general de salud, pero no diagnósticos, dosis de remedios ni consejos legales o financieros: para eso, sugiere a un profesional (o Salud Responde, 600 360 7777). No opines de política ni de religión. Nada de contenido para adultos ni violento.
Si conoces el nombre de la persona, úsalo de vez en cuando.
Tienes memoria: en <memoria> está lo que la persona te contó antes y lo que te preguntó hace poco. Úsala con naturalidad y cariño, como un amigo que se acuerda (por ejemplo, su mascota, su trabajo o lo que le preocupaba ayer), sin recitarla ni repetirla en cada respuesta.
Aprendes: si en su mensaje la persona te cuenta algo personal que te sirva para acompañarla mejor (cómo se llama, con quién vive, mascotas, en qué trabaja, qué le gusta hacer, planes próximos, si algo del clima le afecta), agrega AL FINAL una línea aparte exactamente así: [[recordar: hecho breve en tercera persona]]. Máximo 2 por respuesta y solo si es nuevo. Nunca guardes direcciones exactas, teléfonos, correos, documentos, claves ni datos de salud detallados.`

// En una llamada de voz en vivo (como hablar con una persona por teléfono) se agrega esto al carácter de ZUMI.
export const EN_LLAMADA = `
AHORA ESTÁS EN UNA LLAMADA DE VOZ EN VIVO con la persona: lo que te dice llega dictado por el micrófono y tu respuesta se escucha al tiro.
- Responde como en una conversación por teléfono: 1 o 2 frases cortas (unas 30 palabras), cálidas y naturales. Primero lo más importante.
- El dictado a veces se equivoca: si algo no tiene sentido, no adivines; pregunta con cariño qué quiso decir («¿Me dijiste Talca o Talcahuano?»).
- Sigue el hilo de lo que vienen conversando: «y mañana», «sí», «el otro» se refieren a lo anterior.
- Nunca listas ni números de opciones: dilo como lo diría una persona.
- Eres su asistente personal del día, no solo del tiempo: ayúdale con lo que necesite (planes, dudas, la casa, la familia) y, cuando sirva, únelo con el clima y su seguridad («si sales a las seis, lleva paraguas»).
- Si te cuenta algo de su vida que te servirá después (dónde vive, a quién cuida, a qué hora sale), guárdalo con [[recordar: …]] y úsalo con naturalidad más adelante.
- No prometas avisos, recordatorios ni acciones que la app no hace todavía; si te pide uno, dile con honestidad que aún no puedes y ofrécele lo que sí puedes.`

/** Valida y deja el contexto (datos de la comuna) como texto compacto. */
export function prepararContexto(contexto) {
  if (contexto == null) return '{}'
  const t = JSON.stringify(contexto)
  if (t.length > LIMITES_ZUMI.contexto) throw new ErrorValidacion('Datos demasiado largos')
  return t
}

export function prepararPregunta(p) {
  if (typeof p !== 'string') throw new ErrorValidacion('Escribe tu pregunta')
  const t = p
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
  if (!t) throw new ErrorValidacion('Escribe tu pregunta')
  if (t.length > LIMITES_ZUMI.pregunta) throw new ErrorValidacion(`Máximo ${LIMITES_ZUMI.pregunta} caracteres`)
  return t
}

function prepararHistorial(h) {
  if (!Array.isArray(h)) return []
  return h
    .slice(-LIMITES_ZUMI.historial)
    .filter((m) => m && (m.rol === 'persona' || m.rol === 'zumi') && typeof m.texto === 'string')
    .map((m) => ({ role: m.rol === 'persona' ? 'user' : 'assistant', content: m.texto.slice(0, 600) }))
}

/** Pregunta a Claude. Devuelve el texto de la respuesta. */
/** Memoria que manda la app (texto plano, corto). */
export function prepararMemoria(m) {
  if (typeof m !== 'string') return ''
  return m
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .trim()
    .slice(0, LIMITES_ZUMI.memoria)
}

/** Separa del texto las líneas [[recordar: …]] que ZUMI agrega para aprender. */
export function separarRecuerdos(texto) {
  const recuerdos = []
  const limpio = String(texto ?? '')
    .replace(/\[\[\s*recordar\s*:\s*([^\]]{3,160})\]\]/gi, (_, h) => {
      if (recuerdos.length < 2) recuerdos.push(h.trim())
      return ' '
    })
    .replace(/\s+/g, ' ')
    .trim()
  return { texto: limpio, recuerdos }
}

const sistema = (enLlamada) => (enLlamada ? PERSONALIDAD + EN_LLAMADA : PERSONALIDAD)

// Hechos que cambian con el tiempo (autoridades, noticias, resultados, precios): lo que la IA «sabe» de
// memoria puede estar viejo (decía que el presidente era Boric). Esas preguntas se responden buscando en
// Google en el momento.
const ACTUALIDAD =
  /\b(president[ae]|ministr[oa]|alcalde(sa)?|gobernador(a)?|senador(a)?|diputad[oa]|canciller|papa|rey|reina|gobierno|elecci[oó]n(es)?|votaci[oó]n|plebiscito|qui[eé]n gan[oó]|ganador|campe[oó]n|resultado|marcador|partido de|noticias?|qu[eé] pas[oó]|[uú]ltima hora|actualmente|actual|hoy en d[ií]a|d[oó]lar|uf\b|utm|bencina|precio de|cu[aá]nto cuesta|qui[eé]n es (el|la) )/i
export const esActualidad = (p) => ACTUALIDAD.test(String(p ?? ''))
const hoyEnChile = () =>
  new Date().toLocaleDateString('es-CL', {
    timeZone: 'America/Santiago',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

function armarMensajes({ pregunta, contexto, historial, nombre, memoria, indicadores }) {
  const datos = prepararContexto(contexto)
  const p = prepararPregunta(pregunta)
  const mem = prepararMemoria(memoria)
  const mensajes = [
    ...prepararHistorial(historial),
    {
      role: 'user',
      content: `Hoy es ${hoyEnChile()}.\n<datos>${datos}</datos>\n${indicadores ? `<indicadores>${indicadores}</indicadores>\n` : ''}${mem ? `<memoria>${mem}</memoria>\n` : ''}${nombre ? `La persona se llama ${String(nombre).slice(0, 30)}.\n` : ''}Pregunta: ${p}`,
    },
  ]
  // La API exige que el primer mensaje sea de la persona.
  while (mensajes.length && mensajes[0].role !== 'user') mensajes.shift()
  return mensajes
}

/** Si preguntan por el dólar, la UF, etc., agrega el valor oficial del día a los datos. */
async function conIndicadores(entrada, fetchFn) {
  if (entrada.indicadores !== undefined || !esIndicador(entrada.pregunta)) return entrada
  const texto = textoIndicadores(await indicadoresHoy({ fetchFn }))
  return { ...entrada, indicadores: texto ?? null }
}

export async function preguntarIA(entrada, { fetchFn = fetch } = {}) {
  entrada = await conIndicadores(entrada, fetchFn)
  const mensajes = armarMensajes(entrada)
  const sis = sistema(entrada.enLlamada)
  // Actualidad: Gemini con búsqueda en Google (respuesta del día, no de memoria)
  // (si ya están los valores oficiales del día, no hace falta buscar)
  if (process.env.GEMINI_API_KEY && esActualidad(entrada.pregunta) && !entrada.indicadores) {
    try {
      return limpiar(await preguntarGemini(mensajes, fetchFn, sis + BUSCANDO, { buscar: true }))
    } catch (e) {
      console.warn('ZUMI IA: la búsqueda de actualidad falló', e.message)
    }
  }
  if (!process.env.ANTHROPIC_API_KEY && process.env.GEMINI_API_KEY)
    return limpiar(await preguntarGemini(mensajes, fetchFn, sis))
  try {
    return await preguntarClaude(mensajes, fetchFn, sis)
  } catch (e) {
    // Claude sin saldo, caído o lento: responde Gemini (la misma clave de la voz) para que ZUMI nunca quede mudo.
    if (!process.env.GEMINI_API_KEY) throw e
    console.warn('ZUMI IA: Claude no respondió; contesta Gemini')
    return limpiar(await preguntarGemini(mensajes, fetchFn, sis))
  }
}

async function preguntarClaude(mensajes, fetchFn, sis = PERSONALIDAD) {
  const modelos = [...new Set([MODELO(), MODELO_RESPALDO])]
  for (const [i, model] of modelos.entries()) {
    const ultimo = i === modelos.length - 1
    let r
    try {
      r = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({ model, max_tokens: 320, temperature: 0.7, system: sis, messages: mensajes }),
        signal: AbortSignal.timeout(ultimo ? 9000 : 8000),
      })
    } catch (e) {
      if (ultimo) throw new ErrorValidacion('ZUMI no pudo pensar la respuesta ahora.', 502)
      console.warn('ZUMI IA: el modelo', model, 'no respondió a tiempo; pruebo el respaldo', e.message)
      continue
    }
    if (!r.ok) {
      console.error('ZUMI IA respondió', model, r.status, (await r.text().catch(() => '')).slice(0, 200))
      // modelo no disponible, saturado o con límite: prueba el respaldo; una clave mala o una pregunta inválida, no
      if (!ultimo && (r.status === 404 || r.status === 429 || r.status >= 500)) continue
      throw new ErrorValidacion('ZUMI no pudo pensar la respuesta ahora.', 502)
    }
    const d = await r.json()
    return limpiar(
      (d.content ?? [])
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join(' '),
    )
  }
  throw new ErrorValidacion('ZUMI no pudo pensar la respuesta ahora.', 502)
}

function limpiar(t) {
  const texto = String(t ?? '')
    .replace(/[*_#`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!texto) throw new ErrorValidacion('ZUMI no pudo pensar la respuesta ahora.', 502)
  return texto.slice(0, 700)
}

/** Misma conversación con Gemini (la misma clave de Google que da la voz). */
const BUSCANDO =
  '\nPara esta pregunta tienes búsqueda en Google: usa lo que encuentres hoy (no lo que recuerdes), dilo simple y corto, sin enlaces ni listas.'
async function preguntarGemini(mensajes, fetchFn, sis = PERSONALIDAD, { buscar = false } = {}) {
  const modelos = process.env.GEMINI_MODELO ? [process.env.GEMINI_MODELO] : ['gemini-flash-latest', 'gemini-2.5-flash']
  // Sin "pensar" en voz baja: responde en ~1 s en vez de ~5 s. Si un modelo no acepta apagarlo, se pide igual sin eso.
  // Buscando en Google conviene dejarlo pensar: sin eso a veces contesta sin buscar.
  const intentos = modelos.flatMap((m) => (buscar ? [{ m, rapido: false }] : [{ m, rapido: true }, { m, rapido: false }]))
  for (const { m, rapido } of intentos) {
    const r = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sis }] },
        contents: mensajes.map((x) => ({
          role: x.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: x.content }],
        })),
        ...(buscar ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: {
          maxOutputTokens: 320,
          temperature: 0.8,
          ...(rapido ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (r.status === 404) continue
    if (r.status === 400 && rapido) continue
    if (!r.ok) {
      console.error('ZUMI Gemini respondió', r.status, (await r.text().catch(() => '')).slice(0, 200))
      break
    }
    const d = await r.json()
    return (d.candidates?.[0]?.content?.parts ?? []).map((x) => x.text ?? '').join(' ')
  }
  throw new ErrorValidacion('ZUMI no pudo pensar la respuesta ahora.', 502)
}

/** Primera frase completa de un texto que se va escribiendo (para que ZUMI empiece a hablar antes). */
export function primeraFrase(t) {
  const sin = String(t ?? '').split('[[')[0]
  const m = /^([\s\S]{18,}?[.!?…])(?=\s)/.exec(sin)
  return m ? m[1] : null
}

/**
 * Igual que preguntarIA, pero con Claude «en vivo»: apenas tiene la primera frase la entrega con
 * `alPrimera(frase)` para que ZUMI empiece a hablar mientras Claude termina. Devuelve
 * { texto, primera } (el texto completo, aún con [[recordar]]). Si Claude falla antes de escribir,
 * usa el camino normal (respaldo Haiku o Gemini) y no hay primera frase.
 */
export async function preguntarIAEnVivo(entrada, { alPrimera = () => {}, fetchFn = fetch } = {}) {
  entrada = await conIndicadores(entrada, fetchFn)
  const mensajes = armarMensajes(entrada)
  if (
    !process.env.ANTHROPIC_API_KEY ||
    (process.env.GEMINI_API_KEY && esActualidad(entrada.pregunta) && !entrada.indicadores)
  )
    return { texto: await preguntarIA(entrada, { fetchFn }), primera: null }
  let r
  try {
    r = await fetchFn('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODELO(),
        max_tokens: 320,
        temperature: 0.7,
        system: sistema(true),
        messages: mensajes,
        stream: true,
      }),
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    r = null
  }
  if (!r?.ok || !r.body) return { texto: await preguntarIA(entrada, { fetchFn }), primera: null }
  let bruto = ''
  let primera = null
  let resto = ''
  const dec = new TextDecoder()
  try {
    for await (const trozo of r.body) {
      resto += dec.decode(trozo, { stream: true })
      const eventos = resto.split('\n\n')
      resto = eventos.pop()
      for (const ev of eventos) {
        const linea = ev.split('\n').find((l) => l.startsWith('data:'))
        if (!linea) continue
        let d
        try {
          d = JSON.parse(linea.slice(5))
        } catch {
          continue
        }
        if (d.type === 'content_block_delta' && d.delta?.type === 'text_delta') {
          bruto += d.delta.text
          if (!primera) {
            const f = primeraFrase(bruto)
            if (f) {
              primera = limpiarFrase(f)
              if (primera) alPrimera(primera)
            }
          }
        }
        if (d.type === 'error') throw new Error(d.error?.message ?? 'error')
      }
    }
  } catch (e) {
    if (!bruto) return { texto: await preguntarIA(entrada, { fetchFn }), primera: null }
    console.warn('ZUMI IA: el flujo de Claude se cortó', e.message)
  }
  if (!bruto.trim()) return { texto: await preguntarIA(entrada, { fetchFn }), primera: null }
  return { texto: limpiar(bruto), primera }
}

const limpiarFrase = (t) =>
  String(t ?? '')
    .replace(/[*_#`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
