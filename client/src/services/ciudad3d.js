// «ZUMI: Ciudad Segura» — el juego. Un mundo abierto pequeño en 3D (three.js): ZUMI recorre su ciudad a pie
// o en bicicleta y cumple misiones de emergencia de verdad: armar la mochila, protegerse en un sismo, reunir
// a los vecinos en el punto de encuentro y evacuar a zona alta ante un tsunami. Al terminar, queda la ciudad
// libre para recorrer y juntar estrellas.
// Este archivo es el motor (sin React): crea la escena, mueve a ZUMI, lleva las misiones y avisa a la
// pantalla por `onEvento`. La pantalla (CiudadZumi.jsx) pone el HUD, el joystick y la voz.
import * as THREE from 'three'

// ---- El mapa (metros). X: este (+) / mar al oeste (−). Z: sur (+).
const LADO = 20 // lado de una manzana
const CALLE = 9 // ancho de calle
const PASO = LADO + CALLE
const N = 3 // manzanas a cada lado de la plaza (la plaza es la manzana central)
export const MUNDO = { min: -118, max: 118, mar: -98, plaza: { x: 0, z: 0, r: 11 }, cerro: { x: 92, z: -86, r: 16, alto: 9 } }
const ITEMS = [
  { id: 'agua', nombre: 'Agua', color: 0x4fc3f7, x: -58, z: -43 },
  { id: 'linterna', nombre: 'Linterna', color: 0xffd54f, x: 43, z: 58 },
  { id: 'botiquin', nombre: 'Botiquín', color: 0xef5350, x: 72, z: -14 },
  { id: 'radio', nombre: 'Radio a pilas', color: 0xb388ff, x: -14, z: 72 },
  { id: 'comida', nombre: 'Comida', color: 0x81c784, x: -72, z: 43 },
]
const VECINOS = [
  { nombre: 'la señora Rosa', color: 0xe91e63, x: -43, z: 14 },
  { nombre: 'don Luis', color: 0x1e88e5, x: 58, z: -43 },
  { nombre: 'la Antonia', color: 0xffb300, x: 14, z: -72 },
]

/** Altura del suelo: plano, con el cerro (zona de evacuación) al noreste. */
export function altura(x, z) {
  const c = MUNDO.cerro
  const d = Math.hypot(x - c.x, z - c.z)
  if (d <= c.r) return c.alto
  if (d >= c.r + 34) return 0
  const t = 1 - (d - c.r) / 34
  return c.alto * t * t * (3 - 2 * t)
}

/** Las manzanas con edificios (todas menos la plaza). Sirve también para el minimapa. */
export function manzanas() {
  const m = []
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      if (i === 0 && j === 0) continue
      const x = i * PASO
      const z = j * PASO
      if (altura(x, z) > 0.4) continue // la falda del cerro queda libre
      m.push({ x, z })
    }
  return m
}

const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646

function texturaVentanas(noche) {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 64, 64)
  const r = azar(7)
  for (let y = 6; y < 64; y += 16)
    for (let x = 6; x < 64; x += 16) {
      g.fillStyle = noche ? (r() > 0.45 ? '#ffe9a8' : '#39424e') : '#9fb6c9'
      g.fillRect(x, y, 9, 10)
    }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** ZUMI en bloques: panda rojo con su chaqueta. Devuelve el grupo y las piezas que se animan. */
