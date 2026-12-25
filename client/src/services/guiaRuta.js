// La inteligencia de la guía por voz de ZUMI en ruta: cuándo hay un desvío, qué decir al tener la nueva
// ruta y qué comentar durante el viaje. Funciones puras (sin pantalla ni GPS), para poder probarlas.
// (mismas fórmulas que en ruta.js; aquí sin dependencias para que este módulo se pruebe solo)
const distanciaDicha = (m) => (m >= 950 ? `${(Math.round(m / 100) / 10).toString().replace('.', ',')} kilómetros` : `${m >= 100 ? Math.round(m / 50) * 50 : Math.max(10, Math.round(m / 10) * 10)} metros`)
const horaCL = (d) => d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

const minus = (t) => t.charAt(0).toLowerCase() + t.slice(1)

/**
 * ¿Hay que recalcular? `d`: metros a la ruta; `fuera`: lecturas seguidas fuera de la tolerancia;
 * `vel` km/h; `precision` del GPS en metros; `msDesdeUltimo`: tiempo desde el último recálculo.
 */
export function hayDesvio({ d, fuera, vel, precision, msDesdeUltimo }) {
  if (msDesdeUltimo < 4000) return false // recién se recalculó: se le da tiempo a la ruta nueva
  if ((precision ?? 20) > 80) return false // GPS perdido (túnel, edificios): no es un desvío
  if (d > 100) return true // lejos: no hay duda, se busca otra ruta al tiro
  if (fuera >= 2 && (vel ?? 10) > 6) return true // dos lecturas fuera y en movimiento
  return fuera >= 5 // casi detenido pero fuera de la ruta hace rato
}

/** Lo que dice ZUMI al tener la nueva ruta: el primer paso y cuánto cambia la llegada. */
export function fraseNuevaRuta(nav, segundos, segAntes, ahora = Date.now()) {
  const primero = nav.pasos.find((p, j) => j > 0)
  const dif = segAntes ? Math.round((segundos - segAntes) / 60) : 0
  const cambio = dif >= 2 ? `, ${dif} minutos más tarde` : dif <= -2 ? `, ${-dif} minutos antes` : ''
  const paso = primero ? ` En ${distanciaDicha(Math.max(10, primero.metro))}, ${minus(primero.texto)}.` : ''
  return `Listo, tengo una nueva ruta.${paso} Llegamos a las ${horaCL(new Date(ahora + segundos * 1000))}${cambio}.`
}

/** « por Ruta 5 Sur» / « por Avenida León Bustos», o vacío si la vía no tiene nombre. */
export function nombreVia(p) {
  if (!p) return ''
  const ref = p.ref ? p.ref.split(';')[0] : ''
  if (p.nombre) return ` por ${p.nombre}`
  return ref ? ` por la ${/^\d|^[A-Z]-?\d/.test(ref) ? `Ruta ${ref}` : ref}` : ''
}

/**
 * El próximo comentario sobre cómo va el viaje, o null. Cada hito se dice una vez (`hitos`: los ya dichos).
 */
export function hitoDelViaje({ total, resta, hitos, destino, llegada, msDesdeResumen, segResta, via = '', comuna = '' }) {
  // dónde vas: «por la Ruta 5 Sur, a la altura de Longaví» (lo que se sepa)
  const donde = `${via}${comuna && comuna !== destino ? `${via ? ',' : ''} a la altura de ${comuna}` : ''}`
  const una = (id, cond, texto) => (cond && !hitos.has(id) ? { id, texto } : null)
  return (
    una('1km', total > 3000 && resta < 1000 && resta > 150, `Falta un kilómetro. Ya casi llegamos a ${destino}.`) ??
    una('5km', total > 12000 && resta < 5000 && resta > 1500, `Faltan 5 kilómetros para ${destino}.`) ??
    una('mitad', total > 5000 && resta < total / 2 && resta > 2500, `Vamos a mitad de camino. Faltan ${distanciaDicha(resta)} y llegamos cerca de las ${llegada}.`) ??
    // ZUMI acompaña: cada 4 minutos cuenta por dónde vas, cuánto falta y a qué hora llegas (no es un hito: se repite)
    (msDesdeResumen > 4 * 60e3 && segResta > 5 * 60
      ? { id: `r${Math.floor(Date.now() / 60e3)}`, texto: `${donde ? `Vas${donde}. ` : 'Vamos bien. '}Faltan ${distanciaDicha(resta)} para ${destino} y llegamos cerca de las ${llegada}.` }
      : null)
  )
}

/** Respuesta a «¿dónde voy?»: la vía, la comuna, lo que falta y la hora de llegada. */
export function fraseDondeVoy({ via = '', comuna = '', resta, destino, llegada }) {
  const lugar = via || comuna ? `Vas${via}${comuna ? `${via ? ',' : ''} en ${comuna}` : ''}.` : 'Vas en camino.'
  return `${lugar} Faltan ${distanciaDicha(resta)} para ${destino} y llegas cerca de las ${llegada}.`
}

// Lo que avisan otros conductores y vecinos y que importa a quien maneja.
const EN_LA_VIA = {
  vehiculo_detenido: 'un vehículo detenido en la vía',
  accidente: 'un accidente',
  animal: 'un animal suelto en la vía',
  arbol_caido: 'un árbol caído',
  corte_ruta: 'el camino cortado',
  anegamiento: 'la calle anegada',
  humo: 'humo o un incendio',
}
export const reporteEnLaVia = (categoria) => EN_LA_VIA[categoria] ?? null
/**
 * ¿Hay que avisar este reporte? `dRuta`: metros del reporte a la ruta; `adelante`: metros que faltan para
 * llegar a él (negativo si ya quedó atrás). Se avisa una vez, entre 150 m y 1,5 km antes.
 */
export function avisoDeReporte({ categoria, dRuta, adelante }) {
  const que = EN_LA_VIA[categoria]
  if (!que || dRuta > 70 || adelante < 150 || adelante > 1500) return null
  return `Ojo: en ${distanciaDicha(adelante)} avisaron ${que}. Baja la velocidad y pasa con cuidado.`
}
