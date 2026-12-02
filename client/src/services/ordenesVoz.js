// El botón ZUMI como motor de funciones: cuando le hablas, primero se revisa si es una ORDEN
// («llévame a Concordia 58, Linares», «¿tembló?», «SOS», «¿dónde está mi hijo?») y la app la hace.
// Si no es una orden, ZUMI conversa como siempre.
//
// Reglas para no equivocarse:
// - Las preguntas de «qué hago si…» NO son órdenes: las contesta ZUMI con calma.
// - Nada se envía ni se llama solo: el SOS se abre, pero llamar o mandar la ubicación lo decides tú.
// - Una dirección dictada abre el buscador ya escrito: tú tocas el resultado correcto (así no te lleva
//   a otra calle si el teléfono entendió mal).

import { corregirDictado } from './dictado.js'

const norm = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:«»"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// lugares cotidianos que se buscan «cerca de mí»
const LUGARES_CERCA = /\b(farmacia|hospital|cesfam|consultorio|clinica|urgencia|sapu|bencinera|servicentro|copec|cajero|banco|supermercado|carabineros|comisaria|bomberos|cuartel de bomberos|plaza|terminal de buses|terminal|metro|colegio|escuela|iglesia|veterinaria|ferreteria|panaderia|almacen|cementerio|municipalidad|registro civil|correo)\b/

// el/la para decirlo bien: «la farmacia más cercana», «el hospital más cercano»
const FEMENINO = new Set(['farmacia', 'clinica', 'urgencia', 'bencinera', 'comisaria', 'plaza', 'escuela', 'iglesia', 'veterinaria', 'ferreteria', 'panaderia', 'municipalidad'])
const NOMBRE = { cesfam: 'Cesfam', sapu: 'SAPU', clinica: 'clínica', comisaria: 'comisaría', ferreteria: 'ferretería', panaderia: 'panadería', almacen: 'almacén', 'registro civil': 'Registro Civil', copec: 'Copec' }
const conArticulo = (l) => `${FEMENINO.has(l) ? 'la' : 'el'} ${NOMBRE[l] ?? l}`

/** Pregunta de cómo actuar (la contesta ZUMI, no abre nada). */
const esPreguntaDeQueHacer = (t) => /\b(que hago|que hacer|que debo|como me protejo|como actuar|que se hace)\b/.test(t)

/**
 * Entiende lo que dijo la persona. Devuelve null (no es orden: conversar) o
 * { tipo, ...datos, frase } donde `frase` es lo que ZUMI dice al hacerlo.
 */
