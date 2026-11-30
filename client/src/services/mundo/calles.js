// Red de calles reales (OpenStreetMap) para manejar en la ciudad 3D de Google.
// La maqueta de Google es una sola cáscara (no sabe dónde está la calle); con esta red el auto
// va pegado al asfalto de verdad, dobla en las esquinas reales y nunca termina en un techo o un patio.
import { cargarTesela, teselaDe } from './teselas'

// Ancho aproximado de la calzada según el tipo de calle (metros)
const ANCHO = { motorway: 16, trunk: 14, primary: 12, secondary: 11, tertiary: 10, minor: 8, service: 6, raceway: 10 }
const CELDA = 40

export class RedCalles {
  constructor(proy) {
    this.proy = proy
    this.celdas = new Map()
    this.teselas = new Set()
    this.cargando = new Set()
    this.lista = false
  }
  /** Carga las calles de la zona (la tesela donde estás y las 8 vecinas). */
  cargarAlrededor(lat, lng) {
    const c = teselaDe(lat, lng)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const k = `${c.x + dx}/${c.y + dy}`
        if (this.teselas.has(k) || this.cargando.has(k)) continue
        this.cargando.add(k)
        cargarTesela(c.x + dx, c.y + dy, this.proy)
          .then((t) => {
            this.agregar(t.calles)
            this.teselas.add(k)
            if (dx === 0 && dy === 0) this.lista = true
          })
          .catch(() => {})
          .finally(() => this.cargando.delete(k))
      }
  }
  agregar(calles) {
    for (const f of calles) {
      const cl = f.props?.class
      if (f.tipo !== 2 || !ANCHO[cl] || f.props?.brunnel === 'tunnel') continue
      const w = ANCHO[cl] * (f.props?.oneway === 1 ? 0.8 : 1)
      for (const linea of f.g)
        for (let i = 1; i < linea.length; i++) {
          const [ax, az] = linea[i - 1]
          const [bx, bz] = linea[i]
          const s = { ax, az, bx, bz, w, cl }
          const x0 = Math.floor((Math.min(ax, bx) - w) / CELDA)
          const x1 = Math.floor((Math.max(ax, bx) + w) / CELDA)
          const z0 = Math.floor((Math.min(az, bz) - w) / CELDA)
          const z1 = Math.floor((Math.max(az, bz) + w) / CELDA)
          for (let x = x0; x <= x1; x++)
            for (let z = z0; z <= z1; z++) {
              const k = `${x},${z}`
              if (!this.celdas.has(k)) this.celdas.set(k, [])
              this.celdas.get(k).push(s)
            }
        }
    }
  }
  /** El punto de calle más cercano: dónde está, hacia dónde va la calle y qué tan lejos quedaste. */
  cercano(x, z, radio = 60) {
    let mejor = null
    const r = Math.ceil(radio / CELDA)
    const cx = Math.floor(x / CELDA)
    const cz = Math.floor(z / CELDA)
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        for (const s of this.celdas.get(`${cx + i},${cz + j}`) ?? []) {
          const dx = s.bx - s.ax
          const dz = s.bz - s.az
          const l2 = dx * dx + dz * dz || 1
          const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2))
          const px = s.ax + dx * t
          const pz = s.az + dz * t
          const d = Math.hypot(x - px, z - pz)
          if (!mejor || d < mejor.d) mejor = { x: px, z: pz, d, s, rumbo: (Math.atan2(dx, -dz) * 180) / Math.PI }
        }
    return mejor
  }
}
