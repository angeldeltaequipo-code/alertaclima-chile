// Prepara de antemano, en MP3, la voz de las respuestas de la memoria de ZUMI (data/frases-zumi.json).
// Así, cuando alguien pregunta algo que ZUMI sabe, la voz ya está lista y suena al instante.
// Va de a una, con pausas, y se detiene si la voz se queda sin cupo; lo hecho queda en la base.
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sintetizarMp3, tieneMp3, vozActiva, vozSinCupo, proveedorVoz } from './index.js'

const ARCHIVO = fileURLToPath(new URL('../../data/frases-zumi.json', import.meta.url))
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms).unref?.())

export async function precalentarVoz({ pausaMs = Number(process.env.VOZ_PRECALENTAR_PAUSA ?? 4000), log = console.log } = {}) {
  if (process.env.VOZ_PRECALENTAR === 'false' || !vozActiva() || proveedorVoz() !== 'gemini' || !existsSync(ARCHIVO)) return { hechas: 0, listas: 0 }
  const frases = JSON.parse(readFileSync(ARCHIVO, 'utf8'))
  let hechas = 0
  let listas = 0
  for (const t of frases) {
    if (vozSinCupo()) {
      log(`Voz: precalentado en pausa (sin cupo). Hechas ${hechas}, ya listas ${listas}.`)
      return { hechas, listas, pausa: true }
    }
    if (await tieneMp3(t)) {
      listas++
      continue
    }
    try {
      await sintetizarMp3(t)
      hechas++
    } catch (e) {
      log(`Voz: no se pudo precalentar una frase: ${e.message}`)
    }
    await espera(pausaMs)
  }
  log(`Voz: memoria precalentada. Nuevas ${hechas}, ya listas ${listas} de ${frases.length}.`)
  return { hechas, listas }
}
