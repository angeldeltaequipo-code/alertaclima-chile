// Voz propia de ZUMI: síntesis de voz libre (Piper, voz es_MX «claude», licencia Apache 2.0) con
// sherpa-onnx, en nuestro servidor. No depende de servicios pagados ni de la voz del teléfono.
//
// - El modelo se descarga al construir (scripts/descargar-voz.js) en server/voz/.
// - La síntesis corre en un hilo aparte, de a una frase, con una caché de las frases recientes.
// - Ajustes por variables: VOZ_ACTIVA ("false" la apaga), VOZ_TONO (1.25 = más aguda, de
//   personaje), VOZ_VELOCIDAD (velocidad de generación antes de subir el tono).
import { wavAMp3 } from './mp3.js'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
export const DIR_VOZ = process.env.VOZ_DIR ?? path.resolve(AQUI, '../../voz/vits-piper-es_MX-claude-high')
const MODELO = 'es_MX-claude-high.onnx'
export const MAX_TEXTO = 400

const piperListo = () => existsSync(path.join(DIR_VOZ, MODELO))
export const geminiActivo = () => Boolean(process.env.GEMINI_API_KEY)
export const proveedorVoz = () =>
  process.env.VOZ_ACTIVA === 'false' ? null : geminiActivo() ? 'gemini' : piperListo() ? 'piper' : null
export const vozActiva = () => proveedorVoz() !== null

// ---------- Voz con IA de Google (Gemini): humana, expresiva, con el estilo de ZUMI ----------
// GEMINI_API_KEY (aistudio.google.com), ZUMI_VOZ (voz prediseñada; por defecto Autonoe en modo caricatura, la elegida para ZUMI) y GEMINI_TTS_MODELO.
export const ESTILO_ZUMI =
  process.env.ZUMI_ESTILO_VOZ ??
  'Personaje de dibujos animados: un panda rojo chico (un niño de unos diez años), súper extrovertido, juguetón y con mucha energía, tierno y travieso. Voz de caricatura juvenil, nada de voz de mujer adulta. Es CHILENO y habla con acento chileno marcado, de Santiago: la entonación cantadita y que sube al final de las frases, rápido, la «s» final suave o aspirada («vamo’ al tiro», «lo’ niño’»), la «ch» suave y los «po» bien chilenos. Nada de acento mexicano, español ni neutro de doblaje. Habla sonriendo, con entusiasmo y chispa, como el héroe alegre de una película animada chilena.'
// UN solo modelo: cada modelo hace sonar distinta a la misma voz, y mezclarlos hacía que ZUMI cambiara de
// voz entre frases. Si este modelo falla, la frase falla (la app reintenta) en vez de sonar como otro.
export const MODELO_VOZ = () => process.env.GEMINI_TTS_MODELO || 'gemini-3.8-flash-lite-tts'
const MODELOS_GEMINI = () => [MODELO_VOZ()]

/** Texto + estilo → WAV (16 bits, mono). Usa la API de «interactions» de Gemini. */
// Voces de Gemini que se pueden probar (para elegir la de ZUMI); la que usa la app es VOZ_ZUMI().
export const VOZ_ZUMI = () => process.env.ZUMI_VOZ || 'Autonoe'
export const VOCES_PRUEBA = [
  'Fenrir',
  'Puck',
  'Leda',
  'Sadachbia',
  'Laomedeia',
  'Zephyr',
  'Aoede',
  'Achird',
  'Zubenelgenubi',
  'Autonoe',
  'Callirrhoe',
  'Umbriel',
  'Erinome',
  'Despina',
  'Pulcherrima',
]

// Para los modelos que no aceptan el estilo como metadato: la misma idea en una instrucción corta.
// (Antes aquí decía «en español latino» fijo, y por eso el acento chileno nunca llegaba a la voz.)
export const INSTRUCCION_CORTA =
  process.env.ZUMI_INSTRUCCION_VOZ ??
  'Di con acento chileno bien marcado, como un niño de Santiago de Chile (entonación cantadita que sube al final, rápido, la «s» final suave o aspirada, nada de acento mexicano ni neutro), con la voz de un panda rojo joven, alegre, cariñoso y con mucha energía:'

