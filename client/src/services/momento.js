// Un solo reloj para «¿es de día o de noche?» y «¿buenos días, tardes o noches?» en toda la app.
// Antes cada pantalla usaba su propia hora fija (20 h, 7 h, 13 h…) y se contradecían: en verano ZUMI
// decía «buenas noches» con el sol arriba y recomendaba bloqueador; en invierno estaba en la sala con
// sol a las 19 h, ya oscuro. Ahora todo sigue la salida y la puesta de sol reales de tu comuna (del
// pronóstico); si aún no llegan, una aproximación de Chile según el mes.

let sol = null // { salida: Date, puesta: Date } del día de hoy

/** El pronóstico avisa la salida y puesta de sol de hoy (clima.js lo llama al cargar). */
export function fijarSol(salida, puesta) {
  if (salida instanceof Date && puesta instanceof Date && !isNaN(salida) && !isNaN(puesta)) sol = { salida, puesta }
}

// Hora (decimal) aproximada de salida y puesta en Santiago, por mes (enero = 0), horario de Chile.
const SALIDA = [6.8, 7.3, 7.7, 7.2, 7.6, 7.9, 7.9, 7.5, 7.0, 6.9, 6.5, 6.4]
const PUESTA = [20.9, 20.6, 20.0, 19.1, 18.3, 17.9, 18.0, 18.4, 19.8, 20.2, 20.6, 20.9]

const horaDecimal = (f) => f.getHours() + f.getMinutes() / 60

function horasDeSol(fecha) {
  const mismoDia = sol && sol.puesta.toDateString() === fecha.toDateString()
  if (mismoDia) return { salida: horaDecimal(sol.salida), puesta: horaDecimal(sol.puesta) }
  // otro día (o sin pronóstico): mismo horario que el pronóstico si lo hay, si no la tabla del mes
  if (sol) return { salida: horaDecimal(sol.salida), puesta: horaDecimal(sol.puesta) }
  return { salida: SALIDA[fecha.getMonth()], puesta: PUESTA[fecha.getMonth()] }
}

/** true si hay luz de día (desde la salida del sol hasta 20 minutos después de la puesta). */
export function esDeDia(fecha = new Date()) {
  const { salida, puesta } = horasDeSol(fecha)
  const h = horaDecimal(fecha)
  return h >= salida && h < puesta + 1 / 3
}

/** Cómo está la luz afuera ahora mismo: 'dia', 'atardecer' (la hora dorada, al salir y al ponerse el sol) o 'noche'. */
export function luzDelDia(fecha = new Date()) {
  if (!esDeDia(fecha)) return 'noche'
  const { salida, puesta } = horasDeSol(fecha)
  const h = horaDecimal(fecha)
  return h > puesta - 1 || h < salida + 0.6 ? 'atardecer' : 'dia'
}

/** «Buenos días» hasta las 12, «Buenas tardes» mientras haya luz, «Buenas noches» de noche. */
export function saludoDelMomento(fecha = new Date()) {
  const h = horaDecimal(fecha)
  if (!esDeDia(fecha)) return h >= 12 || h < 5 ? 'Buenas noches' : 'Buenos días'
  return h < 12 ? 'Buenos días' : 'Buenas tardes'
}

export function _olvidarSol() {
  sol = null
}
