// Las cosas que se mueven en el juego: autos, micro, bici y la mochila. Cada una es una sola malla con sus
// colores por vértice (se dibuja de una vez) y refleja el cielo de la ciudad.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const matFigura = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, ...o })

/** Una pieza pintada de un color, girada y puesta en su lugar. */
export function pintada(geo, color, x = 0, y = 0, z = 0, rx = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.rotateX(rx)
  g.rotateZ(rz)
  g.translate(x, y, z)
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}
export const figura = (partes, mat) => new THREE.Mesh(mergeGeometries(partes), mat)

/** Un perfil visto de lado (z, y) llevado a volumen, con los cantos redondeados. */
function perfil(puntos, ancho, canto = 0.07) {
  const s = new THREE.Shape()
  puntos.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)))
  s.closePath()
  const d = ancho - 2 * canto
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: canto, bevelSize: canto, bevelSegments: 2, steps: 1 })
  g.translate(0, 0, -d / 2)
  g.rotateY(-Math.PI / 2)
  return g
}

const MODELOS = {
  auto: {
    cuerpo: [[-2.05, 0.42], [-2.1, 0.8], [-1.95, 0.96], [-1.25, 0.99], [0.95, 0.95], [1.9, 0.82], [2.06, 0.62], [2.02, 0.42]],
    cabina: [[-1.6, 0.96], [-1.0, 1.42], [0.18, 1.44], [1.02, 0.95]], techo: [[-1.02, 1.42], [-0.96, 1.47], [0.14, 1.49], [0.2, 1.44]], ancho: 1.78, eje: 1.3, r: 0.34, frente: 2.1, faro: 0.74,
  },
  suv: {
    cuerpo: [[-2.1, 0.5], [-2.14, 1.02], [-2.0, 1.12], [1.0, 1.1], [1.95, 1.0], [2.1, 0.78], [2.06, 0.5]],
    cabina: [[-2.02, 1.1], [-1.72, 1.66], [0.3, 1.7], [1.0, 1.1]], techo: [[-1.76, 1.66], [-1.7, 1.73], [0.28, 1.76], [0.34, 1.7]], ancho: 1.88, eje: 1.35, r: 0.4, frente: 2.14, faro: 0.9,
  },
  camioneta: {
    cuerpo: [[-2.35, 0.52], [-2.38, 1.08], [-0.5, 1.08], [1.1, 1.06], [2.05, 0.98], [2.2, 0.76], [2.16, 0.52]],
    cabina: [[-0.55, 1.06], [-0.4, 1.66], [0.55, 1.68], [1.15, 1.06]], techo: [[-0.45, 1.66], [-0.4, 1.73], [0.52, 1.75], [0.6, 1.68]], ancho: 1.86, eje: 1.45, r: 0.41, frente: 2.24, faro: 0.88, pick: true,
  },
}
const VIDRIO = 0x16202a