/** Qué modelo generó la última frase (diagnóstico: distintos modelos suenan distinto). */
export let ultimoModelo = null
const SIN_METADATOS = new Set()
export async function vozGemini(
  texto,
  { fetchFn = fetch, estilo = ESTILO_ZUMI, voz = VOZ_ZUMI(), solo, extra = '' } = {},
) {
  let ultimoError = null
  for (const model of solo ? [solo] : MODELOS_GEMINI()) {
    // Algunos modelos no aceptan el estilo como metadato: se les da como instrucción hablada (no la leen).
    const sinMeta = SIN_METADATOS.has(model)
    const contenido = sinMeta
      ? {
          type: 'text',
          text: extra
            ? `${INSTRUCCION_CORTA.replace(/:\s*$/, '.')} ${extra.trim().replace(/\.$/, '')}: ${texto}`
            : `${INSTRUCCION_CORTA} ${texto}`,
        }
      : { type: 'text', text: texto, annotations: [{ type: 'speech_metadata', style: estilo }] }
    const r = await fetchFn('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        input: [{ type: 'user_input', content: [contenido] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: voz }] },
      }),
      signal: AbortSignal.timeout(20000),
    })
    if (!r.ok) {
      ultimoError = new Error(`Gemini ${r.status} ${(await r.text().catch(() => '')).slice(0, 160)}`)
      console.warn(`Voz: el modelo ${model} falló (${ultimoError.message.slice(0, 120)})`)
      if (r.status === 400 && !sinMeta && /speech metadata is not supported/i.test(ultimoError.message)) {
        SIN_METADATOS.add(model)
        return vozGemini(texto, { fetchFn, estilo, voz, solo: model, extra })
      }
      if (r.status === 404 || r.status === 400 || r.status === 429) continue // otro modelo (o sin cupo en este): misma voz
      throw ultimoError
    }
    const d = await r.json()
    const audio = (d.steps ?? [])
      .filter((x) => x.type === 'model_output')
      .flatMap((x) => x.content ?? [])
      .filter((c) => c.type === 'audio')
      .at(-1)
    if (!audio?.data) throw new Error('Gemini no devolvió audio')
    const b = Buffer.from(audio.data, 'base64')
    ultimoModelo = model
    return b.subarray(0, 4).toString() === 'RIFF' ? b : pcmAWav(b, 24000)
  }
  throw ultimoError ?? new Error('Gemini sin modelo de voz disponible')
}

function pcmAWav(pcm, rate) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}
export const ajustesVoz = () => {
  // Personaje juvenil y enérgico: tono más agudo y un ritmo algo más rápido que una voz normal.
  const tono = Math.min(1.5, Math.max(0.8, Number(process.env.VOZ_TONO ?? 1.3)))
  const ritmo = Math.min(1.4, Math.max(0.7, Number(process.env.VOZ_RITMO ?? 1.08)))
  return { tono, velocidad: Number(process.env.VOZ_VELOCIDAD ?? (ritmo / tono).toFixed(3)), salida: 16000 }
}

/** Texto como se dice: números, símbolos y siglas. */
export function paraVoz(texto) {
  return String(texto ?? '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/(\d+),(\d+)\s*mm/g, '$1 coma $2 milímetros')
    .replace(/(\d+)\s*mm\b/g, '$1 milímetros')
    .replace(/(\d+)\s*km\/h/g, '$1 kilómetros por hora')
    .replace(/(\d+)\s*km\b/g, '$1 kilómetros')
    .replace(/(-?\d+)\s*°/g, '$1 grados')
    .replace(/(\d+)\s*%/g, '$1 por ciento')
    .replace(/(\d{1,2}):00/g, '$1 horas')
    .replace(/(\d{1,2}):(\d{2})/g, '$1 y $2')
    .replace(/\bSENAPRED\b/g, 'Senapred')
    .replace(/\bSHOA\b/g, 'Shoa')
    .replace(/\bCSN\b/g, 'ce ese ene')
    .replace(/\bZUMI\b/g, 'Zumi')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TEXTO)
}

// Caché en memoria (frases recientes: saludos, reportes repetidos)
const CACHE_MAX = 120
const cache = new Map()