function crearZumi() {
  const g = new THREE.Group()
  const mat = (color) => new THREE.MeshLambertMaterial({ color })
  const naranja = mat(0xd9622b)
  const oscuro = mat(0x3a2418)
  const blanco = mat(0xfff4e6)
  const chaqueta = mat(0x23262b)
  const pieza = (geo, m, x, y, z, padre = g) => {
    const o = new THREE.Mesh(geo, m)
    o.position.set(x, y, z)
    padre.add(o)
    return o
  }
  const cuerpo = pieza(new THREE.CapsuleGeometry(0.42, 0.5, 4, 10), chaqueta, 0, 0.95, 0)
  pieza(new THREE.BoxGeometry(0.5, 0.42, 0.08), mat(0x4a4f57), 0, 0.98, 0.39) // polera
  const cabeza = new THREE.Group()
  cabeza.position.set(0, 1.72, 0.03)
  g.add(cabeza)
  pieza(new THREE.SphereGeometry(0.46, 14, 12), naranja, 0, 0, 0, cabeza)
  pieza(new THREE.SphereGeometry(0.2, 10, 8), blanco, 0, -0.12, 0.36, cabeza) // hocico
  pieza(new THREE.SphereGeometry(0.17, 8, 8), blanco, -0.26, -0.08, 0.3, cabeza)
  pieza(new THREE.SphereGeometry(0.17, 8, 8), blanco, 0.26, -0.08, 0.3, cabeza)
  pieza(new THREE.SphereGeometry(0.09, 8, 6), blanco, -0.17, 0.2, 0.4, cabeza) // cejas
  pieza(new THREE.SphereGeometry(0.09, 8, 6), blanco, 0.17, 0.2, 0.4, cabeza)
  pieza(new THREE.SphereGeometry(0.065, 8, 6), mat(0x111111), -0.16, 0.06, 0.42, cabeza)
  pieza(new THREE.SphereGeometry(0.065, 8, 6), mat(0x111111), 0.16, 0.06, 0.42, cabeza)
  pieza(new THREE.SphereGeometry(0.06, 8, 6), mat(0x111111), 0, -0.07, 0.55, cabeza)
  for (const s of [-1, 1]) {
    const o = pieza(new THREE.ConeGeometry(0.17, 0.3, 8), naranja, s * 0.33, 0.4, 0, cabeza)
    o.rotation.z = -s * 0.35
    pieza(new THREE.ConeGeometry(0.09, 0.18, 8), blanco, s * 0.33, 0.38, 0.06, cabeza).rotation.z = -s * 0.35
  }
  const brazos = [-1, 1].map((s) => {
    const b = new THREE.Group()
    b.position.set(s * 0.5, 1.22, 0)
    pieza(new THREE.CapsuleGeometry(0.12, 0.38, 3, 6), chaqueta, 0, -0.26, 0, b)
    pieza(new THREE.SphereGeometry(0.13, 8, 6), oscuro, 0, -0.56, 0, b)
    g.add(b)
    return b
  })
  const piernas = [-1, 1].map((s) => {
    const p = new THREE.Group()
    p.position.set(s * 0.2, 0.55, 0)
    pieza(new THREE.CapsuleGeometry(0.14, 0.3, 3, 6), oscuro, 0, -0.26, 0, p)
    g.add(p)
    return p
  })
  const cola = new THREE.Group()
  cola.position.set(0, 0.75, -0.4)
  for (let i = 0; i < 5; i++) pieza(new THREE.SphereGeometry(0.2 - i * 0.012, 8, 6), i % 2 ? oscuro : naranja, 0, i * 0.13, -i * 0.2, cola)
  g.add(cola)
  // mochila: aparece cuando la arma
  const mochila = pieza(new THREE.BoxGeometry(0.5, 0.55, 0.28), mat(0xd84315), 0, 1.02, -0.42)
  mochila.visible = false
  return { g, cuerpo, cabeza, brazos, piernas, cola, mochila }
}

function crearVecino(color) {
  const g = new THREE.Group()
  const cuerpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.7, 4, 8), new THREE.MeshLambertMaterial({ color }))
  cuerpo.position.y = 0.95
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf1c9a5 }))
  cabeza.position.y = 1.8
  g.add(cuerpo, cabeza)
  return g
}

function crearBici() {
  const g = new THREE.Group()
  const m = new THREE.MeshLambertMaterial({ color: 0x00b8a9 })
  const negro = new THREE.MeshLambertMaterial({ color: 0x1b1b1b })
  for (const z of [-0.65, 0.65]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.07, 6, 14), negro)
    r.position.set(0, 0.4, z)
    r.rotation.y = Math.PI / 2
    g.add(r)
  }
  const cuadro = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.3), m)
  cuadro.position.y = 0.7
  const manubrio = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), negro)
  manubrio.position.set(0, 1.05, 0.6)
  const poste = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.07), m)
  poste.position.set(0, 0.82, 0.6)
  g.add(cuadro, manubrio, poste)
  return g
}

