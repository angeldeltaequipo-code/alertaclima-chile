import { Router } from 'express'
import { pool } from '../db/pool.js'
import { exigirCuenta } from '../services/cuentas.js'
import { confirmarAlta, darDeBaja, estadoConsejos, leerBaja, pedirConsejos } from '../services/correos.js'

/** Consejos por correo: confirmar, darse de baja y el estado en Ajustes. */
export function correosRouter({ db = pool } = {}) {
  const r = Router()
  const intento = (fn) => (req, res, next) => fn(req, res).catch(next)

  r.post('/alta', intento(async (req, res) => {
    await confirmarAlta(db, req.body?.ficha)
    res.json({ ok: true })
  }))

  // La usa la página de baja y también el botón «Anular suscripción» de Gmail (que manda la ficha en la dirección).
  r.post('/baja', intento(async (req, res) => {
    const id = leerBaja(req.query.t ?? req.body?.ficha)
    if (!id) return res.status(400).json({ error: 'Este enlace no es válido.' })
    await darDeBaja(db, id)
    res.json({ ok: true })
  }))
  // Algunos programas abren esa dirección con el navegador: ahí se muestra la página, sin dar de baja por accidente.
  r.get('/baja', (req, res) => res.redirect(302, `https://zumichile.com/correos/#baja=${encodeURIComponent(String(req.query.t ?? ''))}`))

  r.get('/mia', exigirCuenta(db), intento(async (req, res) => res.set('Cache-Control', 'no-store').json(await estadoConsejos(db, req.usuario.id))))
  r.post('/pedir', exigirCuenta(db), intento(async (req, res) => {
    await pedirConsejos(db, req.usuario, req.body?.correo)
    res.json({ ok: true })
  }))
  r.post('/quitar', exigirCuenta(db), intento(async (req, res) => {
    await darDeBaja(db, req.usuario.id)
    res.json({ ok: true })
  }))
  return r
}