// Caché permanente en la base de datos: cada frase se genera una sola vez (ahorra cupo y dinero de la voz
// con IA, y sobrevive a los reinicios del servidor). Se guardan como máximo VOZ_CACHE_MAX frases (las más usadas).
let base = null
export const usarBaseDeVoz = (db) => (base = db)
// La voz nunca espera a la base: cada consulta tiene 1,5 s; si falla o tarda, la caché de la base se deja de
// usar por 10 minutos y ZUMI habla igual (genera la frase o la toma de la memoria). Antes, con la base de Neon
// sin cuota, cada frase se quedaba esperando y ZUMI no hablaba.
let baseCaidaHasta = 0
const baseUsable = () => base && Date.now() >= baseCaidaHasta
export const _reiniciarBaseVoz = () => (baseCaidaHasta = 0)
async function consultaBase(sql, params, ms = 1500) {
  if (!baseUsable()) throw new Error('base de la voz en pausa')
  let reloj
  try {
    return await Promise.race([
      base.query(sql, params),
      new Promise((_, no) => (reloj = setTimeout(() => no(new Error('la base de la voz tardó demasiado')), ms))),
    ])
  } catch (e) {
    baseCaidaHasta = Date.now() + 10 * 60e3
    throw e
  } finally {
    clearTimeout(reloj)
  }
}
// Las frases WAV guardadas también sirven para el MP3 (se convierten sin gastar cupo): no se borran.
const CACHE_WAV_MAX = () => Number(process.env.VOZ_CACHE_WAV_MAX ?? 8000)
const CACHE_MP3_MAX = () => Number(process.env.VOZ_CACHE_MAX ?? 8000)
async function deBase(k) {
  if (!baseUsable()) return null
  try {
    const { rows } = await consultaBase(
      'UPDATE voz_cache SET usos = usos + 1, usado_en = now() WHERE clave = $1 RETURNING wav',
      [k],
    )
    return rows[0]?.wav ?? null
  } catch {
    return null // sin tabla o sin base: se sigue sin caché permanente
  }
}
function aBase(k, wav) {
  if (!baseUsable()) return
  consultaBase('INSERT INTO voz_cache (clave, wav) VALUES ($1, $2) ON CONFLICT (clave) DO NOTHING', [k, wav], 8000)
    .then(() =>
      // poda de vez en cuando: quedan las frases WAV usadas más recientemente (las nuevas van en MP3)
      Math.random() < 0.05
        ? base.query(
            "DELETE FROM voz_cache WHERE clave IN (SELECT clave FROM voz_cache WHERE formato = 'wav' ORDER BY usado_en DESC OFFSET $1)",
            [CACHE_WAV_MAX()],
          )
        : null,
    )
    .catch((e) => console.error('No se pudo guardar la voz en la base:', e.message))
}
const recordar = (k, b) => {
  cache.set(k, b)
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value)
}