/**
 * Crea el juego sobre un <canvas>. `guardado`: { mision, estrellas } de una partida anterior.
 * `onEvento(e)`: { tipo: 'mision'|'tiempo'|'progreso'|'decir'|'logro'|'cerca'|'fallo'|'guardar'|'temblor', … }.
 */
export function crearCiudad(canvas, { noche = false, guardado = {}, onEvento = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const escena = new THREE.Scene()
  const cielo = noche ? 0x0d1730 : 0x8fd0ff
  escena.background = new THREE.Color(cielo)
  escena.fog = new THREE.Fog(cielo, 70, 230)
  const camara = new THREE.PerspectiveCamera(58, 1, 0.3, 400)
  escena.add(new THREE.HemisphereLight(noche ? 0x6f86c9 : 0xffffff, noche ? 0x1a2230 : 0x8a9a6a, noche ? 0.75 : 1.15))
  const sol = new THREE.DirectionalLight(noche ? 0x9fb4ff : 0xfff1d6, noche ? 0.55 : 1.25)
  sol.position.set(60, 90, 30)
  escena.add(sol)

  // ---- Suelo (con el cerro), calles, plaza y mar
  const T = MUNDO.max - MUNDO.min
  const geoSuelo = new THREE.PlaneGeometry(T, T, 96, 96)
  geoSuelo.rotateX(-Math.PI / 2)
  const p = geoSuelo.attributes.position
  const col = new Float32Array(p.count * 3)
  const pasto = new THREE.Color(noche ? 0x24402c : 0x6db35a)
  const asfalto = new THREE.Color(noche ? 0x23272e : 0x596069)
  const arena = new THREE.Color(noche ? 0x5d5642 : 0xe6d7a3)
  const tierra = new THREE.Color(noche ? 0x3a4a34 : 0x8fae63)
  const enCalle = (v) => {
    const m = (((v + PASO / 2) % PASO) + PASO) % PASO
    return m < CALLE / 2 || m > PASO - CALLE / 2
  }
  const borde = N * PASO + PASO / 2 + CALLE / 2
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const h = altura(x, z)
    p.setY(i, h)
    let c = pasto
    if (x < MUNDO.mar + 14) c = arena
    else if (h > 0.3) c = tierra
    else if (Math.abs(x) < borde && Math.abs(z) < borde && (enCalle(x) || enCalle(z))) c = asfalto
    col.set([c.r, c.g, c.b], i * 3)
  }
  geoSuelo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geoSuelo.computeVertexNormals()
  escena.add(new THREE.Mesh(geoSuelo, new THREE.MeshLambertMaterial({ vertexColors: true })))
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(T * 2, T * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: noche ? 0x12305c : 0x2f8fd6, transparent: true, opacity: 0.9 }))
  mar.position.set(MUNDO.mar - T, -0.35, 0)
  escena.add(mar)
  const zona = (x, z, r, color) => {
    const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.7, r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }))
    o.position.set(x, altura(x, z) + 0.08, z)
    escena.add(o)
    return o
  }
  const aroPlaza = zona(MUNDO.plaza.x, MUNDO.plaza.z, MUNDO.plaza.r, 0x39d98a)
  const aroCerro = zona(MUNDO.cerro.x, MUNDO.cerro.z, MUNDO.cerro.r - 2, 0x39d98a)
  // letrero de punto de encuentro y de zona de evacuación (un poste con placa verde)
  const letrero = (x, z) => {
    const g = new THREE.Group()
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }))
    palo.position.y = 2
    const placa = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x1b9e5a, emissive: 0x0c4a2a }))
    placa.position.y = 3.7
    g.add(palo, placa)
    g.position.set(x, altura(x, z), z)
    escena.add(g)
  }
  letrero(0, -4.5)
  letrero(MUNDO.cerro.x, MUNDO.cerro.z)

  // ---- Edificios (una sola malla instanciada) y sus cajas de choque
  const cajas = []
  const r = azar(2026)
  const lotes = []
  for (const m of manzanas()) {
    // cada manzana: 4 edificios con un pasaje al medio
    for (const [dx, dz] of [[-5.2, -5.2], [5.2, -5.2], [-5.2, 5.2], [5.2, 5.2]]) {
      const a = 7.6 + r() * 1.6
      const h = 5 + r() * (Math.hypot(m.x, m.z) < 45 ? 16 : 8)
      lotes.push({ x: m.x + dx, z: m.z + dz, a, h })
      cajas.push({ x0: m.x + dx - a / 2, x1: m.x + dx + a / 2, z0: m.z + dz - a / 2, z1: m.z + dz + a / 2 })
    }
  }
  const tex = texturaVentanas(noche)
  const edificios = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: tex, emissive: noche ? 0x221a08 : 0x000000 }), lotes.length)
  const paleta = [0xf2c9a1, 0xe8a87c, 0xc9d6df, 0xf7e3b0, 0xd5b8e8, 0xa8d5ba, 0xf4b6b6, 0xbfd7ea].map((c) => new THREE.Color(c))
  const M = new THREE.Matrix4()
  lotes.forEach((l, i) => {
    M.makeScale(l.a, l.h, l.a).setPosition(l.x, l.h / 2, l.z)
    edificios.setMatrixAt(i, M)
    edificios.setColorAt(i, paleta[Math.floor(r() * paleta.length)].clone().multiplyScalar(noche ? 0.55 : 1))
  })
  escena.add(edificios)
  // árboles de la plaza y del borde
  const copa = new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 3.4, 7), new THREE.MeshLambertMaterial({ color: noche ? 0x1f5a33 : 0x2e9e4f }), 40)
  const tronco = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.28, 1.4, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), 40)
  for (let i = 0; i < 40; i++) {
    let x, z
    if (i < 4) {
      // cuatro árboles en las esquinas de la plaza (el centro queda despejado para ver a ZUMI)
      const a = Math.PI / 4 + (i / 4) * Math.PI * 2
      x = Math.cos(a) * 8.6
      z = Math.sin(a) * 8.6
    } else {
      do {
        x = MUNDO.mar + 16 + r() * (MUNDO.max - MUNDO.mar - 24)
        z = MUNDO.min + 6 + r() * (T - 12)
      } while (Math.abs(x) < borde + 3 && Math.abs(z) < borde + 3)
    }
    const y = altura(x, z)
    M.makeTranslation(x, y + 3, z)
    copa.setMatrixAt(i, M)
    M.makeTranslation(x, y + 0.7, z)
    tronco.setMatrixAt(i, M)
    if (i < 4) cajas.push({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 })
  }
  escena.add(copa, tronco)

  // ---- ZUMI, la bici, los vecinos, las cosas de la mochila y las estrellas
  const zumi = crearZumi()
  escena.add(zumi.g)
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }))
  escena.add(sombra)
  const bici = crearBici()
  const biciPos = { x: 5.5, z: 0 }
  escena.add(bici)
  const marcador = (color) => {
    const g = new THREE.Group()
    const caja = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.45 }))
    caja.position.y = 1.5
    const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 26, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }))
    haz.position.y = 13
    g.add(caja, haz)
    g.userData.caja = caja
    escena.add(g)
    return g
  }
  const items = ITEMS.map((it) => {
    const m = marcador(it.color)
    m.position.set(it.x, 0, it.z)
    return { ...it, m, listo: false }
  })
  const vecinos = VECINOS.map((v) => {
    const m = crearVecino(v.color)
    m.position.set(v.x, 0, v.z)
    const señal = marcador(0xffffff)
    señal.position.set(v.x, 0, v.z)
    escena.add(m)
    return { ...v, m, señal, sigue: false, a: 0 }
  })
  const estrellas = []
  const geoEstrella = new THREE.OctahedronGeometry(0.45)
  const matEstrella = new THREE.MeshLambertMaterial({ color: 0xffd23f, emissive: 0xffa000, emissiveIntensity: 0.6 })
  const re = azar(99)
  for (let i = 0; i < 24; i++) {
    // sobre las calles
    const k = Math.round((re() * 2 - 1) * N)
    const libre = (re() * 2 - 1) * (N * PASO + 8)
    const x = i % 2 ? k * PASO + PASO / 2 : libre
    const z = i % 2 ? libre : k * PASO + PASO / 2
    const m = new THREE.Mesh(geoEstrella, matEstrella)
    m.position.set(x, 1.1, z)
    m.visible = false
    escena.add(m)
    estrellas.push({ m, x, z, lista: false })
  }
  // el agua del tsunami: una pared que avanza desde el mar
  const ola = new THREE.Mesh(new THREE.BoxGeometry(T, 7, T), new THREE.MeshLambertMaterial({ color: 0x2f8fd6, transparent: true, opacity: 0.72 }))
  ola.visible = false
  escena.add(ola)

  // ---- Estado del juego
  const E = {
    x: 0, z: 3, dir: Math.PI, vel: 0, yaw: Math.PI, t: 0,
    mando: { x: 0, y: 0 }, corre: false, enBici: false,
    mision: Math.min(4, guardado.mision ?? 0), fase: 'inicio', tiempo: 0, limite: 0,
    estrellas: 0, temblor: 0, olaX: MUNDO.mar - T / 2, aviso: 0, cercaDe: null, pausa: false,
  }
  const decir = (texto) => onEvento({ tipo: 'decir', texto })
  const mision = (titulo, sub) => onEvento({ tipo: 'mision', titulo, sub, n: E.mision })
  const progreso = (n, de) => onEvento({ tipo: 'progreso', n, de })
  const lejos = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz)

  function empezar(n) {
    E.mision = n
    E.fase = 'jugando'
    E.tiempo = 0
    E.limite = 0
    E.temblor = 0
    ola.visible = false
    E.olaX = MUNDO.mar - T / 2
    onEvento({ tipo: 'tiempo', seg: null })
    onEvento({ tipo: 'guardar', mision: n })
    items.forEach((i) => ((i.m.visible = n === 0 && !i.listo), n > 0 && (i.listo = true)))
    zumi.mochila.visible = n > 0
    vecinos.forEach((v) => {
      v.señal.visible = n === 2 && !v.sigue
      if (n < 2) v.sigue = false
      if (n > 2) v.sigue = true
    })
    aroPlaza.visible = n === 1 || n === 2
    aroCerro.visible = n === 3
    estrellas.forEach((s) => (s.m.visible = n === 4 && !s.lista))
    if (n === 0) {
      mision('Arma tu mochila', 'Busca las 5 luces de colores por la ciudad')
      progreso(items.filter((i) => i.listo).length, items.length)
      decir('¡Bienvenido a mi ciudad! Antes de cualquier emergencia hay que tener la mochila lista. Busca las cinco luces de colores. Si quieres ir más rápido, súbete a la bici de la plaza.')
    } else if (n === 1) {
      mision('¡Está temblando!', 'Aléjate de los edificios: corre a la plaza')
      E.temblor = 1
      E.limite = 28
      progreso(null)
      onEvento({ tipo: 'temblor', activo: true })
      decir('¡Está temblando! No corras pegado a los edificios. Ve a un lugar abierto: la plaza, el círculo verde.')
    } else if (n === 2) {
      mision('Reúne a tus vecinos', 'Encuentra a 3 vecinos y llévalos al punto de encuentro')
      progreso(0, vecinos.length)
      decir('Ya pasó. Ahora busquemos a los vecinos, sigue las luces blancas, y llevémoslos al punto de encuentro de la plaza.')
    } else if (n === 3) {
      mision('Alerta de tsunami', 'Sube al cerro: la zona de evacuación')
      E.limite = 42
      ola.visible = true
      progreso(null)
      onEvento({ tipo: 'temblor', activo: true, sirena: true })
      decir('¡Alerta de tsunami! No esperes a ver el mar. Sube ya a la zona alta, al cerro del noreste. ¡En bici llegas antes!')
    } else {
      mision('Ciudad segura', 'Recorre la ciudad y junta las estrellas')
      progreso(E.estrellas, estrellas.length)
    }
  }
  function lograr(xp, texto) {
    onEvento({ tipo: 'logro', xp, texto, mision: E.mision })
    onEvento({ tipo: 'temblor', activo: false })
    E.fase = 'pausa'
    E.temblor = 0
    const sig = Math.min(4, E.mision + 1)
    setTimeout(() => !muerto && empezar(sig), 4200)
  }
  function fallar(texto) {
    E.fase = 'pausa'
    onEvento({ tipo: 'fallo', texto })
    onEvento({ tipo: 'temblor', activo: false })
    setTimeout(() => {
      if (muerto) return
      E.x = 0
      E.z = 3
      empezar(E.mision)
    }, 3600)
  }

  // ---- Movimiento con choques (círculo contra cajas)
  const R = 0.75
  function mover(dx, dz) {
    let x = Math.min(MUNDO.max - 2, Math.max(MUNDO.mar + 3, E.x + dx))
    let z = Math.min(MUNDO.max - 2, Math.max(MUNDO.min + 2, E.z + dz))
    for (const c of cajas) {
      if (x + R <= c.x0 || x - R >= c.x1 || z + R <= c.z0 || z - R >= c.z1) continue
      // se saca por el lado más cercano
      const sal = [x + R - c.x0, c.x1 - (x - R), z + R - c.z0, c.z1 - (z - R)]
      const k = sal.indexOf(Math.min(...sal))
      if (k === 0) x = c.x0 - R
      else if (k === 1) x = c.x1 + R
      else if (k === 2) z = c.z0 - R
      else z = c.z1 + R
    }
    E.x = x
    E.z = z
  }

  let muerto = false
  let antes = performance.now()
  let raf = 0
  const v3 = new THREE.Vector3()
  function cuadro(ahora) {
    raf = requestAnimationFrame(cuadro)
    const dt = Math.min(0.05, (ahora - antes) / 1000)
    antes = ahora
    if (E.pausa) return
    E.t += dt

    // mando → dirección en el mundo (relativa a la cámara)
    const fuerza = Math.min(1, Math.hypot(E.mando.x, E.mando.y))
    const max = E.enBici ? 17 : E.corre ? 10.5 : 6.5
    const objetivo = E.fase === 'pausa' ? 0 : fuerza * max
    E.vel += (objetivo - E.vel) * Math.min(1, dt * (objetivo > E.vel ? 5 : 8))
    if (fuerza > 0.08 && E.fase !== 'pausa') {
      const a = Math.atan2(E.mando.x, E.mando.y) + E.yaw
      let d = a - E.dir
      d = Math.atan2(Math.sin(d), Math.cos(d))
      E.dir += d * Math.min(1, dt * (E.enBici ? 4.5 : 9))
    }
    if (E.vel > 0.05) mover(Math.sin(E.dir) * E.vel * dt, Math.cos(E.dir) * E.vel * dt)
    const y = altura(E.x, E.z)

    // ZUMI
    const paso = E.t * (E.enBici ? 0 : 6 + E.vel * 0.9)
    const anda = Math.min(1, E.vel / 6)
    zumi.g.position.set(E.x, y + (E.enBici ? 0.45 : Math.abs(Math.sin(paso)) * 0.08 * anda), E.z)
    zumi.g.rotation.y = E.dir
    zumi.piernas[0].rotation.x = E.enBici ? -1.1 : Math.sin(paso) * 0.9 * anda
    zumi.piernas[1].rotation.x = E.enBici ? -1.1 : -Math.sin(paso) * 0.9 * anda
    zumi.brazos[0].rotation.x = E.enBici ? -1.2 : -Math.sin(paso) * 0.8 * anda
    zumi.brazos[1].rotation.x = E.enBici ? -1.2 : Math.sin(paso) * 0.8 * anda
    zumi.cola.rotation.x = -0.5 + Math.sin(E.t * 3) * 0.12
    zumi.cabeza.rotation.z = Math.sin(E.t * 1.7) * 0.04
    sombra.position.set(E.x, y + 0.05, E.z)
    if (E.enBici) {
      bici.position.set(E.x, y, E.z)
      bici.rotation.y = E.dir
      biciPos.x = E.x
      biciPos.z = E.z
    } else bici.position.set(biciPos.x, altura(biciPos.x, biciPos.z), biciPos.z)

    // cámara: detrás de ZUMI, gira suave hacia donde va
    if (E.vel > 1) {
      let d = E.dir - E.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      E.yaw += d * Math.min(1, dt * 1.6)
    }
    // la cámara se acerca si quedaría dentro de un edificio (al doblar una esquina)
    let lejosCam = E.enBici ? 11.5 : 9
    for (; lejosCam > 3; lejosCam -= 1.5) {
      const cx = E.x - Math.sin(E.yaw) * lejosCam
      const cz = E.z - Math.cos(E.yaw) * lejosCam
      if (!cajas.some((c) => cx > c.x0 - 0.6 && cx < c.x1 + 0.6 && cz > c.z0 - 0.6 && cz < c.z1 + 0.6)) break
    }
    const tiembla = E.temblor ? (Math.sin(E.t * 47) + Math.sin(E.t * 31)) * 0.16 * E.temblor : 0
    camara.position.lerp(v3.set(E.x - Math.sin(E.yaw) * lejosCam + tiembla, y + 5.2 + Math.abs(tiembla), E.z - Math.cos(E.yaw) * lejosCam), Math.min(1, dt * 6))
    camara.lookAt(E.x, y + 1.6, E.z)

    // luces que giran
    for (const it of items) if (it.m.visible) it.m.userData.caja.rotation.y = E.t * 2
    for (const v of vecinos) if (v.señal.visible) v.señal.userData.caja.rotation.y = E.t * 2
    for (const s of estrellas) if (s.m.visible) s.m.rotation.y = E.t * 2.4

    // ¿cerca de la bici?
    const cerca = !E.enBici && lejos(E.x, E.z, biciPos.x, biciPos.z) < 3.2 ? 'bici' : E.enBici ? 'bajar' : null
    if (cerca !== E.cercaDe) {
      E.cercaDe = cerca
      onEvento({ tipo: 'cerca', que: cerca })
    }

    // los vecinos que te siguen caminan en fila detrás de ti
    let fx = E.x
    let fz = E.z
    for (const v of vecinos) {
      if (!v.sigue) continue
      const d = lejos(v.m.position.x, v.m.position.z, fx, fz)
      if (d > 2.2) {
        const k = Math.min(1, ((d - 2.2) / d) * Math.min(1, dt * 6))
        v.m.position.x += (fx - v.m.position.x) * k
        v.m.position.z += (fz - v.m.position.z) * k
        v.m.rotation.y = Math.atan2(fx - v.m.position.x, fz - v.m.position.z)
      }
      v.m.position.y = altura(v.m.position.x, v.m.position.z) + Math.abs(Math.sin(E.t * 9)) * 0.06 * (d > 2.3 ? 1 : 0)
      fx = v.m.position.x
      fz = v.m.position.z
    }

    // ---- Reglas de cada misión
    if (E.fase === 'jugando') {
      if (E.limite) {
        E.tiempo += dt
        const queda = Math.max(0, Math.ceil(E.limite - E.tiempo))
        if (queda !== E.aviso) {
          E.aviso = queda
          onEvento({ tipo: 'tiempo', seg: queda })
        }
      }
      if (E.mision === 0) {
        for (const it of items) {
          if (it.listo || lejos(E.x, E.z, it.x, it.z) > 2) continue
          it.listo = true
          it.m.visible = false
          const n = items.filter((i) => i.listo).length
          progreso(n, items.length)
          onEvento({ tipo: 'recoger', nombre: it.nombre })
          if (n === items.length) {
            zumi.mochila.visible = true
            lograr(60, '¡Mochila lista! Agua, linterna, botiquín, radio y comida.')
          } else decir(`${it.nombre}, ¡a la mochila! Faltan ${items.length - n}.`)
        }
      } else if (E.mision === 1) {
        const enPlaza = lejos(E.x, E.z, MUNDO.plaza.x, MUNDO.plaza.z) < MUNDO.plaza.r
        if (enPlaza && E.tiempo > 2) lograr(70, '¡Bien! En un sismo: lugar abierto, lejos de edificios, postes y cables.')
        else if (E.tiempo > E.limite) fallar('Se acabó el tiempo. En un sismo, busca rápido un lugar abierto. ¡Otra vez!')
      } else if (E.mision === 2) {
        for (const v of vecinos) {
          if (v.sigue || lejos(E.x, E.z, v.m.position.x, v.m.position.z) > 2.6) continue
          v.sigue = true
          v.señal.visible = false
          const n = vecinos.filter((x) => x.sigue).length
          progreso(n, vecinos.length)
          decir(n < vecinos.length ? `Encontraste a ${v.nombre}. Te sigue. Faltan ${vecinos.length - n}.` : `Ya está ${v.nombre}. Están todos: ahora, a la plaza.`)
        }
        if (vecinos.every((v) => v.sigue && lejos(v.m.position.x, v.m.position.z, 0, 0) < MUNDO.plaza.r + 2) && lejos(E.x, E.z, 0, 0) < MUNDO.plaza.r)
          lograr(80, '¡Todos en el punto de encuentro! Así nadie queda solo en una emergencia.')
      } else if (E.mision === 3) {
        // la ola avanza: lenta al principio, luego rápido
        const frente = MUNDO.mar + Math.pow(E.tiempo / E.limite, 1.6) * (MUNDO.cerro.x - 24 - MUNDO.mar)
        E.olaX = frente - T / 2
        ola.position.set(E.olaX, 1.2, 0)
        if (y > MUNDO.cerro.alto - 1.2) lograr(100, '¡A salvo en zona alta! Ante un tsunami: sube al menos 30 metros y no bajes hasta que avisen.')
        else if (E.x < frente + 1 && y < 5) fallar('El agua te alcanzó. No esperes a verla: evacúa apenas suene la alerta. ¡Otra vez!')
      } else {
        for (const s of estrellas) {
          if (s.lista || lejos(E.x, E.z, s.x, s.z) > 1.8) continue
          s.lista = true
          s.m.visible = false
          E.estrellas += 1
          progreso(E.estrellas, estrellas.length)
          onEvento({ tipo: 'estrella', n: E.estrellas, de: estrellas.length })
        }
      }
    }
    renderer.render(escena, camara)
  }

  function medir() {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camara.aspect = w / h
    camara.fov = w < h ? 66 : 56
    camara.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(medir)
  ro.observe(canvas)
  medir()
  camara.position.set(0, 8, 18)
  empezar(E.mision)
  raf = requestAnimationFrame(cuadro)

  return {
    mando: (x, y) => ((E.mando.x = x), (E.mando.y = y)),
    correr: (si) => (E.corre = si),
    accion() {
      if (E.fase === 'pausa') return
      if (E.enBici) E.enBici = false
      else if (lejos(E.x, E.z, biciPos.x, biciPos.z) < 3.2) E.enBici = true
      onEvento({ tipo: 'bici', arriba: E.enBici })
    },
    pausar: (si) => ((E.pausa = si), (antes = performance.now())),
    reiniciar() {
      items.forEach((i) => (i.listo = false))
      vecinos.forEach((v) => ((v.sigue = false), v.m.position.set(v.x, 0, v.z)))
      estrellas.forEach((e) => (e.lista = false))
      E.estrellas = 0
      E.enBici = false
      E.x = 0
      E.z = 3
      empezar(0)
    },
    /** Solo para probar el juego (zumichile.com/app/?prueba): lleva a ZUMI a un punto. */
    _ir: (x, z) => ((E.x = x), (E.z = z)),
    _estado: () => ({ mision: E.mision, fase: E.fase, x: E.x, z: E.z, y: altura(E.x, E.z), tiempo: E.tiempo, estrellas: E.estrellas }),
    /** Para el minimapa: dónde está ZUMI y hacia dónde hay que ir. */
    mapa() {
      const metas =
        E.mision === 0 ? items.filter((i) => !i.listo).map((i) => ({ x: i.x, z: i.z, c: '#' + i.color.toString(16).padStart(6, '0') }))
        : E.mision === 1 ? [{ x: 0, z: 0, c: '#39d98a' }]
        : E.mision === 2 ? (vecinos.some((v) => !v.sigue) ? vecinos.filter((v) => !v.sigue).map((v) => ({ x: v.x, z: v.z, c: '#ffffff' })) : [{ x: 0, z: 0, c: '#39d98a' }])
        : E.mision === 3 ? [{ x: MUNDO.cerro.x, z: MUNDO.cerro.z, c: '#39d98a' }]
        : estrellas.filter((s) => !s.lista).map((s) => ({ x: s.x, z: s.z, c: '#ffd23f' }))
      return { x: E.x, z: E.z, dir: E.dir, metas, bici: E.enBici ? null : { ...biciPos }, ola: E.mision === 3 && E.fase === 'jugando' ? E.olaX + T / 2 : null }
    },
    destruir() {
      muerto = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      escena.traverse((o) => {
        o.geometry?.dispose?.()
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.map?.dispose?.(), m.dispose?.()))
      })
      renderer.dispose()
    },
  }
}
