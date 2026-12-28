// La ciudad que se ve en el juego: construye casas, techos, calles, veredas, árboles, faroles, postes, el agua y
// el hito de cada ciudad (juego/ciudades.js) con materiales realistas, y maneja la luz según la hora.
// Todo lo quieto se une en pocas mallas: se dibuja rápido también en un teléfono modesto.
// Las reglas del juego, los choques y las misiones viven en ciudad3d.js.
import * as THREE from 'three'
import { dibujarCielo } from './cielo'
import { asfalto, azar, bocanada, fachada, follaje, normalAgua, pasto, primerPiso, techo, vereda } from './texturas'

export const ALTO_VEREDA = 0.14
const PISO1 = 3.4
const PISO = 3

/** Junta caras sueltas en una sola malla (posición, normal, uv y color). */
class Malla {
  constructor() {
    this.p = []
    this.n = []
    this.u = []
    this.c = []
  }
  /** Cara de cuatro puntos en orden antihorario vista desde afuera. uv: [u0, v0, u1, v1]. */
  cara(a, b, c, d, [u0, v0, u1, v1], col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    this.p.push(...a, ...b, ...c, ...a, ...c, ...d)
    this.u.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
    for (let i = 0; i < 6; i++) this.n.push(nx, ny, nz), this.c.push(col.r, col.g, col.b)
  }
  triangulo(a, b, c, col, uv = [0, 0, 1, 0, 0.5, 1]) {
    const v1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const n = v1.cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize()
    this.p.push(...a, ...b, ...c)
    this.u.push(...uv)
    for (let i = 0; i < 3; i++) this.n.push(n.x, n.y, n.z), this.c.push(col.r, col.g, col.b)
  }
  /** Caja centrada en x, z y con su base en y. `sin`: caras que no hacen falta ('abajo'). */
  caja(x, y, z, w, h, d, col, esc = 0) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h
    const uv = (a, b) => (esc ? [0, 0, a / esc, b / esc] : [0, 0, 1, 1])
    this.cara([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], uv(w, h), col)
    this.cara([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], uv(w, h), col)
    this.cara([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], uv(d, h), col)
    this.cara([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], uv(d, h), col)
    this.cara([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv(w, d), col)
  }
  /** Suma una geometría cualquiera ya puesta en su lugar. */
  geo(g, col) {
    const q = g.index ? g.toNonIndexed() : g
    this.p.push(...q.attributes.position.array)
    this.n.push(...q.attributes.normal.array)
    const k = q.attributes.position.count
    if (q.attributes.uv) this.u.push(...q.attributes.uv.array)
    else for (let i = 0; i < k; i++) this.u.push(0, 0)
    for (let i = 0; i < k; i++) this.c.push(col.r, col.g, col.b)
  }
  get vacia() {
    return !this.p.length
  }
  malla(mat, { proyecta = true, recibe = true } = {}) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    const m = new THREE.Mesh(g, mat)
    m.castShadow = proyecta
    m.receiveShadow = recibe
    m.matrixAutoUpdate = false
    return m
  }
}
const C = (h) => new THREE.Color(h)
const tinte = (h, r, d = 0.1) => C(h).multiplyScalar(1 - d + r() * d * 2)

/** Los sitios con casa o edificio: 4 por manzana. La manzana al norte de la plaza queda para el hito. */
export function crearLotes(ciudad, manzanas) {
  const r = azar(2026 + ciudad.nombre.length * 97)
  const lotes = []
  const { casas } = ciudad
  for (const m of manzanas) {
    if (m.x === 0 && m.z === -29) continue
    const centro = Math.hypot(m.x, m.z) < 48
    for (const [dx, dz] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2], [5.2, 5.2]]) {
      const a = 7.6 + r() * 1.6
      const [p0, p1] = centro ? casas.pisosCentro : casas.pisosBarrio
      const pisos = Math.round(p0 + r() * (p1 - p0))
      const alta = centro ? r() > 0.25 : r() > 0.8
      const h = PISO1 + (pisos - 1) * PISO
      lotes.push({ x: m.x + dx, z: m.z + dz, a, pisos, h, tipo: alta ? casas.alta : casas.baja, aguas: pisos < 5 && r() < casas.aguas, tienda: centro ? r() > 0.25 : r() > 0.68, dx: Math.sign(dx), dz: Math.sign(dz), s: r() })
    }
  }
  return lotes
}

