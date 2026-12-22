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
  if (msDesdeUltimo < 6000) return false // recién se recalculó: se le da tiempo a la ruta nueva
  if ((precision ?? 20) > 80) return false // GPS perdido (túnel, edificios): no es un desvío
  if (d > 150) return true // muy lejos: no hay duda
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
export function hitoDelViaje({ total, resta, hitos, destino, llegada, msDesdeResumen, segResta }) {
  const una = (id, cond, texto) => (cond && !hitos.has(id) ? { id, texto } : null)
  return (
    una('1km', total > 3000 && resta < 1000 && resta > 150, `Falta un kilómetro. Ya casi llegamos a ${destino}.`) ??
    una('5km', total > 12000 && resta < 5000 && resta > 1500, `Faltan 5 kilómetros para ${destino}.`) ??
    una('mitad', total > 5000 && resta < total / 2 && resta > 2500, `Vamos a mitad de camino. Faltan ${distanciaDicha(resta)} y llegamos cerca de las ${llegada}.`) ??
    // viajes largos: un resumen cada 15 minutos (no cuenta como hito: se repite)
    (msDesdeResumen > 15 * 60e3 && segResta > 20 * 60 ? { id: `r${Math.floor(Date.now() / 60e3)}`, texto: `Vamos bien. Faltan ${distanciaDicha(resta)} y llegamos cerca de las ${llegada}.` } : null)
  )
}