// Cuando Gemini responde «sin cupo», no se le vuelve a preguntar hasta que se renueve (respuesta inmediata).
let sinCupoHasta = 0
export const vozSinCupo = () => Date.now() < sinCupoHasta
// Último error de Google (sin la clave), para diagnosticar desde /api/voz/estado
let ultimoFallo = null
export const ultimoFalloVoz = () => ultimoFallo
function anotarCupo(error) {
  const m = String(error?.message ?? '')
  if (!/\b429\b|rate limit|quota|RESOURCE_EXHAUSTED/i.test(m)) return
  const r = /retry in (?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?/i.exec(m)
  const ms = r ? ((+r[1] || 0) * 3600 + (+r[2] || 0) * 60 + (+r[3] || 0)) * 1000 : 0
  sinCupoHasta = Date.now() + Math.min(Math.max(ms, 60_000), 12 * 3600_000)
}
// El estilo (acento) va en la clave: si cambia, las frases se vuelven a grabar con el acento nuevo.
const clave = (t) =>
  createHash('sha1')
    .update(
      `${proveedorVoz()}|${VOZ_ZUMI()}|${MODELO_VOZ()}|${JSON.stringify(ajustesVoz())}|${proveedorVoz() === 'gemini' ? `${ESTILO_ZUMI}|${INSTRUCCION_CORTA}|cl2` : ''}|${t}`,
    )
    .digest('hex')

let hilo = null
let listo = null
let sig = 0
const pendientes = new Map()
let cola = Promise.resolve()

function iniciar() {
  if (hilo) return listo
  const { tono, velocidad, salida } = ajustesVoz()
  hilo = new Worker(path.join(AQUI, 'trabajador.js'), {
    workerData: { dir: DIR_VOZ, modelo: MODELO, tono, velocidad, salida },
  })
  listo = new Promise((ok, mal) => {
    hilo.once('error', mal)
    hilo.on('message', (m) => {
      if (m.listo) return ok()
      const p = pendientes.get(m.id)
      if (!p) return
      pendientes.delete(m.id)
      if (m.error) p.mal(new Error(m.error))
      else p.ok(Buffer.from(m.wav))
    })
  })
  hilo.on('exit', () => {
    for (const p of pendientes.values()) p.mal(new Error('El motor de voz se detuvo'))
    pendientes.clear()
    hilo = null
  })
  return listo
}

/** Genera la frase (WAV). Una a la vez, en orden de llegada. */
// Matices de actuación de la MISMA voz (no otra voz): la película pide ritmo de escena con pausas.
export const MATICES = {
  escena:
    ' Está actuando una escena corta: habla con pausas expresivas entre frases y un ritmo algo más pausado, sin perder la energía.',
  // Modos de caricatura (para elegir el estilo de ZUMI en zumichile.com/voces)
  caricatura:
    ' Exagera como un personaje de dibujos animados: voz más aguda y chillona, muy expresiva, con subidas de tono y risitas, súper animado.',
  travieso: ' Travieso y pícaro, con risitas cortas, rápido y juguetón, como un niño que acaba de hacer una broma.',
  euforico:
    ' Emocionadísimo, como si fuera el mejor día de su vida: saluda gritando de alegría, voz brillante y muy rápida.',
  // El de ZUMI: caricatura + el amigo extrovertido y bromista del grupo (sin groserías, apto para familias)
  canchero:
    ' Exagera como un personaje de dibujos animados, voz algo aguda y muy expresiva. Es súper extrovertido y canchero: el amigo bromista y seguro de sí mismo, con chispa y picardía, se ríe de sus propias tallas, exclama y cambia de tono con mucha actitud, rápido y con energía.',
  tierno: ' Tierno y dulce como un peluche, voz aguda de niño chico, cariñosa y risueña.',
  // Propuesta de identidad (22-dic): un mismo carácter —cálido, cercano y despierto, chileno, joven, con
  // chispa pero no payaso— en tres registros. Solo para comparar en zumichile.com/voces; ZUMI sigue en «canchero».
  cercano:
    ' Es un personaje animado joven, cálido y cercano, con chispa: habla como un buen amigo que sabe y te cuida, alegre y liviano, sonriendo al hablar, con ritmo ágil pero sin apuro. Expresivo sin exagerar ni chillar; no es un payaso.',
  cuidado:
    ' Es el mismo personaje animado, cálido y cercano, ahora hablando con ternura y calma a alguien que lo necesita: más lento y suave, voz baja y acogedora, con pausas, como quien acompaña. Sin bromas ni risas.',
  alerta:
    ' Es el mismo personaje animado, cálido y cercano, ahora dando una instrucción de seguridad: claro, firme y tranquilo, pronunciando cada palabra, sin apurarse y sin asustar. Serio, sin bromas ni risas, transmite confianza.',
}

export async function sintetizar(texto, { matiz, voz, guardar = true } = {}) {
  voz = VOCES_PRUEBA.includes(voz) ? voz : undefined
  const t = paraVoz(texto)
  // ZUMI siempre habla en modo canchero (caricatura extrovertida) (elegido en zumichile.com/voces); la escena de película lo suma.
  if (!matiz) matiz = 'canchero'
  const extra = matiz === 'escena' ? MATICES.canchero + MATICES.escena : (MATICES[matiz] ?? '')
  if (!t) throw Object.assign(new Error('Texto vacío'), { status: 400 })
  const k = clave(t + (extra ? `|${matiz}` : '') + (voz ? `|v:${voz}` : ''))
  if (cache.has(k)) {
    const b = cache.get(k)
    cache.delete(k)
    cache.set(k, b)
    return b
  }
  const guardada = await deBase(k)
  if (guardada) {
    const b = Buffer.from(guardada)
    recordar(k, b)
    return b
  }
  if (proveedorVoz() === 'gemini') {
    // Una sola voz: si Gemini falla se reintenta, pero no se cambia a otra voz (salvo VOZ_RESPALDO=true).
    let error = null
    for (let intento = 0; intento < 2 && !vozSinCupo(); intento++) {
      try {
        const b = await vozGemini(t, { estilo: ESTILO_ZUMI + extra, extra, ...(voz ? { voz } : {}) })
        recordar(k, b)
        if (guardar) aBase(k, b)
        ultimoFallo = null
        return b
      } catch (e) {
        error = e
        anotarCupo(e)
        ultimoFallo = {
          en: new Date().toISOString(),
          error: String(e.message ?? e)
            .replace(/AIza[\w-]+/g, '[clave]')
            .slice(0, 300),
        }
        console.error('Voz Gemini falló:', e.message)
        if (!vozSinCupo()) await new Promise((ok) => setTimeout(ok, 900))
      }
    }
    error ??= Object.assign(new Error('La voz de ZUMI descansa: se acabó el cupo de hoy'), { status: 503 })
    if (process.env.VOZ_RESPALDO !== 'true' || !piperListo()) throw Object.assign(error, { status: 503 })
  }
  await iniciar()
  const trabajo = cola.then(
    () =>
      new Promise((ok, mal) => {
        const id = ++sig
        pendientes.set(id, { ok, mal })
        hilo.postMessage({ id, texto: t })
      }),
  )
  cola = trabajo.catch(() => {})
  const b = await trabajo
  recordar(k, b)
  return b
}

/** Precalienta el modelo para que la primera frase no tarde (se llama al arrancar). */
export function precalentar() {
  if (!piperListo() || proveedorVoz() === 'gemini') return
  sintetizar('Hola, soy Zumi.').catch((e) => console.error('Voz de ZUMI no disponible:', e.message))
}

// ---- MP3: lo que pide la app (más liviano para el celular) ----
const cacheMp3 = new Map()
const claveMp3 = (texto, { matiz = 'canchero', voz } = {}) =>
  clave(`${paraVoz(texto)}${MATICES[matiz] ? `|${matiz}` : ''}${voz ? `|v:${voz}` : ''}`) + '|mp3'

/** ¿Ya está lista en MP3? (sin contarla como uso: para precalentar) */
export async function tieneMp3(texto) {
  const k = claveMp3(texto)
  if (cacheMp3.has(k) || !baseUsable()) return cacheMp3.has(k)
  try {
    const { rows } = await consultaBase('SELECT 1 FROM voz_cache WHERE clave = $1', [k])
    return rows.length > 0
  } catch {
    return false
  }
}

/** La frase en MP3 con su envolvente: { mp3, env }. Se genera una vez y queda en la base. */
export async function sintetizarMp3(texto, opciones = {}) {
  const k = claveMp3(texto, opciones)
  if (cacheMp3.has(k)) return cacheMp3.get(k)
  if (baseUsable()) {
    try {
      const { rows } = await consultaBase(
        'UPDATE voz_cache SET usos = usos + 1, usado_en = now() WHERE clave = $1 RETURNING wav, env',
        [k],
      )
      if (rows[0]) {
        const r = { mp3: Buffer.from(rows[0].wav), env: rows[0].env ? Buffer.from(rows[0].env) : null }
        recordarMp3(k, r)
        return r
      }
    } catch {
      /* sin columna aún: se genera */
    }
  }
  const wav = await sintetizar(texto, { ...opciones, guardar: false })
  const r = wavAMp3(wav)
  if (!r) throw new Error('No se pudo convertir la voz a MP3')
  recordarMp3(k, r)
  if (baseUsable())
    consultaBase(
      "INSERT INTO voz_cache (clave, wav, env, formato) VALUES ($1, $2, $3, 'mp3') ON CONFLICT (clave) DO NOTHING",
      [k, r.mp3, r.env],
      8000,
    )
      .then(() =>
        Math.random() < 0.02
          ? base.query(
              "DELETE FROM voz_cache WHERE clave IN (SELECT clave FROM voz_cache WHERE formato = 'mp3' ORDER BY usado_en DESC OFFSET $1)",
              [CACHE_MP3_MAX()],
            )
          : null,
      )
      .catch((e) => console.error('No se pudo guardar la voz MP3:', e.message))
  return r
}
function recordarMp3(k, r) {
  cacheMp3.set(k, r)
  if (cacheMp3.size > 400) cacheMp3.delete(cacheMp3.keys().next().value)
}