export function crearAmbiente({ renderer, escena, ciudad, momento, lotes, manzanas, altura, MUNDO, LINEAS, cajas, fina = true }) {
  const noche = momento === 'noche'
  const r = azar(4242)
  const grupo = new THREE.Group()
  escena.add(grupo)
  const poner = (m) => (grupo.add(m), m)
  const G = {} // materiales
  const vc = { vertexColors: true }
  const { casas, colores } = ciudad
  const tipos = [...new Set([casas.baja, casas.alta, ...lotes.map((l) => l.tipo)])]
  const muros = Object.fromEntries(tipos.map((t, i) => [t, { malla: new Malla(), mat: Object.assign(fachada(t, noche, 5 + i * 9), vc) }]))
  const local = { malla: new Malla(), mat: Object.assign(primerPiso(noche, casas.baja), vc) }
  const tejado = { malla: new Malla(), mat: Object.assign(techo(casas.techo === 'plano' ? 'teja' : casas.techo), vc) }
  const losa = { malla: new Malla(), mat: Object.assign(techo('plano'), vc) }
  G.liso = new THREE.MeshStandardMaterial({ ...vc, roughness: 0.82 })
  G.metal = new THREE.MeshStandardMaterial({ ...vc, roughness: 0.42, metalness: 0.55 })
  G.vidrio = new THREE.MeshStandardMaterial({ color: 0x8fb0c4, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35 })
  const liso = new Malla()
  const metal = new Malla()
  const blanco = C(0xffffff)

  // ---------------------------------------------------------------- Casas y edificios
  /** Una pared de `ancho` metros. k: 0 +z, 1 −z, 2 +x, 3 −x. Devuelve los puntos de izquierda y derecha vistos de afuera. */
  const lado = (x, z, a, k) =>
    k === 0 ? [[x - a / 2, z + a / 2], [x + a / 2, z + a / 2]]
    : k === 1 ? [[x + a / 2, z - a / 2], [x - a / 2, z - a / 2]]
    : k === 2 ? [[x + a / 2, z + a / 2], [x + a / 2, z - a / 2]]
    : [[x - a / 2, z - a / 2], [x - a / 2, z + a / 2]]
  const FUERA = [[0, 1], [0, -1], [1, 0], [-1, 0]]

  function levantar(l, base = 0) {
    const color = tinte(colores[Math.floor(l.s * 997) % colores.length], r, 0.06)
    const tint = l.tipo === 'vidrio' ? tinte(0xe8f0f6, r, 0.08) : color
    const { malla } = muros[l.tipo]
    const alaCalle = (k) => (k < 2 ? FUERA[k][1] === l.dz : FUERA[k][0] === l.dx)
    // primer piso: vitrinas hacia la calle, entradas de casa en lo demás
    for (let k = 0; k < 4; k++) {
      const [i, d] = lado(l.x, l.z, l.a, k)
      for (let n = 0; n < 2; n++) {
        const tienda = l.tienda && alaCalle(k)
        const celda = tienda ? Math.floor(r() * 8) : 8 + Math.floor(r() * 8)
        const u = (celda % 4) / 4
        const v = 1 - Math.floor(celda / 4) / 4
        const p = (f) => [i[0] + (d[0] - i[0]) * f, i[1] + (d[1] - i[1]) * f]
        const [ax, az] = p(n / 2)
        const [bx, bz] = p((n + 1) / 2)
        local.malla.cara([ax, base, az], [bx, base, bz], [bx, base + PISO1, bz], [ax, base + PISO1, az], [u + 0.002, v - 0.25 + 0.002, u + 0.248, v - 0.002], tienda ? blanco : color)
        if (tienda && r() > 0.45) {
          // toldo a rayas
          const [ox, oz] = FUERA[k]
          const t1 = C([0xc0392b, 0x1f6f54, 0x1d4e89, 0xd98a1f][Math.floor(r() * 4)])
          for (let q = 0; q < 6; q++) {
            const s0 = p((n + 0.06 + (q / 6) * 0.88) / 2)
            const s1 = p((n + 0.06 + ((q + 1) / 6) * 0.88) / 2)
            const y1 = base + 2.62
            const y0 = base + 2.2
            liso.cara([s0[0] + ox * 1.1, y0, s0[1] + oz * 1.1], [s1[0] + ox * 1.1, y0, s1[1] + oz * 1.1], [s1[0] + ox * 0.02, y1, s1[1] + oz * 0.02], [s0[0] + ox * 0.02, y1, s0[1] + oz * 0.02], [0, 0, 1, 1], q % 2 ? blanco : t1)
          }
        }
      }
    }
    // pisos de arriba; las torres muy altas se angostan al final
    const altoArriba = (l.pisos - 1) * PISO
    const tramos = l.pisos > 11 ? [[0, Math.round(l.pisos * 0.68) - 1, l.a], [Math.round(l.pisos * 0.68) - 1, l.pisos - 1, l.a * 0.74]] : [[0, l.pisos - 1, l.a]]
    const ox = Math.floor(r() * 4)
    const oy = Math.floor(r() * 4)
    for (const [f0, f1, a] of tramos) {
      const y0 = base + PISO1 + f0 * PISO
      const y1 = base + PISO1 + f1 * PISO
      const vanos = Math.max(2, Math.round(a / 2.7))
      if (y1 > y0)
        for (let k = 0; k < 4; k++) {
          const [i, d] = lado(l.x, l.z, a, k)
          malla.cara([i[0], y0, i[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [i[0], y1, i[1]], [(ox + k) / 4, (oy + f0) / 4, (ox + k + vanos) / 4, (oy + f1) / 4], tint)
          if (l.tipo === 'depto' && alaCalle(k)) {
            // balcones de verdad, saliendo del muro
            const [nx, nz] = FUERA[k]
            for (let f = f0; f < f1; f++)
              for (let b = 0; b < vanos; b++) {
                if ((ox + k + b) % 2) continue
                const m = (b + 0.5) / vanos
                const bx = i[0] + (d[0] - i[0]) * m + nx * 0.5
                const bz = i[1] + (d[1] - i[1]) * m + nz * 0.5
                const yb = base + PISO1 + f * PISO
                liso.caja(bx, yb - 0.02, bz, nx ? 1 : 2.35, 0.16, nx ? 2.35 : 1, C(0xc7c2b8))
                metal.caja(bx + nx * 0.48, yb + 0.14, bz + nz * 0.48, nx ? 0.05 : 2.3, 0.86, nx ? 2.3 : 0.05, C(0x5a6671))
              }
          }
        }
      if (a !== l.a) losa.malla.cara([l.x - l.a / 2, y0 + 0.01, l.z + l.a / 2], [l.x + l.a / 2, y0 + 0.01, l.z + l.a / 2], [l.x + l.a / 2, y0 + 0.01, l.z - l.a / 2], [l.x - l.a / 2, y0 + 0.01, l.z - l.a / 2], [0, 0, 2, 2], blanco)
    }
    // cornisa sobre el primer piso y remate
    const claro = color.clone().lerp(blanco, 0.45)
    if (l.tipo !== 'vidrio') liso.caja(l.x, base + PISO1 - 0.1, l.z, l.a + 0.34, 0.2, l.a + 0.34, claro)
    const y = base + PISO1 + altoArriba
    const a = tramos.at(-1)[2]
    if (l.aguas) {
      // techo a dos aguas, con alero y frontón
      const h = a * (casas.techo === 'tejuela' ? 0.52 : 0.3)
      const o = 0.55
      const eje = l.s > 0.5
      const m = a / 2 + o
      const P = (u, yy, v) => (eje ? [l.x + u, yy, l.z + v] : [l.x + v, yy, l.z - u])
      const col = casas.techo === 'zinc' ? tinte([0x9aa3a8, 0xa8483a, 0x4f6f86, 0x7f8a78][Math.floor(r() * 4)], r, 0.1) : tinte(0xffffff, r, 0.12)
      const L = Math.hypot(m, h) / 3.4
      const yb = y - (h * o) / (a / 2)
      tejado.malla.cara(P(-m, yb, m), P(m, yb, m), P(m, y + h, 0), P(-m, y + h, 0), [0, 0, (2 * m) / 3.4, L], col)
      tejado.malla.cara(P(m, yb, -m), P(-m, yb, -m), P(-m, y + h, 0), P(m, y + h, 0), [0, 0, (2 * m) / 3.4, L], col)
      // canto y cara de abajo del alero
      const b = C(casas.techo === 'tejuela' ? 0x5b4630 : 0xe9e3d6)
      for (const s of [-1, 1]) {
        const q = [P(s * a / 2, y, -a / 2 * s), P(s * a / 2, y, a / 2 * s), P(s * a / 2, y + h, 0)]
        liso.triangulo(s > 0 ? q[1] : q[1], s > 0 ? q[0] : q[0], q[2], color)
        liso.triangulo(q[0], q[1], q[2], color)
      }
      liso.cara(P(-m, yb - 0.02, -m), P(m, yb - 0.02, -m), P(m, yb - 0.02, m), P(-m, yb - 0.02, m), [0, 0, 1, 1], b)
      liso.caja(l.x, yb - 0.12, l.z, a + 2 * o, 0.12, a + 2 * o, b)
      if (r() > 0.4) {
        const cx = l.x + (r() - 0.5) * a * 0.5
        const cz = l.z + (r() - 0.5) * a * 0.3
        liso.caja(cx, y + h * 0.35, cz, 0.62, h * 0.95, 0.62, C(0x8f5a45))
        metal.geo(new THREE.CylinderGeometry(0.14, 0.14, 0.7, 8).translate(cx, y + h * 1.3 + 0.3, cz), C(0x777c80))
      }
    } else {
      // azotea: pretil, gravilla y las cosas que hay arriba
      losa.malla.cara([l.x - a / 2, y + 0.02, l.z + a / 2], [l.x + a / 2, y + 0.02, l.z + a / 2], [l.x + a / 2, y + 0.02, l.z - a / 2], [l.x - a / 2, y + 0.02, l.z - a / 2], [0, 0, a / 4, a / 4], blanco)
      const pc = l.tipo === 'vidrio' ? C(0x55626d) : claro
      for (const s of [-1, 1]) {
        liso.caja(l.x, y - 0.12, l.z + (s * (a - 0.1)) / 2, a + 0.3, 0.78, 0.26, pc)
        liso.caja(l.x + (s * (a - 0.1)) / 2, y - 0.12, l.z, 0.26, 0.78, a + 0.3, pc)
      }
      const t = r()
      if (t > 0.62) metal.geo(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 14).translate(l.x - 1.6, y + 1.25, l.z + 1.2), C(0xd8dcdd))
      else if (t > 0.3) {
        liso.caja(l.x + 1.4, y, l.z - 1.2, 2.3, 2.2, 2.3, claro)
        metal.caja(l.x - 1.5, y, l.z + 1.4, 1.2, 0.85, 1, C(0xbfc4c6))
      } else metal.caja(l.x, y, l.z + 1.2, 1.5, 0.8, 1.1, C(0xc6caca))
      if (r() > 0.55) metal.geo(new THREE.CylinderGeometry(0.035, 0.05, 3.4, 5).translate(l.x + 2, y + 1.7, l.z + 2), C(0x5f666c))
      if (l.pisos > 14) metal.geo(new THREE.CylinderGeometry(0.06, 0.16, 9, 6).translate(l.x, y + 4.5, l.z), C(0xd23c30))
    }
  }
  for (const l of lotes) levantar(l)

  // casas de las afueras (solo para mirar): cierran el horizonte en vez de un borde vacío
  const lejos = []
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      const x = i * 24 + (r() - 0.5) * 7
      const z = j * 24 + (r() - 0.5) * 7
      if (x < -84 || (Math.abs(x) < 114 && Math.abs(z) < 114) || altura(x, z) > 0.05) continue
      const pisos = Math.max(1, Math.round((r() < 0.75 ? casas.pisosBarrio[0] : casas.pisosBarrio[1]) + (r() - 0.4)))
      lejos.push({ x, z, a: 8 + r() * 4, pisos, h: 0, tipo: casas.baja, aguas: r() < casas.aguas, tienda: false, dx: 1, dz: 1, s: r() })
    }
  for (const l of lejos) levantar(l)
  if (ciudad.ascensor) {
    // Valparaíso: casas trepando el cerro, por el lado de atrás (la subida queda libre)
    for (let i = 0; i < 26; i++) {
      const a = -1.75 + r() * 2.3
      const d = 22 + r() * 24
      const x = MUNDO.cerro.x + Math.cos(a) * d
      const z = MUNDO.cerro.z + Math.sin(a) * d
      if (x < 102 && z > -104) continue
      const y = altura(x, z)
      levantar({ x, z, a: 5 + r() * 2.4, pisos: 2 + Math.floor(r() * 2), h: 0, tipo: 'calamina', aguas: r() > 0.4, tienda: false, dx: 1, dz: 1, s: r() }, y - 1.2)
    }
  }

  // ---------------------------------------------------------------- El hito, al norte de la plaza
  const alHito = { giran: [] }
  const HX = 0
  const HZ = -29
  const caja = (x, z, w, d) => cajas.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 })
  const bola = (rr, x, y, z, m, col, media = true) => m.geo(new THREE.SphereGeometry(rr, 20, 12, 0, 6.2832, 0, media ? 1.5708 : 3.1416).translate(x, y, z), C(col))
  const arcoPuerta = (x, y, z, w, h, col) => {
    liso.caja(x, y, z, w, h, 0.16, C(col))
    liso.geo(new THREE.CylinderGeometry(w / 2, w / 2, 0.16, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(x, y + h, z), C(col))
  }
  const cartelReloj = (x, y, z, ry, rr) => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#fbf6e8'
    g.beginPath()
    g.arc(64, 64, 62, 0, 7)
    g.fill()
    g.lineWidth = 6
    g.strokeStyle = '#2b2622'
    g.stroke()
    for (let i = 0; i < 12; i++) {
      g.save()
      g.translate(64, 64)
      g.rotate((i * Math.PI) / 6)
      g.fillStyle = '#2b2622'
      g.fillRect(-3, -54, 6, i % 3 ? 8 : 15)
      g.restore()
    }
    const ahora = new Date()
    const mano = (ang, largo, w) => {
      g.save()
      g.translate(64, 64)
      g.rotate(ang)
      g.fillStyle = '#2b2622'
      g.fillRect(-w / 2, -largo, w, largo + 7)
      g.restore()
    }
    mano(((ahora.getHours() % 12) + ahora.getMinutes() / 60) * (Math.PI / 6), 30, 8)
    mano(ahora.getMinutes() * (Math.PI / 30), 46, 5)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    const m = new THREE.Mesh(new THREE.CircleGeometry(rr, 28), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: noche ? 0.75 : 0 }))
    m.position.set(x, y, z)
    m.rotation.y = ry
    poner(m)
  }
  if (ciudad.hito === 'catedral') {
    const lad = C(0xb7714f)
    const pie = C(0xe9dcc2)
    liso.caja(HX, 0, HZ - 1, 11.6, 9.5, 17, lad)
    for (const s of [-1, 1]) {
      // torres del frente, con campanario y cúpula
      liso.caja(HX + s * 7, 0, HZ + 5.6, 4.4, 16, 4.4, lad)
      for (const y of [4.6, 9.4, 16]) liso.caja(HX + s * 7, y, HZ + 5.6, 4.9, 0.45, 4.9, pie)
      for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) liso.caja(HX + s * 7 + ox, 16.4, HZ + 5.6 + oz, 0.8, 3.4, 0.8, pie)
      liso.caja(HX + s * 7, 19.8, HZ + 5.6, 4.6, 0.4, 4.6, pie)
      bola(1.95, HX + s * 7, 20.2, HZ + 5.6, metal, 0x5f8d7c)
      metal.geo(new THREE.CylinderGeometry(0.05, 0.05, 2, 6).translate(HX + s * 7, 23, HZ + 5.6), C(0xd9b55a))
      metal.caja(HX + s * 7, 23.2, HZ + 5.6, 0.8, 0.1, 0.1, C(0xd9b55a))
      metal.geo(new THREE.CylinderGeometry(0.35, 0.75, 1.1, 14).translate(HX + s * 7, 17.6, HZ + 5.6), C(0x9b7b3c))
      for (const y of [6, 10.8]) arcoPuerta(HX + s * 7, y, HZ + 7.82, 1.1, 2, 0x2a323b)
    }
    // frontis: frontón, rosetón y tres puertas
    liso.caja(HX, 0, HZ + 7.2, 9.8, 11.5, 0.9, lad)
    liso.triangulo([HX - 4.9, 11.5, HZ + 7.65], [HX + 4.9, 11.5, HZ + 7.65], [HX, 15.2, HZ + 7.65], lad)
    liso.caja(HX, 11.4, HZ + 7.3, 10.2, 0.35, 1.1, pie)
    arcoPuerta(HX, 0.1, HZ + 7.7, 2.5, 3.6, 0x5a3420)
    for (const s of [-1, 1]) arcoPuerta(HX + s * 3.3, 0.1, HZ + 7.7, 1.5, 2.7, 0x5a3420)
    liso.geo(new THREE.TorusGeometry(1.45, 0.24, 8, 30).translate(HX, 8, HZ + 7.7), pie)
    const roseton = new THREE.Mesh(new THREE.CircleGeometry(1.4, 28), new THREE.MeshStandardMaterial({ color: 0x35528f, emissive: 0x6f8fff, emissiveIntensity: noche ? 0.9 : 0.05, roughness: 0.12 }))
    roseton.position.set(HX, 8, HZ + 7.7)
    poner(roseton)
    for (let i = 0; i < 6; i++) liso.geo(new THREE.BoxGeometry(0.09, 2.7, 0.08).rotateZ((i * Math.PI) / 6).translate(HX, 8, HZ + 7.75), pie)
    // nave: techo a dos aguas y cúpula al fondo
    const m = 6.5
    tejado.malla.cara([HX + m, 9.2, HZ + 7], [HX + m, 9.2, HZ - 9.9], [HX, 13, HZ - 9.9], [HX, 13, HZ + 7], [0, 0, 5, 2.2], blanco)
    tejado.malla.cara([HX - m, 9.2, HZ - 9.9], [HX - m, 9.2, HZ + 7], [HX, 13, HZ + 7], [HX, 13, HZ - 9.9], [0, 0, 5, 2.2], blanco)
    liso.geo(new THREE.CylinderGeometry(3.2, 3.2, 3, 22).translate(HX, 13, HZ - 5.6), pie)
    bola(3.3, HX, 14.5, HZ - 5.6, metal, 0x5f8d7c)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) liso.caja(HX + s * 5.95, 0, HZ - 7.5 + i * 3.8, 0.7, 8, 0.8, pie)
    for (let i = 0; i < 3; i++) liso.caja(HX, 0.1 + i * 0.12, HZ + 8.9 - i * 0.32, 10 - i * 0.7, 0.13, 1.6, C(0xbdb3a2))
    caja(HX, HZ - 1, 12, 17.6)
    caja(HX - 7, HZ + 5.6, 4.8, 4.8)
    caja(HX + 7, HZ + 5.6, 4.8, 4.8)
  } else if (ciudad.hito === 'reloj') {
    // edificio histórico angosto con torre de reloj y cúpula
    const col = C(ciudad.ascensor ? 0xe6d3b1 : 0xcfa47c)
    const pie = C(0xf6efe0)
    liso.caja(HX, 0, HZ, 17, 0.6, 15, C(0x9d9384))
    for (let k = 0; k < 4; k++) {
      const [w, d] = [16, 14]
      const x0 = HX - w / 2, x1 = HX + w / 2, z0 = HZ - d / 2, z1 = HZ + d / 2
      const [i, e, L] = [[[x0, z1], [x1, z1], 6], [[x1, z0], [x0, z0], 6], [[x1, z1], [x1, z0], 5], [[x0, z0], [x0, z1], 5]][k]
      const t = muros.estuco ?? muros[casas.baja]
      t.malla.cara([i[0], 0.6, i[1]], [e[0], 0.6, e[1]], [e[0], 9.6, e[1]], [i[0], 9.6, i[1]], [0, 0, L / 4, 3 / 4], col)
    }
    for (const y of [3.5, 6.5, 9.6]) liso.caja(HX, y, HZ, 16.6, 0.32, 14.6, pie)
    losa.malla.cara([HX - 8, 10, HZ + 7], [HX + 8, 10, HZ + 7], [HX + 8, 10, HZ - 7], [HX - 8, 10, HZ - 7], [0, 0, 4, 4], blanco)
    for (let i = -4; i <= 4; i++) if (i) liso.caja(HX + i * 1.9, 9.9, HZ + 7.1, 0.3, 0.9, 0.3, pie)
    liso.caja(HX, 0.6, HZ + 6.6, 5, 16.4, 4.4, col)
    for (const y of [9.9, 13.4, 17]) liso.caja(HX, y, HZ + 6.6, 5.5, 0.4, 4.9, pie)
    arcoPuerta(HX, 0.6, HZ + 8.86, 2, 2.9, 0x4a2f1d)
    for (const x of [-1, 1]) for (const y of [5, 10.6]) arcoPuerta(HX + x * 1.2, y, HZ + 8.84, 0.85, 1.7, 0x2a323b)
    cartelReloj(HX, 15.2, HZ + 8.9, 0, 1.25)
    cartelReloj(HX + 2.56, 15.2, HZ + 6.6, Math.PI / 2, 1.2)
    cartelReloj(HX - 2.56, 15.2, HZ + 6.6, -Math.PI / 2, 1.2)
    liso.geo(new THREE.CylinderGeometry(1.9, 2.1, 1.7, 8).translate(HX, 18.2, HZ + 6.6), pie)
    bola(2.05, HX, 19, HZ + 6.6, metal, ciudad.ascensor ? 0x4e8f86 : 0x9a5b3a)
    metal.geo(new THREE.CylinderGeometry(0.05, 0.16, 3.4, 8).translate(HX, 22.4, HZ + 6.6), C(0xd9b55a))
    caja(HX, HZ, 17, 15)
    caja(HX, HZ + 7.2, 5.4, 5)
  } else if (ciudad.hito === 'torre') {
    // una torre de vidrio muy alta que se angosta hacia arriba, con su corona
    const { malla } = muros.vidrio
    const H = [0, 34, 66, 92]
    const A = [15, 13.4, 11.4, 8.4]
    for (let t = 0; t < 3; t++)
      for (let k = 0; k < 4; k++) {
        const [i0, d0] = lado(HX, HZ, A[t], k)
        const [i1, d1] = lado(HX, HZ, A[t + 1], k)
        malla.cara([i0[0], H[t] + 4, i0[1]], [d0[0], H[t] + 4, d0[1]], [d1[0], H[t + 1] + 4, d1[1]], [i1[0], H[t + 1] + 4, i1[1]], [0, H[t] / 12, 5 / 4, H[t + 1] / 12], C(0xdfeaf2))
      }
    liso.caja(HX, 0, HZ, 17.5, 4, 17.5, C(0x6d7780))
    for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) metal.caja(HX + i * 2.4, 0.2, HZ + s * 8.85, 0.22, 3.6, 0.22, C(0xdfe5e8))
    const vit = new THREE.Mesh(new THREE.BoxGeometry(17, 3.2, 17.9), G.vidrio)
    vit.position.set(HX, 1.9, HZ)
    poner(vit)
    for (let i = 0; i < 4; i++) {
      const [q] = lado(HX, HZ, 7.6, i)
      metal.geo(new THREE.CylinderGeometry(0.1, 0.22, 16, 6).translate(q[0], 103, q[1]), C(0xc9d2d8))
    }
    metal.geo(new THREE.CylinderGeometry(0.08, 0.3, 22, 8).translate(HX, 108, HZ), C(0xc9d2d8))
    const baliza = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }))
    baliza.position.set(HX, 119, HZ)
    alHito.baliza = poner(baliza)
    caja(HX, HZ, 17.5, 17.5)
  } else {
    // Pucón: un gran hotel de madera con torreones y techos muy inclinados
    const col = C(0xa8713f)
    const t = muros.madera
    const cuerpo = (x, z, w, d, y0, pisos) => {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y0 + pisos * PISO
      const n = Math.round(w / 2.7), m = Math.round(d / 2.7)
      t.malla.cara([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, n / 4, pisos / 4], col)
      t.malla.cara([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, n / 4, pisos / 4], col)
      t.malla.cara([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [0, 0, m / 4, pisos / 4], col)
      t.malla.cara([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [0, 0, m / 4, pisos / 4], col)
      return y1
    }
    liso.caja(HX, 0, HZ, 18.4, 1, 13, C(0x7b7a74))
    const y = cuerpo(HX, HZ, 17, 11, 1, 3)
    const h = 6.4
    const m = 6.4
    tejado.malla.cara([HX - 9.2, y - 0.9, HZ + m], [HX + 9.2, y - 0.9, HZ + m], [HX + 9.2, y + h, HZ], [HX - 9.2, y + h, HZ], [0, 0, 5.4, 2.8], blanco)
    tejado.malla.cara([HX + 9.2, y - 0.9, HZ - m], [HX - 9.2, y - 0.9, HZ - m], [HX - 9.2, y + h, HZ], [HX + 9.2, y + h, HZ], [0, 0, 5.4, 2.8], blanco)
    for (const s of [-1, 1]) {
      const q = [[HX + s * 8.5, y, HZ - 5.5], [HX + s * 8.5, y, HZ + 5.5], [HX + s * 8.5, y + h - 0.6, HZ]]
      liso.triangulo(q[0], q[1], q[2], col)
      liso.triangulo(q[1], q[0], q[2], col)
      const yt = cuerpo(HX + s * 6.2, HZ + 5.4, 4.6, 4.6, 1, 4)
      tejado.malla.geo(new THREE.ConeGeometry(4, 6, 4, 1).rotateY(Math.PI / 4).translate(HX + s * 6.2, yt + 3, HZ + 5.4), blanco)
      metal.geo(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6).translate(HX + s * 6.2, yt + 6.6, HZ + 5.4), C(0xd9b55a))
      caja(HX + s * 6.2, HZ + 5.4, 5, 5)
    }
    // corredor de entrada
    liso.caja(HX, 0.6, HZ + 7.2, 7.4, 0.4, 3.4, C(0x8a6239))
    for (let i = -2; i <= 2; i++) liso.caja(HX + i * 1.75, 1, HZ + 8.6, 0.22, 2.8, 0.22, C(0xe9dcc2))
    tejado.malla.cara([HX - 4, 3.7, HZ + 9.1], [HX + 4, 3.7, HZ + 9.1], [HX + 4, 4.9, HZ + 5.6], [HX - 4, 4.9, HZ + 5.6], [0, 0, 2.4, 1], blanco)
    arcoPuerta(HX, 1, HZ + 5.6, 1.8, 2.1, 0x3a2414)
    caja(HX, HZ, 18.4, 13)
    caja(HX, HZ + 7.2, 7.6, 3.4)
  }
  if (ciudad.portada) {
    // La Portada: el arco de roca en el mar
    const roca = new THREE.IcosahedronGeometry(1, 3)
    const q = roca.attributes.position
    for (let i = 0; i < q.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(q, i)
      v.multiplyScalar(1 + 0.1 * Math.sin(v.x * 9 + v.y * 5) + 0.08 * Math.cos(v.z * 11 - v.y * 7))
      q.setXYZ(i, v.x, v.y, v.z)
    }
    roca.computeVertexNormals()
    const col = C(0xc79a63)
    const pieza = (sx, sy, sz, x, y, z) => liso.geo(roca.clone().scale(sx, sy, sz).translate(x, y, z), col)
    pieza(7, 11, 9, -148, 4, -26)
    pieza(6, 11, 8, -148, 4, 2)
    pieza(7, 5.5, 20, -148, 16.5, -12)
    pieza(8, 4, 10, -152, 0, -40)
  }

  // ---------------------------------------------------------------- Suelo, calles y veredas
  const T = 380
  const geoT = new THREE.PlaneGeometry(T, T, 130, 130).rotateX(-Math.PI / 2)
  const pos = geoT.attributes.position
  const uvT = geoT.attributes.uv
  const colT = new Float32Array(pos.count * 3)
  const cPasto = C(ciudad.suelo.pasto)
  const cTierra = C(ciudad.suelo.tierra)
  const cTmp = new THREE.Color()
  const rio = ciudad.agua.tipo === 'rio'
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = altura(x, z)
    const hondo = x < MUNDO.mar - 1 && !(rio && x < -166)
    pos.setY(i, hondo ? -4 : rio && x <= -166 ? 0.6 + Math.sin(z * 0.05) * 1.2 : h)
    const n = 0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.13)
    cTmp.copy(cPasto).lerp(cTierra, Math.min(1, n * 0.45 + (h > 0.3 ? 0.18 : 0))).multiplyScalar(0.86 + r() * 0.2)
    colT.set([cTmp.r, cTmp.g, cTmp.b], i * 3)
    uvT.setXY(i, x / 5, z / 5)
  }
  geoT.setAttribute('color', new THREE.BufferAttribute(colT, 3))
  geoT.computeVertexNormals()
  G.pasto = Object.assign(pasto(ciudad.id === 'antofagasta'), vc)
  const terreno = new THREE.Mesh(geoT, G.pasto)
  terreno.receiveShadow = true
  poner(terreno)
  // más allá: tierra hasta el horizonte (se pierde en la bruma)
  const llano = new Malla()
  const cL = cPasto.clone().lerp(cTierra, 0.35)
  const E2 = 760
  llano.cara([MUNDO.mar, -0.12, E2], [E2, -0.12, E2], [E2, -0.12, -E2], [MUNDO.mar, -0.12, -E2], [0, 0, 170, 300], cL)
  if (rio) llano.cara([-E2, 0.3, E2], [-166, 0.3, E2], [-166, 0.3, -E2], [-E2, 0.3, -E2], [0, 0, 120, 300], cL)
  poner(llano.malla(G.pasto, { proyecta: false }))

  const calle = new Malla()
  const B = 106
  calle.cara([MUNDO.mar, 0.03, B], [B, 0.03, B], [B, 0.03, -B], [MUNDO.mar, 0.03, -B], [0, 0, (B - MUNDO.mar) / 8, (2 * B) / 8], blanco)
  G.calle = asfalto()
  G.calle.vertexColors = true
  poner(calle.malla(G.calle, { proyecta: false }))
  const acera = new Malla()
  const solera = C(0xd2cdc2)
  const W = 22.6
  for (const m of [...manzanas, { x: 0, z: 0 }]) {
    acera.cara([m.x - W / 2, ALTO_VEREDA, m.z + W / 2], [m.x + W / 2, ALTO_VEREDA, m.z + W / 2], [m.x + W / 2, ALTO_VEREDA, m.z - W / 2], [m.x - W / 2, ALTO_VEREDA, m.z - W / 2], [0, 0, W / 3.2, W / 3.2], blanco)
    for (const s of [-1, 1]) {
      liso.caja(m.x, 0, m.z + (s * W) / 2, W + 0.2, ALTO_VEREDA + 0.015, 0.2, solera)
      liso.caja(m.x + (s * W) / 2, 0, m.z, 0.2, ALTO_VEREDA + 0.015, W + 0.2, solera)
    }
  }
  G.vereda = Object.assign(vereda(false), vc)
  poner(acera.malla(G.vereda, { proyecta: false }))

  // líneas de la calle: eje segmentado, pasos de cebra y línea de detención
  const raya = new Malla()
  const cR = C(0xf1efe6)
  const plana = (x0, z0, x1, z1, col = cR) => {
    if (altura((x0 + x1) / 2, (z0 + z1) / 2) > 0.02 || x0 < MUNDO.mar) return
    raya.cara([x0, 0.045, z1], [x1, 0.045, z1], [x1, 0.045, z0], [x0, 0.045, z0], [0, 0, 1, 1], col)
  }
  const ejes = [-101.5, ...LINEAS, 101.5]
  for (const e of ejes)
    for (let d = -B; d < B; d += 5) {
      if (ejes.some((o) => Math.abs(d + 1.25 - o) < 8)) continue
      plana(e - 0.07, d, e + 0.07, d + 2.5)
      plana(d, e - 0.07, d + 2.5, e + 0.07)
    }
  for (const ex of ejes)
    for (const ez of ejes)
      for (const s of [-1, 1]) {
        for (let q = -2.75; q <= 2.8; q += 0.92) {
          plana(ex + q - 0.24, ez + s * 5.9 - 1.15, ex + q + 0.24, ez + s * 5.9 + 1.15)
          plana(ex + s * 5.9 - 1.15, ez + q - 0.24, ex + s * 5.9 + 1.15, ez + q + 0.24)
        }
        plana(Math.min(ex, ex - s * 3.1), ez + s * 7.6 - 0.16, Math.max(ex, ex - s * 3.1), ez + s * 7.6 + 0.16)
        plana(ex + s * 7.6 - 0.16, Math.min(ez, ez + s * 3.1), ex + s * 7.6 + 0.16, Math.max(ez, ez + s * 3.1))
      }
  G.raya = new THREE.MeshStandardMaterial({ ...vc, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  poner(raya.malla(G.raya, { proyecta: false }))

  // ---------------------------------------------------------------- La plaza
  const plaza = new Malla()
  const disco = new THREE.CircleGeometry(7.4, 48).rotateX(-Math.PI / 2)
  const du = disco.attributes.uv
  const dp = disco.attributes.position
  for (let i = 0; i < du.count; i++) du.setXY(i, dp.getX(i) / 3, dp.getZ(i) / 3)
  plaza.geo(disco.translate(0, 0.2, 0), blanco)
  for (const [w, d] of [[3, 22.4], [22.4, 3]]) plaza.cara([-w / 2, 0.19, d / 2], [w / 2, 0.19, d / 2], [w / 2, 0.19, -d / 2], [-w / 2, 0.19, -d / 2], [0, 0, w / 3, d / 3], blanco)
  G.plaza = Object.assign(vereda(true), vc)
  poner(plaza.malla(G.plaza, { proyecta: false }))
  const jardin = new Malla()
  const verde = C(ciudad.id === 'antofagasta' ? 0x8fa35a : ciudad.suelo.pasto).multiplyScalar(1.05)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x0, x1] = sx > 0 ? [1.6, 10] : [-10, -1.6]
    const [z0, z1] = sz > 0 ? [1.6, 10] : [-10, -1.6]
    jardin.cara([x0, 0.17, z1], [x1, 0.17, z1], [x1, 0.17, z0], [x0, 0.17, z0], [0, 0, 1.7, 1.7], verde)
  }
  const matJardin = ciudad.id === 'antofagasta' ? Object.assign(pasto(false), vc) : G.pasto
  poner(jardin.malla(matJardin, { proyecta: false }))
  // la pileta, al fondo de la plaza
  const FX = 0
  const FZ = -3.9
  const piedra = C(0xcfc6b4)
  liso.geo(new THREE.CylinderGeometry(1.75, 1.85, 0.55, 28, 1, true).translate(FX, 0.46, FZ), piedra)
  liso.geo(new THREE.TorusGeometry(1.72, 0.13, 8, 32).rotateX(Math.PI / 2).translate(FX, 0.74, FZ), piedra)
  liso.geo(new THREE.CylinderGeometry(0.2, 0.34, 1.5, 12).translate(FX, 0.95, FZ), piedra)
  liso.geo(new THREE.CylinderGeometry(0.85, 0.2, 0.3, 20).translate(FX, 1.72, FZ), piedra)
  liso.geo(new THREE.SphereGeometry(0.2, 12, 8).translate(FX, 2.02, FZ), piedra)
  caja(FX, FZ, 3, 3)
  // bancas y basureros
  for (const [x, z, a] of [[-4.6, 4.9, 0.75], [4.6, 5.3, -0.75], [-5.4, -4, 2.2], [5.4, -4, -2.2]]) {
    const w = C(0x8b5a33)
    for (let i = 0; i < 3; i++) liso.geo(new THREE.BoxGeometry(1.9, 0.06, 0.15).translate(0, 0.66, -0.18 + i * 0.18).rotateY(a).translate(x, 0, z), w)
    for (let i = 0; i < 2; i++) liso.geo(new THREE.BoxGeometry(1.9, 0.14, 0.05).translate(0, 0.88 + i * 0.2, -0.3).rotateY(a).translate(x, 0, z), w)
    for (const s of [-0.8, 0.8]) metal.geo(new THREE.BoxGeometry(0.07, 0.5, 0.5).translate(s, 0.42, 0).rotateY(a).translate(x, 0, z), C(0x2e3338))
  }

  // ---------------------------------------------------------------- Mobiliario de calle
  const farolPos = []
  const farol = (x, z, hacia) => {
    const y = altura(x, z)
    if (y > 0.05 || x < MUNDO.mar + 2) return
    metal.geo(new THREE.CylinderGeometry(0.06, 0.1, 5.4, 8).translate(x, 2.8, z), C(0x33393f))
    metal.geo(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8).translate(x, 0.35, z), C(0x33393f))
    metal.caja(x + hacia[0] * 0.7, 5.42, z + hacia[1] * 0.7, hacia[0] ? 1.5 : 0.08, 0.08, hacia[1] ? 1.5 : 0.08, C(0x33393f))
    metal.caja(x + hacia[0] * 1.4, 5.3, z + hacia[1] * 1.4, hacia[0] ? 0.62 : 0.26, 0.12, hacia[1] ? 0.62 : 0.26, C(0x50575e))
    farolPos.push([x + hacia[0] * 1.4, z + hacia[1] * 1.4])
    cajas.push({ x0: x - 0.12, x1: x + 0.12, z0: z - 0.12, z1: z + 0.12 })
  }
  for (const fx of LINEAS) for (const fz of LINEAS) farol(fx + 3.75, fz + 4.8, [-1, 0])
  const n = farolPos.length
  const ampolla = new THREE.InstancedMesh(new THREE.BoxGeometry(0.44, 0.05, 0.2), new THREE.MeshStandardMaterial({ color: 0xfff3d2, emissive: 0xffd28a, emissiveIntensity: noche ? 5 : 0 }), n)
  const charco = new THREE.InstancedMesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: halo(), color: 0xffb765, transparent: true, opacity: noche ? 0.5 : 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), n)
  const M = new THREE.Matrix4()
  farolPos.forEach(([x, z], i) => {
    ampolla.setMatrixAt(i, M.makeTranslation(x, 5.24, z))
    charco.setMatrixAt(i, M.makeTranslation(x, 0.17, z))
  })
  charco.visible = noche
  charco.renderOrder = 2
  poner(ampolla)
  poner(charco)

  if (ciudad.postes) {
    // postes de luz con sus cables, bien chilenos
    const linea = []
    const madera = C(0x6f5b46)
    for (const x of [LINEAS[0], LINEAS[1], LINEAS[4], LINEAS[5]]) {
      let antes = null
      for (let z = -98; z <= 98; z += 14.5) {
        const px = x - 4.35
        if (altura(px, z) > 0.05) {
          antes = null
          continue
        }
        liso.geo(new THREE.CylinderGeometry(0.11, 0.16, 8.4, 7).translate(px, 4.2, z), madera)
        liso.caja(px, 7.5, z, 1.7, 0.12, 0.14, madera)
        liso.caja(px, 6.7, z, 1.2, 0.1, 0.12, madera)
        if (r() > 0.72) metal.geo(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12).translate(px + 0.42, 6, z), C(0x8d9499))
        for (const s of [-0.7, 0, 0.7]) metal.geo(new THREE.CylinderGeometry(0.05, 0.06, 0.18, 6).translate(px + s, 7.7, z), C(0xe8e4da))
        cajas.push({ x0: px - 0.2, x1: px + 0.2, z0: z - 0.2, z1: z + 0.2 })
        if (antes != null)
          for (const [dx, y, comba] of [[-0.7, 7.78, 0.5], [0, 7.78, 0.55], [0.7, 7.78, 0.5], [0.4, 6.78, 0.8], [-0.4, 6.74, 0.9]])
            for (let k = 0; k < 8; k++) {
              const q = (t) => [px + dx, y - 4 * comba * t * (1 - t), antes + (z - antes) * t]
              linea.push(...q(k / 8), ...q((k + 1) / 8))
            }
        antes = z
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(linea, 3))
    poner(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x15171a })))
  }
  // semáforos, paraderos, grifos y señales
  for (const [x, z] of [[-14.5, -14.5], [14.5, 14.5], [-14.5, 14.5], [14.5, -14.5], [43.5, 14.5], [-43.5, -14.5]])
    for (const s of [-1, 1]) {
      const px = x + s * 3.85
      const pz = z + s * 5.2
      metal.geo(new THREE.CylinderGeometry(0.07, 0.09, 4.3, 8).translate(px, 2.2, pz), C(0x2b2f33))
      liso.caja(px, 3.4, pz, 0.38, 1.1, 0.34, C(0x17191b))
      for (const [y, col] of [[4.24, 0xd63a2f], [3.94, 0xe0a51f], [3.64, 0x2fbf62]]) for (const f of [-1, 1]) liso.geo(new THREE.CircleGeometry(0.11, 12).rotateY(f > 0 ? 0 : Math.PI).translate(px, y, pz + f * 0.18), C(col).multiplyScalar(y === 3.64 ? 1.5 : 0.7))
      cajas.push({ x0: px - 0.15, x1: px + 0.15, z0: pz - 0.15, z1: pz + 0.15 })
    }
  for (const [x, z] of [[-18.4, 2], [18.4, -3], [47.4, 26]]) {
    // paradero: techo, respaldo de vidrio y banca
    const s = Math.sign(x)
    liso.caja(x, 2.5, z, 1.5, 0.12, 4.2, C(0x23557a))
    for (const dz of [-1.9, 1.9]) metal.caja(x + s * 0.55, 0.14, z + dz, 0.09, 2.4, 0.09, C(0x8f989e))
    liso.caja(x + s * 0.3, 0.55, z, 0.42, 0.07, 3, C(0x8b5a33))
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 3.7), G.vidrio)
    v.position.set(x + s * 0.58, 1.4, z)
    poner(v)
    cajas.push({ x0: x + s * 0.55 - 0.2, x1: x + s * 0.55 + 0.2, z0: z - 2, z1: z + 2 })
  }
  for (let i = 0; i < 9; i++) {
    const x = LINEAS[(i * 2 + 1) % 6] + 3.7
    const z = LINEAS[(i * 5 + 2) % 6] - 8
    if (altura(x, z) > 0.05) continue
    metal.geo(new THREE.CylinderGeometry(0.14, 0.17, 0.62, 10).translate(x, 0.45, z), C(0xe0b21a))
    metal.geo(new THREE.SphereGeometry(0.15, 10, 6).translate(x, 0.78, z), C(0xe0b21a))
    metal.geo(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 8).rotateZ(Math.PI / 2).translate(x, 0.56, z), C(0xc99a12))
  }
  // baranda y muro de la costanera (o defensa del río)
  const muroC = C(ciudad.agua.orilla)
  liso.caja(MUNDO.mar - 0.3, -4, 0, 0.7, 4.75, 2 * B, muroC.clone().multiplyScalar(0.92))
  for (let z = -B; z < B; z += 3) metal.geo(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6).translate(MUNDO.mar - 0.3, 1.2, z), C(0xdfe4e6))
  metal.caja(MUNDO.mar - 0.3, 1.62, 0, 0.08, 0.08, 2 * B, C(0xdfe4e6))
  // roqueríos en la orilla
  for (let i = 0; i < 90; i++) {
    const s = 0.7 + r() * 1.7
    const g = new THREE.DodecahedronGeometry(s, 0).rotateX(r() * 6).rotateY(r() * 6).scale(1, 0.75, 1.1)
    liso.geo(g.translate(MUNDO.mar - 1.6 - r() * 4.5, -0.9 + r() * 0.6, -B + r() * 2 * B), tinte(rio ? 0x8d8778 : 0x6a625a, r, 0.2))
  }

  // ---------------------------------------------------------------- Árboles
  const viento = { value: 0 }
  function matHojas(tipo) {
    const m = new THREE.MeshStandardMaterial({ map: follaje(tipo, false), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.7 })
    m.onBeforeCompile = (s) => {
      s.uniforms.uViento = viento
      s.vertexShader = 'uniform float uViento;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float fv = instanceMatrix[3].x*.31 + instanceMatrix[3].z*.27;
        transformed.x += sin(uViento*1.3 + fv + position.y*.6)*.035*max(position.y-1.5, 0.);
        transformed.z += cos(uViento*1.1 + fv*1.3 + position.y*.5)*.026*max(position.y-1.5, 0.);
        #endif`)
      // la hoja recibe la luz igual por los dos lados
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
    }
    return m
  }
  /** Ramas (cuadros con hojas) puestas en un volumen; la normal mira hacia afuera para que se vea redondo. */
  function copa(ramas) {
    const m = new Malla()
    for (const { c, t, ax, ay, n: nn, tono } of ramas) {
      const e = new THREE.Euler(ax, ay, 0)
      const q = [[-t, -t], [t, -t], [t, t], [-t, t]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyEuler(e).add(c).toArray())
      const antes = m.n.length
      m.cara(q[0], q[1], q[2], q[3], [0, 0, 1, 1], C(0xffffff).multiplyScalar(tono))
      for (let i = antes; i < m.n.length; i += 3) (m.n[i] = nn.x), (m.n[i + 1] = nn.y), (m.n[i + 2] = nn.z)
    }
    return m
  }
  const ra = azar(808)
  const especies = {
    platano() {
      const ramas = []
      for (let i = 0; i < 19; i++) {
        const a = i * 2.4
        const y = 1 - (i / 18) * 1.75
        const q = Math.sqrt(Math.max(0, 1 - y * y))
        const nn = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q)
        ramas.push({ c: new THREE.Vector3(nn.x * 1.35, 5 + y * 1.25, nn.z * 1.35), t: 1.15, ax: (ra() - 0.5) * 1.3, ay: ra() * 6.28, n: nn.clone().add(new THREE.Vector3(0, 0.45, 0)).normalize(), tono: 0.78 + 0.3 * (y * 0.5 + 0.5) })
      }
      const tr = new Malla()
      tr.geo(new THREE.CylinderGeometry(0.13, 0.22, 4.2, 8).translate(0, 2.1, 0), C(0x8f7f68))
      for (let i = 0; i < 3; i++) tr.geo(new THREE.CylinderGeometry(0.05, 0.1, 1.9, 6).translate(0, 0.9, 0).rotateZ(0.6).rotateY(i * 2.1).translate(0, 3.6, 0), C(0x85745d))
      return { hoja: 'hoja', copa: copa(ramas), tronco: tr }
    },
    alamo() {
      const ramas = []
      for (let i = 0; i < 22; i++) {
        const y = i / 21
        const a = i * 2.4
        const q = Math.sin(y * 2.7 + 0.35) * 0.75
        const nn = new THREE.Vector3(Math.cos(a), 0.35 + y * 0.4, Math.sin(a)).normalize()
        ramas.push({ c: new THREE.Vector3(Math.cos(a) * q, 2 + y * 9.5, Math.sin(a) * q), t: 1.02, ax: (ra() - 0.5) * 0.7, ay: ra() * 6.28, n: nn, tono: 0.74 + y * 0.34 })
      }
      const tr = new Malla()
      tr.geo(new THREE.CylinderGeometry(0.1, 0.26, 7, 7).translate(0, 3.5, 0), C(0x9a907c))
      return { hoja: 'hoja', copa: copa(ramas), tronco: tr }
    },
    pino() {
      const ramas = []
      for (let p = 0; p < 7; p++)
        for (let i = 0; i < 4; i++) {
          const a = i * 1.571 + p * 0.7
          const y = 1.9 + p * 1.02
          const q = (7 - p) * 0.24
          const nn = new THREE.Vector3(Math.cos(a), 0.65, Math.sin(a)).normalize()
          ramas.push({ c: new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), t: 0.5 + (7 - p) * 0.135, ax: -0.95, ay: -a + Math.PI / 2, n: nn, tono: 0.74 + p * 0.06 })
        }
      for (let i = 0; i < 2; i++) ramas.push({ c: new THREE.Vector3(0, 8.6, 0), t: 0.75, ax: 0, ay: i * 1.57, n: new THREE.Vector3(0, 1, 0.2).normalize(), tono: 1.15 })
      const tr = new Malla()
      tr.geo(new THREE.CylinderGeometry(0.08, 0.24, 7.6, 7).translate(0, 3.8, 0), C(0x5f4631))
      return { hoja: 'aguja', copa: copa(ramas), tronco: tr }
    },
    araucaria() {
      const ramas = []
      for (let p = 0; p < 4; p++)
        for (let i = 0; i < 9; i++) {
          const a = i * 0.698 + p * 0.35
          const q = 2.5 - p * 0.62
          const nn = new THREE.Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize()
          ramas.push({ c: new THREE.Vector3(Math.cos(a) * q * 0.72, 9 + p * 0.66, Math.sin(a) * q * 0.72), t: 1.05 - p * 0.12, ax: -1.25, ay: -a + Math.PI / 2, n: nn, tono: 0.8 + p * 0.1 })
        }
      const tr = new Malla()
      tr.geo(new THREE.CylinderGeometry(0.17, 0.32, 10.6, 9).translate(0, 5.3, 0), C(0x6d6257))
      return { hoja: 'aguja', copa: copa(ramas), tronco: tr }
    },
    palmera() {
      const m = new Malla()
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4
        const cae = 0.15 + (i / 17) * 1.15
        const dir = [Math.cos(a), Math.sin(a)]
        const lat = [-dir[1], dir[0]]
        let y = 8
        let d = 0.1
        let ang = 0.85 - cae * 0.75
        const w = 0.62
        for (let k = 0; k < 4; k++) {
          const y2 = y + Math.sin(ang) * 0.86
          const d2 = d + Math.cos(ang) * 0.86
          const P = (dd, yy, s) => [dir[0] * dd + lat[0] * s * w, yy, dir[1] * dd + lat[1] * s * w]
          const antes = m.n.length
          m.cara(P(d, y, -1), P(d, y, 1), P(d2, y2, 1), P(d2, y2, -1), [0, k / 4, 1, (k + 1) / 4], C(0xffffff).multiplyScalar(0.85 + (1 - cae) * 0.35))
          for (let q = antes; q < m.n.length; q += 3) (m.n[q] = dir[0] * 0.4), (m.n[q + 1] = 0.9), (m.n[q + 2] = dir[1] * 0.4)
          y = y2
          d = d2
          ang -= 0.42 + cae * 0.12
        }
      }
      const tr = new Malla()
      for (let i = 0; i < 10; i++) tr.geo(new THREE.CylinderGeometry(0.17, 0.215, 0.82, 9).translate(0, 0.4 + i * 0.8, 0), C(i % 2 ? 0x94806a : 0x84715c))
      return { hoja: 'palma', copa: m, tronco: tr }
    },
  }
  const G2 = {}
  function plantar(especie, sitios) {
    if (!especie || !sitios.length) return
    const e = especies[especie]()
    G2[e.hoja] ??= matHojas(e.hoja)
    G2[e.hoja].vertexColors = true
    const hojas = e.copa.malla(G2[e.hoja])
    const tronco = e.tronco.malla(G.liso)
    const ih = new THREE.InstancedMesh(hojas.geometry, hojas.material, sitios.length)
    const it = new THREE.InstancedMesh(tronco.geometry, tronco.material, sitios.length)
    const q = new THREE.Quaternion()
    const Y = new THREE.Vector3(0, 1, 0)
    sitios.forEach(([x, z, s = 1, y], i) => {
      M.compose(new THREE.Vector3(x, y ?? altura(x, z), z), q.setFromAxisAngle(Y, ra() * 6.28), new THREE.Vector3(s, s * (0.9 + ra() * 0.2), s))
      ih.setMatrixAt(i, M)
      it.setMatrixAt(i, M)
      ih.setColorAt(i, cTmp.setHSL(0.2 + ra() * 0.07, 0.12, 0.84 + ra() * 0.12))
    })
    ih.castShadow = it.castShadow = true
    ih.receiveShadow = true
    poner(ih)
    poner(it)
  }
  const enCalle = []
  for (const m of manzanas) {
    if (m.x === 0 && m.z === -29) continue
    for (const [dx, dz] of [[0, 10.55], [0, -10.55], [10.55, 0], [-10.55, 0]]) {
      if (ra() < (ciudad.id === 'antofagasta' ? 0.62 : 0.22)) continue
      const x = m.x + dx
      const z = m.z + dz
      if (x < MUNDO.mar + 4) continue
      enCalle.push([x, z, 0.78 + ra() * 0.2, 0.1])
      cajas.push({ x0: x - 0.22, x1: x + 0.22, z0: z - 0.22, z1: z + 0.22 })
    }
  }
  plantar(ciudad.arbol, enCalle)
  const enPlaza = [0, 1, 2, 3].map((i) => {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const x = Math.cos(a) * 9.4
    const z = Math.sin(a) * 9.4
    cajas.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 })
    return [x, z, 1.05, 0.15]
  })
  if (ciudad.arbolBorde || ciudad.arbol) plantar(ciudad.arbolBorde === 'araucaria' ? 'araucaria' : ciudad.arbol === 'pino' ? 'pino' : ciudad.arbol === 'palmera' ? 'palmera' : 'platano', enPlaza.map((q) => [...q]))
  const afuera = []
  for (let i = 0; i < 230 && ciudad.arbolBorde; i++) {
    const a = ra() * 6.283
    const d = 112 + ra() * 66
    const x = Math.cos(a) * d * 1.02
    const z = Math.sin(a) * d * 1.05
    if (x < -84 || (Math.abs(x) < 111 && Math.abs(z) < 111) || lejos.some((l) => Math.abs(l.x - x) < l.a / 2 + 1.6 && Math.abs(l.z - z) < l.a / 2 + 1.6)) continue
    afuera.push([x, z, 0.85 + ra() * 0.6])
  }
  for (let i = 0; i < 46 && ciudad.arbolBorde; i++) {
    // el cerro: árboles por los lados, con la subida despejada
    const a = ra() * 6.283
    const d = 19 + ra() * 26
    const x = MUNDO.cerro.x + Math.cos(a) * d
    const z = MUNDO.cerro.z + Math.sin(a) * d
    if ((x < 104 && z > -100) || altura(x, z) < 0.3) continue
    afuera.push([x, z, 0.7 + ra() * 0.5])
  }
  if (rio) for (let i = 0; i < 60; i++) afuera.push([-168 - ra() * 16, -150 + ra() * 300, 0.9 + ra() * 0.6, 0.4])
  plantar(ciudad.arbolBorde, afuera)
  // arbustos con flores en los jardines de la plaza
  const mata = new Malla()
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    const antes = mata.n.length
    const e = new THREE.Euler(-0.4 + (i % 3) * 0.3, a, 0)
    const q = [[-0.5, -0.42], [0.5, -0.42], [0.5, 0.42], [-0.5, 0.42]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyEuler(e).add(new THREE.Vector3(Math.cos(a) * 0.12, 0.36, Math.sin(a) * 0.12)).toArray())
    mata.cara(q[0], q[1], q[2], q[3], [0, 0, 1, 1], blanco)
    for (let k = antes; k < mata.n.length; k += 3) (mata.n[k] = Math.cos(a) * 0.4), (mata.n[k + 1] = 0.9), (mata.n[k + 2] = Math.sin(a) * 0.4)
  }
  G2.hoja ??= matHojas('hoja')
  G2.hoja.vertexColors = true
  const sitiosMata = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 9; i++) sitiosMata.push(i < 5 ? [sx * (2.3 + i * 1.7), sz * 9.7] : [sx * 9.7, sz * (2.3 + (i - 5) * 1.9)])
  const im = new THREE.InstancedMesh(mata.malla(G2.hoja).geometry, G2.hoja, sitiosMata.length)
  sitiosMata.forEach(([x, z], i) => {
    im.setMatrixAt(i, M.makeRotationY(ra() * 6).scale(new THREE.Vector3(1.1, 0.9 + ra() * 0.4, 1.1)).setPosition(x, 0.1, z))
    im.setColorAt(i, blanco)
  })
  im.castShadow = true
  poner(im)
  const flores = new Malla()
  for (const [x, z] of sitiosMata) for (let i = 0; i < 4; i++) flores.geo(new THREE.OctahedronGeometry(0.06).translate(x + (ra() - 0.5) * 0.8, 0.55 + ra() * 0.3, z + (ra() - 0.5) * 0.8), C([0xe8476a, 0xffd23f, 0xffffff, 0xb14fd1][Math.floor(ra() * 4)]))
  poner(flores.malla(G.liso, { proyecta: false }))

  // ---------------------------------------------------------------- Mallas unidas
  for (const t of Object.values(muros)) if (!t.malla.vacia) poner(t.malla.malla(t.mat))
  poner(local.malla.malla(local.mat))
  if (!tejado.malla.vacia) poner(tejado.malla.malla(tejado.mat))
  poner(losa.malla.malla(losa.mat))
  G.liso.side = THREE.DoubleSide
  poner(liso.malla(G.liso))
  poner(metal.malla(G.metal))

  // ---------------------------------------------------------------- Agua
  const nAgua = normalAgua()
  nAgua.repeat.set(rio ? 9 : 60, rio ? 60 : 60)
  const matAgua = new THREE.MeshStandardMaterial({ color: ciudad.agua.color, roughness: rio ? 0.22 : 0.11, metalness: 0.05, normalMap: nAgua, normalScale: new THREE.Vector2(0.62, 0.62), envMapIntensity: 1.15 })
  const agua = new THREE.Mesh(new THREE.PlaneGeometry(rio ? 72 : 640, 1300).rotateX(-Math.PI / 2), matAgua)
  agua.position.set(rio ? MUNDO.mar - 35 : MUNDO.mar - 320, -0.75, 0)
  poner(agua)
  const nPila = nAgua.clone()
  nPila.repeat.set(1, 1)
  const pila = new THREE.Mesh(new THREE.CircleGeometry(1.68, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3d8fa8, roughness: 0.08, normalMap: nPila }))
  pila.position.set(FX, 0.66, FZ)
  poner(pila)
  // chorros de la pileta
  const NC = 90
  const cPos = new Float32Array(NC * 3)
  const cFase = Array.from({ length: NC }, () => [ra(), ra() * 6.283, 0.7 + ra() * 0.4])
  const geoC = new THREE.BufferGeometry()
  geoC.setAttribute('position', new THREE.BufferAttribute(cPos, 3))
  const chorro = new THREE.Points(geoC, new THREE.PointsMaterial({ map: bocanada('humo'), color: 0xe9f6ff, size: 0.34, transparent: true, opacity: 0.6, depthWrite: false }))
  chorro.frustumCulled = false
  poner(chorro)

  // Valparaíso: el ascensor, con sus dos carros que suben y bajan
  let carros = null
  if (ciudad.ascensor) {
    const a = new THREE.Vector3(57, 0.4, -92)
    const b = new THREE.Vector3(78, MUNDO.cerro.alto + 0.6, -94)
    const via = new Malla()
    const L = a.distanceTo(b)
    const ang = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
    const giro = Math.atan2(-(b.z - a.z), b.x - a.x)
    const pon = (g) => g.rotateZ(ang).rotateY(giro).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    for (const z of [-1.9, -0.7, 0.7, 1.9]) via.geo(pon(new THREE.BoxGeometry(L, 0.12, 0.1).translate(0, 0, z)), C(0x6d7378))
    for (let i = 0; i < 24; i++) via.geo(pon(new THREE.BoxGeometry(0.18, 0.1, 4.6).translate(-L / 2 + (i / 23) * L, -0.12, 0)), C(0x5f4a35))
    poner(via.malla(G.metal))
    carros = [-1.3, 1.3].map((lz, i) => {
      const m = new Malla()
      const col = C(i ? 0xe4572e : 0xf2b632)
      m.caja(0, 0, 0, 2.6, 0.9, 1.9, col)
      m.caja(0, 0.9, 0, 2.5, 1, 1.8, C(0x33424f))
      for (const x of [-1.2, -0.4, 0.4, 1.2]) for (const z of [-0.9, 0.9]) m.caja(x, 0.9, z, 0.12, 1, 0.1, col)
      m.caja(0, 1.9, 0, 2.9, 0.16, 2.2, C(0xf4ede0))
      const c = m.malla(G.metal)
      c.matrixAutoUpdate = true
      c.rotation.y = giro
      poner(c)
      return { c, lz }
    })
    carros.a = a
    carros.b = b
    carros.giro = giro
  }

  // ---------------------------------------------------------------- Luz
  const sol = new THREE.DirectionalLight(0xffffff, 3)
  sol.castShadow = true
  sol.shadow.mapSize.setScalar(fina ? 2048 : 1024)
  Object.assign(sol.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 260 })
  sol.shadow.bias = -0.0004
  sol.shadow.normalBias = 0.07
  escena.add(sol, sol.target)
  const relleno = new THREE.HemisphereLight(0xffffff, 0x777766, 0.35)
  escena.add(relleno)
  escena.fog = new THREE.Fog(0xffffff, 80, 300)
  const cielos = {}
  let actual = null
  const dirSol = new THREE.Vector3()
  /** Cambia la luz de toda la ciudad. `apagon`: sin ventanas ni faroles encendidos. `sombrio`: temporal o humo de noche. */
  function hora(cual, { apagon = false } = {}) {
    const c = (cielos[cual] ??= dibujarCielo(renderer, ciudad, cual, fina ? 2048 : 1024))
    actual = c
    const oscuro = noche && (cual === 'temporal' || cual === 'humo') ? 0.3 : 1
    escena.background = c.fondo
    escena.environment = c.entorno
    escena.backgroundIntensity = oscuro
    escena.environmentIntensity = c.ambiente * (oscuro < 1 ? 0.6 : 1) * (apagon ? 0.6 : 1)
    escena.fog.color.setRGB(...c.niebla.map((v) => v * oscuro))
    escena.fog.near = c.cerca
    escena.fog.far = c.lejos
    renderer.toneMappingExposure = c.exposicion
    sol.color.set(c.luzSol)
    sol.intensity = c.fuerzaSol * (oscuro < 1 ? 0.45 : 1) * (apagon ? 0.7 : 1)
    relleno.intensity = cual === 'noche' ? 0.28 : 0.3 * oscuro
    relleno.color.setRGB(...c.niebla)
    dirSol.set(...c.sol).normalize()
    const prendido = (noche || cual === 'temporal') && !apagon
    ampolla.material.emissiveIntensity = prendido ? 5 : 0
    charco.visible = prendido
    charco.material.opacity = noche ? 0.5 : 0.2
    for (const t of [...Object.values(muros), local]) t.mat.emissiveIntensity = t.mat.emissiveMap && noche && !apagon ? 1.15 : 0
    if (alHito.baliza) alHito.baliza.visible = !apagon
  }
  hora(momento)

  return {
    grupo, sol, hora,
    /** Dónde hay árboles (dan sombra en la ola de calor). */
    arboles: [...enCalle, ...enPlaza].map(([x, z]) => ({ x, z })),
    normalAgua: nAgua,
    get cielo() {
      return actual
    },
    /** La luz sigue a ZUMI (sombras nítidas cerca) y se mueven el agua, las hojas y los carros. */
    cuadro(dt, t, x, z) {
      viento.value = t
      nAgua.offset.set(t * 0.012, t * (rio ? 0.05 : 0.018))
      nPila.offset.set(t * 0.05, t * 0.03)
      // de a saltos de un pixel de sombra: así los bordes no tiritan al caminar
      const paso = 84 / sol.shadow.mapSize.x
      const sx = Math.round(x / paso) * paso
      const sz = Math.round(z / paso) * paso
      sol.position.set(sx + dirSol.x * 120, Math.max(24, dirSol.y * 120), sz + dirSol.z * 120)
      sol.target.position.set(sx, 0, sz)
      if (Math.abs(x) < 45 && Math.abs(z) < 45) {
        for (let i = 0; i < NC; i++) {
          const [f, a, v] = cFase[i]
          const q = (f + t * 0.75) % 1
          cPos[i * 3] = FX + Math.cos(a) * q * 1.25 * v
          cPos[i * 3 + 1] = 2.1 + q * 2.2 * v - q * q * 3.9
          cPos[i * 3 + 2] = FZ + Math.sin(a) * q * 1.25 * v
        }
        geoC.attributes.position.needsUpdate = true
      }
      if (carros) {
        const f = 0.5 - 0.5 * Math.cos(t * 0.22)
        carros.forEach(({ c, lz }, i) => {
          c.position.lerpVectors(carros.a, carros.b, i ? 1 - f : f)
          c.position.x += Math.sin(carros.giro) * lz
          c.position.z += Math.cos(carros.giro) * lz
          c.position.y += 0.15
        })
      }
      if (alHito.baliza?.visible) alHito.baliza.scale.setScalar(0.4 + Math.max(0, Math.sin(t * 2.4)) * 1.1)
    },
    /** Si el teléfono no da, se sueltan las sombras. */
    aliviar(nivel) {
      if (nivel >= 2 && sol.shadow.mapSize.x > 1024) {
        sol.shadow.mapSize.setScalar(1024)
        sol.shadow.map?.dispose()
        sol.shadow.map = null
      }
      if (nivel >= 4) sol.castShadow = false
      // teléfono modesto: sin relieve fino en muros y suelos (es lo más caro por pixel y a esa nitidez casi no se nota)
      if (nivel >= 3)
        for (const m of new Set([...Object.values(G), ...Object.values(G2)].flat())) {
          if (!m?.isMaterial || !(m.normalMap || m.roughnessMap)) continue
          m.normalMap = m.roughnessMap = null
          m.needsUpdate = true
        }
    },
    soltar: () => Object.values(cielos).forEach((c) => c.soltar()),
  }
}

