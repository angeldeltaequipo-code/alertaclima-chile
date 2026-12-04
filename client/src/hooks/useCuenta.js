import { useEffect, useState } from 'react'
import * as C from '../services/cuenta'
import { alCambiarSesion, sesionActual } from '../services/sesion'

/**
 * Estado de la cuenta.
 * estado: 'cargando' | 'desactivada' (el servidor aún no tiene inicio de sesión) | 'sin-sesion' | 'con-sesion'
 */
export function useCuenta({ enLinea }) {
  const [config, setConfig] = useState(null)
  const [sesion, setSesion] = useState(sesionActual)
  const [intento, setIntento] = useState(0)
  const [puerta, setPuerta] = useState(null) // motivo por el que se pide iniciar sesión, o null
  const [fallo, setFallo] = useState(false) // no se pudo consultar la configuración (sin internet o servidor caído)

  useEffect(() => alCambiarSesion(setSesion), [])

  useEffect(() => {
    if (!enLinea || config) return
    setFallo(false)
    C.configCuenta()
      .then(setConfig)
      .catch(() => setFallo(true))
  }, [enLinea, config, intento])

  // Al abrir la app se confirma que la sesión sigue válida.
  useEffect(() => {
    if (enLinea && sesion?.token) C.confirmarSesion().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enLinea])

  const activa = config?.activa === true
  const estado = !config ? (sesion ? 'con-sesion' : 'cargando') : !activa ? 'desactivada' : sesion ? 'con-sesion' : 'sin-sesion'
  // El portón: la única forma de entrar es con cuenta. Se cierra solo cuando el servidor dice que las
  // cuentas no están activas (así nadie queda afuera por una configuración a medias).
  const porton = sesion ? null : config ? (activa ? 'sin-sesion' : null) : fallo || !enLinea ? 'sin-conexion' : 'cargando'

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
    reintentar: () => setIntento((n) => n + 1),
    conCuenta,
    salir: C.salir,
    borrar: C.borrarCuenta,
  }
}
