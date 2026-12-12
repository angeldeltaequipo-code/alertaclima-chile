// Frases y cálculos de cortes de luz (sin dependencias, para probarlos con node).
const miles = (n) => Number(n || 0).toLocaleString('es-CL')
export const formatoClientes = (n) => `${miles(n)} ${Number(n) === 1 ? 'cliente' : 'clientes'}`

/** ¿Va subiendo o bajando? Compara el total del país con el de hace 3 horas. */
export function rumbo(tendencia = []) {
  if (tendencia.length < 4) return null
  const ahora = tendencia[tendencia.length - 1].clientes
  const antes = tendencia[tendencia.length - 4].clientes
  if (!antes && !ahora) return null
  const cambio = (ahora - antes) / Math.max(antes, 1)
  if (cambio > 0.15) return 'subiendo'
  if (cambio < -0.15) return 'bajando'
  return 'estable'
}

/** Frase corta para ZUMI (chat y voz). */
export function fraseLuz(d, nombreComuna = 'tu comuna') {
  if (!d) return null
  const hora = d.hora
    ? new Date(d.hora).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
    : null
  const cuando = hora ? ` (dato de la SEC de las ${hora})` : ' (dato de la SEC)'
  if (d.comuna)
    return `En ${d.comuna.nombre === nombreComuna ? nombreComuna : d.comuna.nombre} hay ${formatoClientes(d.comuna.clientes)} sin luz${cuando}. En todo Chile son ${miles(d.total)}.`
  return `La SEC no reporta cortes de luz en ${nombreComuna}${cuando}. En todo Chile hay ${miles(d.total)} clientes sin luz.`
}
