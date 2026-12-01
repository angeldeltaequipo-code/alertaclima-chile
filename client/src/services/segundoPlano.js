// «Que te encuentren aunque ZUMI esté cerrada» (solo en la app de Android).
//
// Si la persona lo activa, ZUMI sigue compartiendo su ubicación CIFRADA con su familia con la app
// cerrada o el teléfono bloqueado: así, si un hijo se pierde o alguien queda bajo escombros, su familia
// ve dónde está o el último lugar donde estuvo. Mientras está activo, Android muestra una notificación
// fija («ZUMI cuida a tu familia») y se puede apagar desde ahí o desde Mi familia.
//
// - Envía como máximo cada 2 minutos (o antes si te moviste más de 300 m), para cuidar la batería.
// - Nada nuevo viaja al servidor: es el mismo mensaje cifrado de Mi familia (ni ZUMI puede leerlo).
import { Capacitor, registerPlugin } from '@capacitor/core'
import { enviarUbicacion, leerGrupo } from './familiaGPS'
import { guardar, leer } from './almacen'

const BG = registerPlugin('BackgroundGeolocation')
const CLAVE = 'familia:segundo-plano'
const CADA_MS = 2 * 60e3

export const segundoPlanoDisponible = () => Capacitor.isNativePlatform?.() === true && Capacitor.getPlatform?.() === 'android'
export const segundoPlanoActivo = () => segundoPlanoDisponible() && leer(CLAVE, false) === true

let vigia = null
let ultimo = { t: 0, lat: 0, lng: 0 }
const lejos = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180)) > 0.3

async function arrancar() {
  if (vigia || !segundoPlanoDisponible()) return
  vigia = await BG.addWatcher(
    {
      backgroundTitle: 'ZUMI cuida a tu familia',
      backgroundMessage: 'Tu familia puede ver dónde estás. Para apagarlo, abre ZUMI → Mi familia.',
      requestPermissions: true,
      stale: false,
      distanceFilter: 50,
    },
    (loc, error) => {
      if (error) {
        if (error.code === 'NOT_AUTHORIZED') desactivarSegundoPlano()
        return
      }
      if (!loc || !leerGrupo()?.compartir) return
      const p = { t: Date.now(), lat: loc.latitude, lng: loc.longitude }
      if (p.t - ultimo.t < CADA_MS && !lejos(p, ultimo)) return
      ultimo = p
      enviarUbicacion({ coords: { latitude: loc.latitude, longitude: loc.longitude, accuracy: loc.accuracy, speed: loc.speed ?? null } }).catch(() => {})
    },
  )
}

/** La persona lo activó (después de leer la explicación). */
export async function activarSegundoPlano() {
  guardar(CLAVE, true)
  try {
    await arrancar()
    return true
  } catch {
    guardar(CLAVE, false)
    return false
  }
}

export async function desactivarSegundoPlano() {
  guardar(CLAVE, false)
  const id = vigia
  vigia = null
  if (id) await BG.removeWatcher({ id }).catch(() => {})
}

/** Al abrir la app: si estaba activo (y la familia sigue compartiendo), se reanuda. */
export function reanudarSegundoPlano() {
  if (segundoPlanoActivo() && leerGrupo()?.compartir) arrancar().catch(() => {})
}
