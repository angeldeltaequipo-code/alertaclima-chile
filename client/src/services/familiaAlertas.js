// Vigía familiar: cada 3 minutos (con la app abierta) revisa si algún integrante de tu familia está
// en una comuna con alerta oficial Amarilla o Roja de SENAPRED. Si aparece una nueva, te avisa con
// una notificación: «Tomás está en Providencia, con Alerta Roja por incendio forestal».
import { leerFamilia, leerGrupo, lugaresFamilia } from './familiaGPS'
import { anotarRastro, detectarEventos } from './familiaVida'
import { comunaEnPunto } from './comunas'
import { NIVELES, alertaPrincipal, estadoComuna } from './alertas'
import { cuidadoDe } from './familiaGPS'

const VISTOS = 'ac:familia-avisadas'
const vistos = () => {
  try {
    return JSON.parse(localStorage.getItem(VISTOS) ?? '{}')
  } catch {
    return {}
  }
}

async function avisar(titulo, cuerpo) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false
    const reg = await navigator.serviceWorker?.ready
    if (reg) await reg.showNotification(titulo, { body: cuerpo, icon: `${import.meta.env.BASE_URL}zumi/viajes/avatar.png`, tag: `familia-${titulo}`, vibrate: [200, 100, 200] })
    else new Notification(titulo, { body: cuerpo })
    return true
  } catch {
    return false
  }
}

/** Avisa en el teléfono las llegadas, salidas y baterías bajas de la familia. */
export async function avisarEventos(nuevos = []) {
  for (const e of nuevos) {
    if (e.yo) continue
    await avisar(`${e.icono} ${e.texto}`, e.tipo === 'bateria' ? 'Puede que pronto deje de compartir su ubicación.' : `A las ${new Date(e.t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}. Revisa «Mi familia».`)
  }
}

export async function revisarFamilia() {
  if (!leerGrupo()) return []
  const lista = await leerFamilia()
  anotarRastro(lista)
  await avisarEventos(detectarEventos(lista, lugaresFamilia()))
  const v = vistos()
  const avisos = []
  // Alguien pidió ayuda o avisó que está bien: se avisa una vez por cada aviso.
  for (const m of lista.filter((x) => !x.yo && x.estado && Date.now() - x.estado.t < 24 * 3600e3)) {
    const clave = `estado:${m.id}:${m.estado.t}`
    if (v[clave]) continue
    v[clave] = Date.now()
    if (m.estado.v === 'ayuda') await avisar(`🆘 ${m.nombre} necesita ayuda`, `${m.nombre} pidió ayuda desde ZUMI. Abre «Mi familia» para ver dónde está y cómo llegar.`)
    else await avisar(`✓ ${m.nombre} está bien`, `${m.nombre} avisó que está bien.`)
  }
  // Cuidado diario: «amaneció bien» una vez al día; «no ha avisado» una vez al día, pasada su hora.
  const hoy = new Date().toDateString()
  for (const m of lista.filter((x) => !x.yo && x.cuidado)) {
    const c = cuidadoDe(m)
    if (!c) continue
    if (c.estado === 'aviso' && !v[`amanecio:${m.id}:${hoy}`]) {
      v[`amanecio:${m.id}:${hoy}`] = Date.now()
      await avisar(`☀️ ${m.nombre} amaneció bien`, `Avisó a las ${new Date(c.t).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}.`)
    } else if (c.estado === 'sin-aviso' && !v[`sin-aviso:${m.id}:${hoy}`]) {
      v[`sin-aviso:${m.id}:${hoy}`] = Date.now()
      const texto = `${m.nombre} no ha avisado cómo amaneció (su hora era ${c.hasta}).`
      avisos.push(`${texto} ¿Le llamas?`)
      await avisar(`⚠ ${m.nombre} no ha avisado hoy`, `${texto} Abre «Mi familia» para llamar con un toque.`)
    }
  }
  for (const m of lista.filter((x) => !x.yo && Date.now() - x.t < 6 * 3600e3)) {
    const c = await comunaEnPunto(m.lat, m.lng).catch(() => null)
    if (!c) continue
    const e = await estadoComuna(c.cut).catch(() => null)
    const a = e?.tipo === 'ok' ? alertaPrincipal(e.alertas) : null
    if (!a || NIVELES[a.nivel].gravedad < 2) continue
    const clave = `${m.id}:${a.id}`
    if (v[clave]) continue
    v[clave] = Date.now()
    const texto = `${m.nombre} está en ${c.nombre}, con ${NIVELES[a.nivel].etiqueta} por ${String(a.amenaza).toLowerCase()}.`
    avisos.push(texto)
    await avisar(`⚠ ${m.nombre} está en zona de alerta`, `${texto} Revisa «Mi familia».`)
  }
  try {
    localStorage.setItem(VISTOS, JSON.stringify(v))
  } catch {
    /* sin almacenamiento */
  }
  if (avisos.length) window.dispatchEvent(new CustomEvent('ac:familia-alerta', { detail: avisos }))
  return avisos
}

let reloj = null
export function vigiaFamiliar() {
  if (reloj) return
  const correr = () => !document.hidden && revisarFamilia().catch(() => {})
  setTimeout(correr, 8000)
  reloj = setInterval(correr, 3 * 60e3)
}