/** Un vehículo. `tipo`: auto, suv, camioneta, colectivo o micro. Mira hacia +z. */
export function crearVehiculo(tipo, color, noche) {
  const g = new THREE.Group()
  const partes = []
  const luces = []
  const rueda = (x, z, r) => {
    partes.push(pintada(new THREE.CylinderGeometry(r, r, 0.24, 18), 0x121315, x, r, z, 0, Math.PI / 2))
    partes.push(pintada(new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.255, 10), 0xb9bec4, x, r, z, 0, Math.PI / 2))
    partes.push(pintada(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.27, 8), 0x3a3e43, x, r, z, 0, Math.PI / 2))
  }
  if (tipo === 'micro') {
    const L = 8.4
    partes.push(pintada(perfil([[-L / 2, 0.45], [-L / 2, 2.85], [-L / 2 + 0.2, 3.02], [L / 2 - 0.35, 3.02], [L / 2 - 0.06, 2.8], [L / 2, 1.2], [L / 2, 0.45]], 2.3, 0.1), color))
    partes.push(pintada(new THREE.BoxGeometry(2.34, 0.95, L - 1), VIDRIO, 0, 2.05, -0.15))
    partes.push(pintada(new THREE.BoxGeometry(2.0, 1.25, 0.12), VIDRIO, 0, 1.95, L / 2 + 0.05))
    partes.push(pintada(new THREE.BoxGeometry(1.9, 0.7, 0.1), VIDRIO, 0, 2.2, -L / 2 - 0.08))
    for (let i = 0; i < 6; i++) partes.push(pintada(new THREE.BoxGeometry(2.36, 0.98, 0.09), color, 0, 2.05, -3.1 + i * 1.25))
    partes.push(pintada(new THREE.BoxGeometry(2.36, 0.16, L - 0.2), 0xf4f1e8, 0, 1.32, 0))
    luces.push(pintada(new THREE.BoxGeometry(1.5, 0.3, 0.06), 0xffb52e, 0, 2.78, L / 2 + 0.05))
    for (const s of [-1, 1]) {
      luces.push(pintada(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), 0xfff4d8, s * 0.82, 0.82, L / 2 + 0.1, Math.PI / 2))
      partes.push(pintada(new THREE.BoxGeometry(0.3, 0.2, 0.06), 0xd8261c, s * 0.85, 0.85, -L / 2 - 0.1))
      partes.push(pintada(new THREE.BoxGeometry(0.1, 0.34, 0.16), 0x1a1c1f, s * 1.32, 2.2, L / 2 - 0.05))
      for (const z of [-2.5, 2.7]) rueda(s * 1.08, z, 0.48)
    }
  } else {
    const m = MODELOS[tipo === 'colectivo' ? 'auto' : tipo]
    const w = m.ancho
    partes.push(pintada(perfil(m.cuerpo, w, 0.09), color))
    partes.push(pintada(perfil(m.cabina, w - 0.24, 0.07), VIDRIO))
    partes.push(pintada(perfil(m.techo, w - 0.3, 0.05), color))
    // pilares, espejos, parachoques, patente y manillas
    const zc = (m.cabina[1][0] + m.cabina[2][0]) / 2
    for (const s of [-1, 1]) {
      partes.push(pintada(new THREE.BoxGeometry(0.04, m.cabina[1][1] - m.cabina[0][1] + 0.04, 0.1), color, s * (w / 2 - 0.1), (m.cabina[1][1] + m.cabina[0][1]) / 2, zc))
      partes.push(pintada(new THREE.BoxGeometry(0.2, 0.13, 0.12), color, s * (w / 2 + 0.08), m.cabina[3][1] + 0.1, m.cabina[3][0] - 0.22))
      partes.push(pintada(new THREE.BoxGeometry(0.03, 0.04, 0.2), 0x222427, s * (w / 2 + 0.005), m.cabina[0][1] - 0.13, zc - 0.25))
      partes.push(pintada(new THREE.BoxGeometry(0.03, 0.5, 0.015), 0x1c1e21, s * (w / 2 + 0.002), 0.72, zc))
      partes.push(pintada(new THREE.BoxGeometry(0.36, 0.13, 0.08), 0xc4211a, s * (w / 2 - 0.26), m.faro + 0.05, m.cuerpo[1][0] - 0.05))
      luces.push(pintada(new THREE.BoxGeometry(0.38, 0.14, 0.1), 0xfffaf0, s * (w / 2 - 0.27), m.faro, m.frente - 0.05))
      for (const z of [-m.eje, m.eje]) rueda(s * (w / 2 - 0.09), z, m.r)
    }
    partes.push(pintada(new THREE.BoxGeometry(w - 0.1, 0.2, 0.16), 0x24272b, 0, 0.48, m.frente))
    partes.push(pintada(new THREE.BoxGeometry(w - 0.1, 0.2, 0.16), 0x24272b, 0, 0.5, m.cuerpo[1][0]))
    partes.push(pintada(new THREE.BoxGeometry(0.7, 0.13, 0.05), 0x17191c, 0, m.faro, m.frente + 0.01))
    for (const z of [m.frente + 0.09, m.cuerpo[1][0] - 0.09]) partes.push(pintada(new THREE.BoxGeometry(0.4, 0.13, 0.03), 0xf4f4f0, 0, 0.5, z))
    if (m.pick) partes.push(pintada(new THREE.BoxGeometry(w - 0.28, 0.05, 1.6), 0x1f2225, 0, 1.13, -1.45))
    if (tipo === 'colectivo') {
      // el letrero del colectivo sobre el techo
      partes.push(pintada(new THREE.BoxGeometry(0.95, 0.26, 0.24), 0xf3c21a, 0, 1.68, -0.4))
      partes.push(pintada(new THREE.BoxGeometry(0.8, 0.08, 0.25), 0x1a1a1a, 0, 1.68, -0.4))
    }
  }
  const cuerpo = figura(partes, matFigura({ roughness: 0.26, metalness: 0.25, envMapIntensity: 1.25 }))
  cuerpo.castShadow = cuerpo.receiveShadow = true
  const faros = figura(luces, matFigura({ emissive: 0xffe6b0, emissiveIntensity: noche ? 4 : 0.35, roughness: 0.2 }))
  g.add(cuerpo, faros)
  return g
}