export function halo() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const q = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  q.addColorStop(0, 'rgb(255 255 255 / 1)')
  q.addColorStop(0.3, 'rgb(255 255 255 / 0.42)')
  q.addColorStop(1, 'rgb(255 255 255 / 0)')
  g.fillStyle = q
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/**
 * Humo, fuego, espuma o ceniza: muchos cuadros suaves que siempre miran a la cámara, en una sola malla.
 * `mover(i, t, o)` pone en `o` la posición, tamaño, opacidad y giro de cada uno.
 */
export function crearNube(n, { tipo = 'humo', color = 0x666666, suma = false } = {}) {
  const g = new THREE.InstancedBufferGeometry()
  const base = new THREE.PlaneGeometry(1, 1)
  g.index = base.index
  g.attributes.position = base.attributes.position
  g.attributes.uv = base.attributes.uv
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
  const dat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4) // tamaño, opacidad, giro, tono
  g.setAttribute('aPos', pos)
  g.setAttribute('aDat', dat)
  g.instanceCount = n
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: { uMapa: { value: bocanada(tipo) }, uColor: { value: new THREE.Color(color) }, uNiebla: { value: new THREE.Color(1, 1, 1) }, uLejos: { value: new THREE.Vector2(60, 300) } },
    vertexShader: `attribute vec3 aPos; attribute vec4 aDat; varying vec2 vUv; varying vec4 vDat; varying float vZ;
      void main(){ vUv = uv; vDat = aDat; float s = sin(aDat.z), c = cos(aDat.z);
        vec4 mv = modelViewMatrix * vec4(aPos, 1.); mv.xy += mat2(c,s,-s,c) * position.xy * aDat.x; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMapa; uniform vec3 uColor, uNiebla; uniform vec2 uLejos; varying vec2 vUv; varying vec4 vDat; varying float vZ;
      void main(){ vec4 t = texture2D(uMapa, vUv); float f = smoothstep(uLejos.x, uLejos.y, vZ);
        float a = ${suma ? 'min(1., t.a * 1.7)' : 't.a'} * vDat.y * smoothstep(.6, 3.5, vZ); if (a < .004) discard;
        vec3 c = ${suma ? 'mix(uColor, vec3(1.,.8,.26), smoothstep(.12, .7, t.a) * (.4 + .6*vDat.w))' : 'mix(uColor * (.72 + .5*t.r) * (.75+.5*vDat.w), uNiebla, f)'};
        gl_FragColor = vec4(c, a);
        ${suma ? '' : '#include <tonemapping_fragment>'}
        #include <colorspace_fragment>
      }`,
  })
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false
  m.renderOrder = suma ? 4 : 3
  const o = { x: 0, y: 0, z: 0, t: 1, a: 1, g: 0, c: 0.5 }
  return {
    m, mat,
    cuadro(mover, t) {
      for (let i = 0; i < n; i++) {
        mover(i, t, o)
        pos.setXYZ(i, o.x, o.y, o.z)
        dat.setXYZW(i, o.t, o.a, o.g, o.c)
      }
      pos.needsUpdate = dat.needsUpdate = true
    },
    niebla(f) {
      mat.uniforms.uNiebla.value.copy(f.color)
      mat.uniforms.uLejos.value.set(f.near, f.far)
    },
  }
}
