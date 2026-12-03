import { useCallback, useEffect, useState } from 'react'
import { LIMITES_LIBRES, configPlanes, miPlan } from '../services/planes'

/**
 * Plan de la persona. Mientras el cobro no esté activo, todos tienen los límites amplios
 * y no se muestra nada de precios.
 */
export function usePlan({ enLinea, token }) {
  const [config, setConfig] = useState(null)
  const [mio, setMio] = useState(null)
  useEffect(() => {
    if (!enLinea || config) return
    configPlanes().then(setConfig).catch(() => {})
  }, [enLinea, config])
  const refrescar = useCallback(() => miPlan().then(setMio).catch(() => {}), [])
  useEffect(() => {
    if (token && config?.cobroActivo) refrescar()
    else setMio(null)
  }, [token, config?.cobroActivo, refrescar])
  // Al volver de Flow (?plan=gracias) se consulta varias veces, hasta que llegue el aviso del pago.
  useEffect(() => {
    if (!token || !new URLSearchParams(location.search).has('plan')) return
    let n = 0
    const id = setInterval(() => {
      refrescar()
      if (++n >= 6) clearInterval(id)
    }, 5000)
    return () => clearInterval(id)
  }, [token, refrescar])

  const cobro = Boolean(config?.cobroActivo)
  const plan = mio?.plan ?? 'gratis'
  const limites = !cobro ? LIMITES_LIBRES : (mio?.limites ?? config?.limites?.gratis ?? LIMITES_LIBRES)
  // Regalo de bienvenida: ZUMI Familia gratis los primeros 3 meses desde que se creó la cuenta
  const regalo = mio?.estado === 'bienvenida' && mio.venceEn ? { venceEn: new Date(mio.venceEn), dias: Math.max(0, Math.ceil((new Date(mio.venceEn) - Date.now()) / 864e5)) } : null
  // Prueba gratis sin tarjeta (como las apps de Shopify): días que quedan; al terminar vuelve sola a Gratis
  const prueba = mio?.estado === 'prueba' && mio.origen === 'prueba' && mio.venceEn ? { venceEn: new Date(mio.venceEn), dias: Math.max(1, Math.ceil((new Date(mio.venceEn) - Date.now()) / 864e5)) } : null
  return { cobro, plan, familia: plan === 'familia', pago: (plan === 'familia' || plan === 'zumi') && !regalo && !prueba, regalo, prueba, pruebaDisponible: Boolean(mio?.pruebaDisponible), mio, limites, precios: config?.precios ?? null, pagos: config?.pagos ?? {}, refrescar }
}