export function entenderOrden(texto) {
  const original = corregirDictado(String(texto ?? '').trim())
  const t = norm(original)
  if (!t) return null
  if (esPreguntaDeQueHacer(t)) return null

  // 1. Emergencia: abre el SOS (llamar y avisar lo decides tú)
  // «mochila de emergencia», «números de emergencia», «plan de emergencia» son preguntas, no un SOS
  const informativa = /\b(mochila|kit|plan|numeros?|telefonos?|que es|que significa|como (preparo|armo|hago|funciona))\b/.test(t)
  const urgente = /\b(sos|auxilio|socorro|estoy atrapad[oa]|quede atrapad[oa]|me cai|ayudame|ayuda urgente|necesito ayuda)\b/.test(t)
  if (urgente || (!informativa && /\bemergencia\b/.test(t)) || /\bllam(a|ar|e)\b.*\b(bomberos|carabineros|ambulancia|samu|131|132|133)\b/.test(t)) {
    const atrapado = /\batrapad[oa]\b/.test(t)
    return {
      tipo: 'sos',
      atrapado,
      frase: atrapado
        ? 'Abrí la pantalla de emergencia. Toca «Alarma de auxilio» para que los rescatistas te escuchen, y avisa a tu familia con tu ubicación.'
        : 'Abrí la pantalla de emergencia. Desde ahí llamas en un toque o mandas tu ubicación a tu familia.',
    }
  }

  // 1,5. Alguien está mal ahora mismo: abre el SOS y dice a quién llamar primero
  if (/\b(se cayo|se desmayo|no respira|no reacciona|no despierta|tuvo un accidente|choque|chocamos|infarto|le dio un ataque|esta convulsionando|sangra mucho)\b/.test(t)) {
    return { tipo: 'sos', atrapado: false, frase: 'Abrí la pantalla de emergencia. Si la persona está herida, no responde o no respira bien, llama ahora al 131 del SAMU desde aquí.' }
  }

  // 2. Familia: dónde está mi hijo, mi nieta, mi familia…
  if (/\b(donde esta|donde estan|ubica|ubicar|busca|buscar|encontrar|encuentra|ver)\b.*\b(hij[oa]s?|niet[oa]s?|mama|papa|esposa|esposo|marido|senora|pareja|familia|herman[oa]s?|abuel[oa]s?)\b/.test(t) || /^(mi familia|abre mi familia|gps familiar)$/.test(t)) {
    return { tipo: 'familia', frase: 'Aquí está tu familia en el mapa. Si alguien no aparece, invítalo desde aquí.' }
  }

  // 3. Sismos, volcanes, alertas: ir a verlos
  if (/\b(tembl[oó]|temblo|hubo (un )?(sismo|temblor)|ultimos? (sismos?|temblor(es)?)|ver (los )?(sismos|temblores)|mapa de (sismos|temblores)|sismos|temblores)\b/.test(t)) {
    return { tipo: 'vista', vista: 'riesgos', sismos: true, frase: 'Aquí están los últimos temblores de Chile, con su fuerza y dónde fueron.' }
  }
  if (/\b(incendios?|focos? de calor|fuegos?)\b/.test(t) && /\b(hay|donde|cerca|muestra|muestrame|ver|mapa|activos?)\b/.test(t)) {
    return { tipo: 'vista', vista: 'radar', focos: true, frase: 'Aquí están los focos de calor que vieron los satélites de la NASA en las últimas 24 horas.' }
  }
  if (/\b(volcan|volcanes)\b/.test(t)) return { tipo: 'vista', vista: 'riesgos', frase: 'Aquí están los volcanes que vigilo, con su color de alerta.' }
  if (/\b(alerta|alertas|senapred)\b/.test(t) && !/\b(que es|que significa|que quiere decir|niveles|colores|como (activo|activar|recibo|configuro|pongo)|activar|no me llegan|sono|suena)\b/.test(t)) return { tipo: 'alertas', frase: 'Estas son las alertas oficiales para tu zona.' }

  // Viajar por Chile (antes que las rutas: «vamos a viajar» no es una dirección)
  if (/\b(viajar|viajemos|viaje por chile|pasaporte)\b/.test(t) && !/\b(viajar|viajo|viajamos) (a|al|para|hacia) [a-z]/.test(t)) return { tipo: 'viajar', frase: '¡Vamos de viaje por Chile!' }

  // 4. Ir a un lugar: «llévame a…», «cómo llego a…», «quiero ir a…», «farmacia más cerca», o una dirección sola
  const verbo = /^(?:zumi )?(?:llevame|lleveme|llevanos|quiero ir|quisiera ir|necesito ir|tengo que ir|vamos|como llego|como llegar|como se llega|ruta|indicaciones|navegar|guiame|ir)(?: (?:a|al|a la|a las|a los|hasta|hacia|para|por))? (.+)$/.exec(t)
  if (verbo) {
    const destino = limpiarDestino(original, verbo[1])
    // «vamos a ver», «quiero ir a dormir», «ir al baño» no son lugares a los que navegar
    const noLugar = /^(?:la |el )?(ver|jugar|comer|dormir|trabajar|caminar|pasear|comprar|hablar|conversar|bailar|descansar|almorzar|tomar|buscar|hacer|salir|estudiar|cocinar|leer|escuchar|acostarme|banarme|ducharme|bano|casa|mi casa|la casa)\b/.test(norm(verbo[1])) && !/\d/.test(verbo[1])
    if (destino && !noLugar) return { tipo: 'ruta', destino, frase: `Te busco ${destino}. Toca el resultado correcto y te llevo.` }
  }
  const cerca = LUGARES_CERCA.exec(t)
  if (cerca && /\b(cerca|cercan[oa]|mas cerca|por aqui|donde hay|donde queda|necesito un[a]?|busca(me)? un[a]?)\b/.test(t)) {
    return { tipo: 'ruta', destino: cerca[1], frase: `Te busco ${conArticulo(cerca[1])} más ${FEMENINO.has(cerca[1]) ? 'cercana' : 'cercano'}.` }
  }
  // una dirección dicha sola: «Concordia 58 Linares», «Avenida Brasil 1250»
  if (/^(?:avenida |av |calle |pasaje |psje |camino )?[a-zñ][a-zñ ]{2,40} \d{1,5}(?: [a-zñ][a-zñ ]{2,30})?$/.test(t) && t.split(' ').length <= 8) {
    const destino = limpiarDestino(original, t)
    return { tipo: 'ruta', destino, frase: `Te busco ${destino}. Toca el resultado correcto y te llevo.` }
  }

  // 5. Pantallas y funciones
  if (/\b(abre|abrir|muestrame|mostrar|ver|anda a|ir al?)\b.*\b(mapa|radar)\b|^(mapa|radar)$/.test(t)) return { tipo: 'vista', vista: 'radar', frase: /radar/.test(t) ? 'Aquí está el radar: los colores muestran dónde llueve ahora.' : 'Aquí está el mapa de tu comuna.' }
  if (/\b(chat|vecinos)\b/.test(t) && /\b(abre|abrir|ver|ir|anda|quiero)\b|^(chat|vecinos)$/.test(t)) return { tipo: 'vista', vista: 'chat', frase: 'Aquí conversas con tus vecinos.' }
  if (/\b(ajustes|configuracion|opciones)\b/.test(t)) return { tipo: 'vista', vista: 'ajustes', frase: 'Aquí están los ajustes.' }
  if (/\b(aire|contaminacion|humo)\b/.test(t) && /\b(como esta|ver|abre|calidad)\b/.test(t)) return { tipo: 'funcion', funcion: 'aire', frase: 'Así está el aire de tu comuna.' }
  if (/^(?:zumi )?(callate|silencio|para|basta|ya basta|deja de hablar|para de hablar|apagate|stop|chao zumi|shh+)(?: zumi)?(?: por favor)?$/.test(t)) return { tipo: 'callar', frase: null }
  return null
}

/** El destino tal como lo dijo la persona (con mayúsculas y tildes), sin muletillas. */
function limpiarDestino(original, normalizado) {
  const palabras = normalizado.split(' ').length
  // toma las últimas N palabras del texto original (conserva «Concordia 58, Linares»)
  const orig = original.replace(/[¿?¡!.]/g, '').trim().split(/\s+/)
  let d = orig.slice(-palabras).join(' ')
  d = d.replace(/^(a|al|a la|hasta|hacia|para)\s+/i, '').replace(/^(la|el|los|las)\s+/i, '').replace(/\s+(por favor|porfa|zumi)$/i, '').trim()
  return d.length >= 3 ? d : null
}
