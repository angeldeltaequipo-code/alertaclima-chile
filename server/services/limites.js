// Límite de peticiones por IP, en memoria (un solo servidor). Protege de abusos y de quien intenta
// saturar la API o adivinar claves. Los valores son holgados: en Chile muchas personas comparten
// la misma IP del celular (CGNAT) o el wifi de la casa.
export function limitePorIp({ ventanaMs, max, mensaje = 'Demasiadas solicitudes. Espera un momento y vuelve a intentar.', ahora = () => Date.now() }) {
  const cuentas = new Map() // ip -> { desde, n }
  const reloj = setInterval(() => {
    const t = ahora()
    for (const [ip, c] of cuentas) if (t - c.desde > ventanaMs) cuentas.delete(ip)
  }, Math.max(ventanaMs, 60_000))
  reloj.unref?.()
  const middleware = (req, res, next) => {
    const t = ahora()
    const ip = req.ip ?? 'sin-ip'
    let c = cuentas.get(ip)
    if (!c || t - c.desde > ventanaMs) {
      c = { desde: t, n: 0 }
      cuentas.set(ip, c)
    }
    c.n++
    if (c.n > max) {
      res.set('Retry-After', String(Math.ceil((c.desde + ventanaMs - t) / 1000)))
      return res.status(429).json({ error: mensaje })
    }
    next()
  }
  middleware.cuentas = cuentas
  return middleware
}

/**
 * Cuántos proxies hay entre la persona y el servidor. En Render la petición pasa por Cloudflare y por
 * el balanceador de Render (3 direcciones en X-Forwarded-For, medido el 1-dic-2026). Confiar en «toda la
 * cadena» (true) dejaría a cualquiera inventar su IP con esa cabecera y saltarse los límites.
 */
export function confianzaProxy(valor = process.env.TRUST_PROXY) {
  if (valor === 'false' || valor === '0') return false
  if (/^\d+$/.test(String(valor ?? ''))) return Number(valor)
  return 3
}