/** La bici: cuadro de tubos, ruedas con rayos, canasto y luces. */
export function crearBici() {
  const g = new THREE.Group()
  const pintura = new THREE.MeshStandardMaterial({ color: 0x00b8a9, roughness: 0.25, metalness: 0.35 })
  const negro = matFigura({ roughness: 0.6, metalness: 0.2 })
  const tubo = (a, b, r = 0.035) => {
    const A = new THREE.Vector3(...a)
    const B = new THREE.Vector3(...b)
    const geo = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8)
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()))
    const m = A.add(B).multiplyScalar(0.5)
    return geo.translate(m.x, m.y, m.z)
  }
  const cuadro = [tubo([0, 0.42, -0.62], [0, 0.5, -0.02]), tubo([0, 0.42, -0.62], [0, 0.94, -0.3]), tubo([0, 0.5, -0.02], [0, 0.98, -0.32], 0.045), tubo([0, 0.5, -0.02], [0, 0.96, 0.44], 0.05), tubo([0, 0.94, -0.3], [0, 1.0, 0.42], 0.045), tubo([0, 1.12, 0.38], [0, 0.42, 0.66], 0.045)]
  g.add(new THREE.Mesh(mergeGeometries(cuadro), pintura))
  const partes = []
  for (const z of [-0.62, 0.66]) {
    partes.push(pintada(new THREE.TorusGeometry(0.4, 0.042, 8, 26).rotateY(Math.PI / 2), 0x17181a, 0, 0.42, z))
    partes.push(pintada(new THREE.TorusGeometry(0.355, 0.014, 6, 26).rotateY(Math.PI / 2), 0xc9ced3, 0, 0.42, z))
    for (let i = 0; i < 7; i++) partes.push(pintada(new THREE.CylinderGeometry(0.006, 0.006, 0.71, 4).rotateX((i * Math.PI) / 7), 0xc9ced3, 0, 0.42, z))
  }
  partes.push(pintada(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), 0x2a2d31, 0, 1.17, 0.36, 0, Math.PI / 2))
  for (const s of [-1, 1]) partes.push(pintada(new THREE.CylinderGeometry(0.034, 0.034, 0.15, 8), 0x111214, s * 0.31, 1.17, 0.36, 0, Math.PI / 2))
  partes.push(pintada(new THREE.CapsuleGeometry(0.09, 0.2, 4, 10).rotateX(Math.PI / 2).scale(1, 0.55, 1), 0x3a2418, 0, 1.03, -0.36))
  partes.push(pintada(new THREE.TorusGeometry(0.1, 0.016, 6, 16).rotateY(Math.PI / 2), 0x8d949a, 0.05, 0.5, -0.02))
  // canasto de mimbre
  for (let i = 0; i < 4; i++) partes.push(pintada(new THREE.BoxGeometry(0.4, 0.03, 0.3), 0xb8925c, 0, 0.98 + i * 0.075, 0.72))
  partes.push(pintada(new THREE.BoxGeometry(0.36, 0.2, 0.26), 0x9a7644, 0, 1.07, 0.72))
  partes.push(pintada(new THREE.SphereGeometry(0.05, 10, 8), 0xfff2c4, 0, 1.03, 0.9), pintada(new THREE.SphereGeometry(0.04, 10, 8), 0xe0241b, 0, 0.8, -0.72))
  g.add(figura(partes, negro))
  g.userData.pintura = pintura
  return g
}

/** La mochila de emergencia: roja, con bolsillo, tirantes y su cruz. */
export function crearMochila() {
  const p = [
    pintada(new THREE.CapsuleGeometry(0.25, 0.24, 6, 14).scale(1, 1, 0.66), 0xd63a26, 0, 0, 0),
    pintada(new THREE.CapsuleGeometry(0.16, 0.1, 5, 12).rotateZ(Math.PI / 2).scale(1, 0.9, 0.5), 0xb52a1a, 0, -0.14, -0.15),
    pintada(new THREE.TorusGeometry(0.07, 0.018, 6, 14), 0x2a2d31, 0, 0.36, 0),
    pintada(new THREE.BoxGeometry(0.15, 0.045, 0.02), 0xffffff, 0, 0.12, -0.172),
    pintada(new THREE.BoxGeometry(0.045, 0.15, 0.02), 0xffffff, 0, 0.12, -0.172),
  ]
  for (const s of [-1, 1]) p.push(pintada(new THREE.TorusGeometry(0.2, 0.03, 6, 14, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2 * -1), 0x2a2d31, s * 0.15, 0, 0.1))
  return figura(p, matFigura({ roughness: 0.7 }))
}
