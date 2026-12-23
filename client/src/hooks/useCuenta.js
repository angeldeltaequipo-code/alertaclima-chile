import { useEffect, useState } from 'react'
import { guardar, leer } from '../services/almacen'
import * as C from '../services/cuenta'
import { alCambiarSesion, sesionActual } from '../services/sesion'

/**
 * Estado de la cuenta.
 * estado: 'cargando' | 'desactivada' (el servidor aún no tiene inicio de sesión) | 'sin-sesion' | 'con-sesion'
 * `invitado`: la persona eligió mirar ZUMI sin cuenta. El clima, las alertas y el SOS funcionan igual;
 * lo que necesita cuenta (familia, chat, reportes, avisos) pide entrar en el momento, no antes.
 */
export function useCuenta({ enLinea }) {
  const [config, setConfig] = useState(null)
  const [sesion, setSesion] = useState(sesionActual)
  const [intento, setIntento] = useState(0)
  const [puerta, setPuerta] = useState(null) // motivo por el que se pide iniciar sesión, o null
  const [fallo, setFallo] = useState(false) // no se pudo consultar la configuración (sin internet o servidor caído)
  const [invitado, setInvitado] = useState(() => leer('invitado', false) === true)

  useEffect(
    () =>
      alCambiarSesion((s) => {
        setSesion(s)
        // Al entrar con cuenta, el modo invitado deja de hacer falta.
        if (s) {
          guardar('invitado', false)
          setInvitado(false)
        }
      }),
    []
  )

  // El servidor gratuito se duerme si nadie lo visita y tarda cerca de un minuto en despertar. En vez de
  // mostrar un error al primer intento, se insiste con paciencia (unos 80 s) y recién ahí se avisa.
  useEffect(() => {
    if (!enLinea || config) return
    setFallo(false)
    let vivo = true
    let t = null
    const esperas = [2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 15000, 15000]
    const probar = (n) =>
      C.configCuenta()
        .then((c) => vivo && setConfig(c))
        .catch(() => {
          if (!vivo) return
          if (n >= esperas.length) return setFallo(true)
          t = setTimeout(() => probar(n + 1), esperas[n])
        })
    probar(0)
    return () => {
      vivo = false
      clearTimeout(t)
    }
  }, [enLinea, config, intento])

  // Al abrir la app se confirma que la sesión sigue válida.
  useEffect(() => {
    if (enLinea && sesion?.token) C.confirmarSesion().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enLinea])

  const activa = config?.activa === true
  const estado = !config ? (sesion ? 'con-sesion' : 'cargando') : !activa ? 'desactivada' : sesion ? 'con-sesion' : 'sin-sesion'
  // El portón: se entra con cuenta o como invitado (mirando primero). Se cierra solo cuando el servidor
  // dice que las cuentas no están activas (así nadie queda afuera por una configuración a medias).
  const porton = sesion || invitado ? null : config ? (activa ? 'sin-sesion' : null) : fallo || !enLinea ? 'sin-conexion' : 'cargando'

  const entrarComoInvitado = () => {
    guardar('invitado', true)
    setInvitado(true)
  }

  /** Ejecuta `accion` si hay sesión (o si las cuentas no están activas); si no, muestra la puerta. */
  const conCuenta = (motivo, accion) => {
    if (!activa || sesion) return accion()
    setPuerta(motivo)
  }

  return {
    estado,
    activa,
    clientId: config?.googleClientId ?? null,
    usuario: sesion?.usuario ?? null,
    token: sesion?.token ?? null,
    puerta,
    pedir: setPuerta,
    cerrarPuerta: () => setPuerta(null),
    porton,
    invitado: invitado && !sesion,
    entrarComoInvitado,
    reintentar: () => setIntento((n) => n + 1),
    conCuenta,
    salir: C.salir,
    borrar: C.borrarCuenta,
  }
}
