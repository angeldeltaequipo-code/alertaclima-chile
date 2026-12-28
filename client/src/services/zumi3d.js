// ZUMI en 3D (estilo Talking Tom): carga el modelo y le arma un esqueleto propio en el teléfono.
// El modelo viene sin huesos, así que aquí se crean: cadera, espalda, cabeza, orejas, brazos y cola,
// con pesos suaves por zona. La boca es una boca de dibujo animado pegada a la cara (se abre al hablar),
// los párpados son tapitas del color del pelaje (parpadea) y las cejas suben con la sorpresa.
// Las medidas (en metros del modelo, mirando de frente hacia +Z) salen de la vista frontal y lateral.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export const PUNTOS = {
  ojoIzq: [-0.044, 0.271],
  ojoDer: [0.107, 0.271],
  radioOjo: 0.032,
  nariz: [0.044, 0.223],
  boca: [0.056, 0.176],
  anchoBoca: 0.07,
  orejaIzq: [-0.19, 0.4, 0.12],
  orejaDer: [0.19, 0.41, 0.12],
  cuello: [0.03, 0.09, 0.1],
  hombroLevantado: [-0.19, -0.02, 0.12], // el brazo del pulgar arriba
  hombroBajo: [0.2, 0.03, 0.04],
  colaBase: [0.0, -0.24, -0.15],
  cadera: [0.0, -0.3, 0.0],
  centroPiernas: 0.0,
  piernaIzq: [-0.1, -0.3, 0.02],
  piernaDer: [0.1, -0.3, 0.02],
  espalda: [0.0, -0.08, 0.02],
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Pesos por vértice para cada hueso (sin normalizar todavía). */
function pesosDe(x, y, z) {
  const P = PUNTOS
  // brazos
  const brazoLev = smooth(-0.15, -0.2, x) * smooth(-0.16, -0.1, y) * (1 - smooth(0.17, 0.22, y)) * smooth(0.02, 0.1, z)
  const brazoBajo = smooth(0.17, 0.215, x) * smooth(-0.32, -0.26, y) * (1 - smooth(0.02, 0.08, y)) * smooth(-0.01, 0.04, z) * (1 - smooth(0.21, 0.26, z))
  const brazos = Math.max(brazoLev, brazoBajo)
  // cola (detrás del cuerpo, abajo)
  const cola = smooth(-0.11, -0.2, z) * (1 - smooth(-0.06, 0.02, y))
  // cabeza y orejas
  const cabezaTotal = smooth(0.05, 0.14, y) * (1 - brazos)
  const dOI = Math.hypot(x - P.orejaIzq[0], y - P.orejaIzq[1])
  const dOD = Math.hypot(x - P.orejaDer[0], y - P.orejaDer[1])
  const orejaI = smooth(0.13, 0.07, dOI) * smooth(0.3, 0.36, y)
  const orejaD = smooth(0.13, 0.07, dOD) * smooth(0.3, 0.36, y)
  const cabeza = cabezaTotal * (1 - orejaI - orejaD)
  // tronco: la espalda respira, la cadera sostiene las patas
  const resto = Math.max(0, 1 - cabezaTotal - brazos - cola)
  // piernas: de la cadera hacia abajo, una a cada lado (se mezclan suave en la entrepierna)
  const pierna = resto * smooth(-0.29, -0.39, y)
  const lado = smooth(-0.03, 0.03, x - P.centroPiernas)
  const espalda = (resto - pierna) * smooth(-0.36, -0.12, y)
  const cadera = resto - pierna - espalda
  return {
    piernaI: pierna * (1 - lado),
    piernaD: pierna * lado,
    cadera,
    espalda,
    cabeza,
    orejaI: cabezaTotal * orejaI,
    orejaD: cabezaTotal * orejaD,
    brazoLev: brazoLev * (1 - cola),
    brazoBajo: brazoBajo * (1 - cola),
    cola: cola * (1 - brazos),
  }
}

const ORDEN = ['cadera', 'espalda', 'cabeza', 'orejaI', 'orejaD', 'brazoLev', 'brazoBajo', 'cola', 'piernaI', 'piernaD']

function armarEsqueleto() {
  const P = PUNTOS
  const v = (p) => new THREE.Vector3(...p)
  const b = {}
  for (const n of ORDEN) {
    b[n] = new THREE.Bone()
    b[n].name = n
  }
  // posiciones absolutas → relativas al padre
  const abs = {
    cadera: v(P.cadera),
    espalda: v(P.espalda),
    cabeza: v(P.cuello),
    orejaI: v(P.orejaIzq).setY(P.orejaIzq[1] - 0.06),
    orejaD: v(P.orejaDer).setY(P.orejaDer[1] - 0.06),
    brazoLev: v(P.hombroLevantado),
    brazoBajo: v(P.hombroBajo),
    cola: v(P.colaBase),
    piernaI: v(P.piernaIzq),
    piernaD: v(P.piernaDer),
  }
  const padre = { espalda: 'cadera', cabeza: 'espalda', orejaI: 'cabeza', orejaD: 'cabeza', brazoLev: 'espalda', brazoBajo: 'espalda', cola: 'cadera', piernaI: 'cadera', piernaD: 'cadera' }
  b.cadera.position.copy(abs.cadera)
  for (const [h, p] of Object.entries(padre)) {
    b[p].add(b[h])
    b[h].position.copy(abs[h]).sub(abs[p])
  }
  return { huesos: b, lista: ORDEN.map((n) => b[n]) }
}

/** Pone una pieza plana (boca, párpado) pegada a la superficie en (x, y) mirando hacia afuera. */
function pegarALaCara(malla, objeto, x, y, sobre = 0.004) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1))
  const hit = ray.intersectObject(malla, false)[0]
  if (!hit) return null
  const n = hit.face.normal.clone().transformDirection(malla.matrixWorld)
  objeto.position.copy(hit.point).addScaledVector(n, sobre)
  objeto.lookAt(hit.point.clone().add(n))
  return hit
}

// El modelo va sin compresión «meshopt»: su descompresor es WebAssembly y la política de seguridad de la
// web lo bloquea (ZUMI en 3D no cargaba). Pesa 600 KB en vez de 340, y carga en todas partes.
/**
 * Carga a ZUMI. Devuelve { raiz, huesos, cara, mixer? } listo para animar con `animarZumi3D`.
 */
export async function cargarZumi3D(url) {
  const gltf = await new GLTFLoader().loadAsync(url)
  let original
  gltf.scene.traverse((o) => {
    if (o.isMesh && !original) original = o
  })
  gltf.scene.updateMatrixWorld(true)
  const geo = original.geometry.clone().applyMatrix4(original.matrixWorld)
  geo.computeVertexNormals()
  const pos = geo.attributes.position

  // cejas: suben con la sorpresa (morph)
  const cejas = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (z < 0.15) continue
    for (const o of [PUNTOS.ojoIzq, PUNTOS.ojoDer]) {
      const d = Math.hypot(x - o[0], y - (o[1] + 0.065))
      const w = smooth(0.045, 0.015, d)
      if (w > 0) cejas[i * 3 + 1] = Math.max(cejas[i * 3 + 1], 0.018 * w)
    }
  }
  // mentón: baja un poco cuando habla (morph), así se mueve toda la trompa y no solo la boca dibujada
  const menton = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (z < 0.2) continue
    const d = Math.hypot((x - PUNTOS.boca[0]) * 0.8, y - (PUNTOS.boca[1] - 0.04))
    const w = smooth(0.08, 0.02, d) * (1 - smooth(PUNTOS.boca[1] - 0.005, PUNTOS.boca[1] + 0.01, y))
    menton[i * 3 + 1] = -0.022 * w
    menton[i * 3 + 2] = -0.004 * w
  }
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = [new THREE.BufferAttribute(cejas, 3), new THREE.BufferAttribute(menton, 3)]

  // pesos de piel (4 huesos por vértice)
  const idx = new Uint16Array(pos.count * 4)
  const wgt = new Float32Array(pos.count * 4)
  for (let i = 0; i < pos.count; i++) {
    const p = pesosDe(pos.getX(i), pos.getY(i), pos.getZ(i))
    const pares = ORDEN.map((n, k) => [k, Math.max(0, p[n])])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
    const s = pares.reduce((a, q) => a + q[1], 0) || 1
    pares.forEach(([k, w], j) => {
      idx[i * 4 + j] = k
      wgt[i * 4 + j] = w / s
    })
    if (s === 1 && pares[0][1] === 0) {
      idx[i * 4] = 0
      wgt[i * 4] = 1
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4))

  // la textura ya trae la luz pintada: material mate, sin brillo metálico
  const mat = new THREE.MeshStandardMaterial({ map: original.material.map, roughness: 0.95, metalness: 0 })
  const malla = new THREE.SkinnedMesh(geo, mat)
  malla.morphTargetDictionary = { cejas: 0, menton: 1 }
  malla.morphTargetInfluences = [0, 0]
  const { huesos, lista } = armarEsqueleto()
  const raiz = new THREE.Group()
  raiz.add(huesos.cadera)
  raiz.add(malla)
  raiz.updateMatrixWorld(true)
  malla.bind(new THREE.Skeleton(lista))

  // --- la ropa: ZUMI nunca aparece sin ropa ---
  // El modelo viene solo con su pelaje. La chaqueta y el pantalón son una segunda piel: las mismas caras
  // del torso, los brazos y las piernas, apenas infladas hacia afuera, que se mueven con el mismo esqueleto.
  // Quedan fuera la cabeza, las manos, las patas y la cola.
  // normales suaves (promedio de las caras que comparten cada punto): el modelo trae cada cara suelta, y
  // con sus normales propias la prenda se abriría en grietas al inflarla
  const suaves = new Float32Array(pos.count * 3)
  {
    const nor = geo.attributes.normal
    const suma = new Map()
    const clave = (i) => `${Math.round(pos.getX(i) * 2e4)},${Math.round(pos.getY(i) * 2e4)},${Math.round(pos.getZ(i) * 2e4)}`
    for (let i = 0; i < pos.count; i++) {
      const k = clave(i)
      const v = suma.get(k) ?? [0, 0, 0]
      v[0] += nor.getX(i)
      v[1] += nor.getY(i)
      v[2] += nor.getZ(i)
      suma.set(k, v)
    }
    for (let i = 0; i < pos.count; i++) {
      const v = suma.get(clave(i))
      const l = Math.hypot(v[0], v[1], v[2]) || 1
      suaves.set([v[0] / l, v[1] / l, v[2] / l], i * 3)
    }
  }
  const vestidas = new Set() // caras del pelaje que quedan bajo la ropa: se quitan, así nada asoma
  const prenda = (dentro, grosor, color) => {
    const dentroDe = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) dentroDe[i] = dentro(pos.getX(i), pos.getY(i), pos.getZ(i), pesosDe(pos.getX(i), pos.getY(i), pos.getZ(i))) ? 1 : 0
    const caras = []
    const ix = geo.index
    const n = ix ? ix.count : pos.count
    for (let f = 0; f < n; f += 3) {
      const a = ix ? ix.getX(f) : f
      const b = ix ? ix.getX(f + 1) : f + 1
      const c = ix ? ix.getX(f + 2) : f + 2
      if (dentroDe[a] && dentroDe[b] && dentroDe[c] && !vestidas.has(f)) {
        caras.push(a, b, c)
        vestidas.add(f)
      }
    }
    const g = new THREE.BufferGeometry()
    const p2 = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) p2.set([pos.getX(i) + suaves[i * 3] * grosor, pos.getY(i) + suaves[i * 3 + 1] * grosor, pos.getZ(i) + suaves[i * 3 + 2] * grosor], i * 3)
    g.setAttribute('position', new THREE.BufferAttribute(p2, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(suaves, 3))
    g.setAttribute('skinIndex', geo.attributes.skinIndex)
    g.setAttribute('skinWeight', geo.attributes.skinWeight)
    g.setIndex(caras)
    const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }))
    m.frustumCulled = false
    raiz.add(m)
    m.bind(malla.skeleton, malla.bindMatrix)
    return m
  }
  const chaqueta = prenda(
    (x, y, z, w) =>
      y > -0.275 && w.cola < 0.25 && w.cabeza + w.orejaI + w.orejaD < 0.18 &&
      // las manos quedan a la vista: la del pulgar arriba (lado -x, arriba) y la que cuelga (lado +x, abajo)
      !(w.brazoLev > 0.3 && y > 0.1) && !(w.brazoBajo > 0.3 && y < -0.225),
    0.006,
    0x23262b,
  )
  const pantalon = prenda((x, y, z, w) => y > -0.445 && y < -0.2 && w.cola < 0.25 && w.brazoBajo < 0.3, 0.004, 0x3a3d44)
  const ropa = { chaqueta, pantalon }
  // el pelaje pierde las caras que ahora son ropa
  {
    const ix = geo.index
    const n = ix ? ix.count : pos.count
    const quedan = []
    for (let f = 0; f < n; f += 3) if (!vestidas.has(f)) quedan.push(ix ? ix.getX(f) : f, ix ? ix.getX(f + 1) : f + 1, ix ? ix.getX(f + 2) : f + 2)
    geo.setIndex(quedan)
  }

  // --- la cara de dibujo animado (pegada a la cabeza) ---
  const ayuda = new THREE.Mesh(geo, new THREE.MeshBasicMaterial())
  ayuda.updateMatrixWorld(true)
  const cara = new THREE.Group()
  huesos.cabeza.add(cara)
  const invCabeza = huesos.cabeza.matrixWorld.clone().invert()
  const local = (o) => {
    o.applyMatrix4(invCabeza)
    cara.add(o)
    return o
  }

  // boca: óvalo oscuro con lengüita; escala Y = cuánto abre
  const boca = new THREE.Group()
  const fondo = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x3a1210, polygonOffset: true, polygonOffsetFactor: -2 }),
  )
  const lengua = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0xe0707a }))
  lengua.position.set(0, -0.45, 0.002)
  lengua.scale.set(1, 0.6, 1)
  boca.add(fondo, lengua)
  const bocaPivote = new THREE.Group()
  bocaPivote.add(boca)
  pegarALaCara(ayuda, bocaPivote, PUNTOS.boca[0], PUNTOS.boca[1] - 0.008, 0.006)
  boca.scale.set(PUNTOS.anchoBoca / 2, 0.0001, 1)
  boca.visible = false
  local(bocaPivote)

  // párpados: tapitas del color del pelaje (con su línea de pestañas) que bajan desde arriba del ojo
  const parpados = []
  for (const o of [PUNTOS.ojoIzq, PUNTOS.ojoDer]) {
    const piv = new THREE.Group()
    const tapa = new THREE.Group()
    const piel = new THREE.Mesh(
      new THREE.CircleGeometry(1, 32, Math.PI, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0xbf5d22, polygonOffset: true, polygonOffsetFactor: -2 }),
    )
    const pestanas = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1.04, 32, 1, Math.PI * 1.08, Math.PI * 0.84),
      new THREE.MeshBasicMaterial({ color: 0x2a140c, polygonOffset: true, polygonOffsetFactor: -3 }),
    )
    pestanas.position.z = 0.0005
    tapa.add(piel, pestanas)
    // media luna cuyo borde recto queda en la parte de arriba del ojo
    tapa.position.y = PUNTOS.radioOjo
    tapa.scale.set(PUNTOS.radioOjo * 1.2, 0.0001, 1)
    tapa.visible = false
    piv.add(tapa)
    pegarALaCara(ayuda, piv, o[0], o[1], 0.005)
    local(piv)
    parpados.push(tapa)
  }
  ayuda.geometry = new THREE.BufferGeometry()

  // plantas de los pies: el modelo viene abierto por abajo y al dar el paso se veía hueco por dentro
  let piso = Infinity
  for (let i = 0; i < pos.count; i++) piso = Math.min(piso, pos.getY(i))
  for (const [hueso, lado] of [['piernaI', -1], ['piernaD', 1]]) {
    const caja = new THREE.Box3()
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      if (v.y < piso + 0.035 && (v.x - PUNTOS.centroPiernas) * lado > 0 && pesosDe(v.x, v.y, v.z).cola < 0.05) caja.expandByPoint(v)
    }
    if (caja.isEmpty()) continue
    const planta = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshStandardMaterial({ color: 0x2b1812, roughness: 1 }))
    const t = caja.getSize(new THREE.Vector3())
    planta.scale.set(t.x * 0.97, 0.07, t.z * 0.97)
    caja.getCenter(planta.position)
    planta.position.y = piso + 0.036
    planta.applyMatrix4(huesos[hueso].matrixWorld.clone().invert())
    huesos[hueso].add(planta)
  }

  // reposo de cada hueso (para animar sumando sobre él)
  const reposo = {}
  for (const n of ORDEN) reposo[n] = huesos[n].quaternion.clone()
  return { raiz, malla, huesos, reposo, boca, parpados, ropa }
}

// La ropa de cada look, para que el ZUMI en 3D vista como el que elegiste en la app
const ROPA = {
  deportivo: [0x23262b, 0x3a3d44],
  elegante: [0x24345c, 0x2b2f3a],
  urbano: [0x4f6f95, 0x26262b],
  mezclilla: [0x5b7fa8, 0x34363d],
  casual: [0x7a4b32, 0x3b4252],
  lector: [0x5e6b4a, 0x3a3d44],
  bufanda: [0x8a3b2e, 0x3a3d44],
}
/** Viste a ZUMI con los colores de un look (chaqueta y pantalón). */
export function vestirZumi3D(zumi, look) {
  const [c, p] = ROPA[look] ?? ROPA.deportivo
  zumi.ropa.chaqueta.material.color.setHex(c)
  zumi.ropa.pantalon.material.color.setHex(p)
}

/** Mide, entre 0 y 1, cuánto se abre la boca según la energía de la voz. */
export function aperturaDeVoz(analizador, buf) {
  if (!analizador) return 0
  analizador.getByteTimeDomainData(buf)
  let s = 0
  for (let i = 0; i < buf.length; i++) {
    const v = (buf[i] - 128) / 128
    s += v * v
  }
  const rms = Math.sqrt(s / buf.length)
  return Math.min(1, Math.max(0, (rms - 0.015) * 6))
}

// Cómo se ve cada vocal en la boca de dibujo animado (ancho y alto relativos)
const FORMAS = {
  a: { ancho: 1, alto: 1 },
  e: { ancho: 1.15, alto: 0.6 },
  i: { ancho: 1.2, alto: 0.38 },
  o: { ancho: 0.62, alto: 1.05 },
  m: { ancho: 0.9, alto: 0.3 },
  reposo: { ancho: 0.8, alto: 0 },
}

const E = new THREE.Euler()
const Q = new THREE.Quaternion()
function girar(z, nombre, x = 0, y = 0, zz = 0) {
  E.set(x, y, zz)
  Q.setFromEuler(E)
  z.huesos[nombre].quaternion.copy(z.reposo[nombre]).multiply(Q)
}

/**
 * Anima un cuadro. `estado`: { t, boca (0–1), mirar {x,y} (-1..1), gesto, gestoT, parpadeo (0–1) }.
 * Gestos: 'saludo', 'salto', 'risa', 'cosquillas', 'sorpresa', 'si', 'no', 'pulgar', 'curioso', 'pensar', 'calma'.
 */
export function animarZumi3D(z, e) {
  const t = e.t
  const g = e.gesto
  const k = e.gestoT ?? 0 // 0→1 durante el gesto
  const env = g ? Math.sin(Math.min(1, k) * Math.PI) : 0 // sube y baja suave

  // respiración y balanceo
  const resp = Math.sin(t * 2.1)
  z.huesos.espalda.scale.set(1 + resp * 0.008, 1 + resp * 0.012, 1 + resp * 0.008)
  let espX = resp * 0.01
  let espZ = Math.sin(t * 0.9) * 0.025
  let cabX = -(e.mirar?.y ?? 0) * 0.25 + Math.sin(t * 1.3) * 0.02
  let cabY = (e.mirar?.x ?? 0) * 0.45
  let cabZ = Math.sin(t * 0.7) * 0.05
  let levX = Math.sin(t * 1.7) * 0.04
  let levZ = 0
  let bajZ = Math.sin(t * 1.5) * 0.03
  let bajX = 0
  let salto = 0
  let orejas = Math.sin(t * 3.1) > 0.97 ? 0.25 : 0 // tiritón de oreja de vez en cuando
  let cejas = 0

  if (g === 'saludo') {
    levZ = -env * 0.35 + Math.sin(k * 28) * 0.22 * env
    levX = -env * 0.15
    cabZ += env * 0.15
  } else if (g === 'salto') {
    salto = Math.max(0, Math.sin(k * Math.PI)) * 0.12
    levZ = env * 0.5
    bajZ = -env * 0.6
    orejas = env * 0.4
  } else if (g === 'risa' || g === 'cosquillas') {
    espX = Math.sin(k * 40) * 0.05 * env
    cabZ += Math.sin(k * 26) * 0.12 * env
    cabX -= env * 0.15
    orejas = env * 0.3
  } else if (g === 'sorpresa') {
    cabX -= env * 0.2
    orejas = env * 0.5
    cejas = env
    espX -= env * 0.06
  } else if (g === 'si') {
    cabX += Math.sin(k * 18) * 0.2 * env
  } else if (g === 'no') {
    cabY += Math.sin(k * 18) * 0.35 * env
  } else if (g === 'curioso') {
    cabZ += env * 0.28
    cabX -= env * 0.08
    orejas = env * 0.35
    cejas = env * 0.7
  } else if (g === 'pensar') {
    cabZ -= env * 0.2
    cabX -= env * 0.18
    cabY += env * 0.2
    levX = -env * 0.25
  } else if (g === 'calma') {
    espX += env * 0.05
    cabX += env * 0.12
    z.huesos.espalda.scale.y += env * 0.02
  } else if (g === 'pulgar') {
    levX = -env * 0.35
    cabZ += env * 0.12
    cejas = env * 0.6
  }
  cejas = Math.max(cejas, (e.boca ?? 0) * 0.35)

  z.raiz.position.y = salto
  girar(z, 'espalda', espX, 0, espZ)
  girar(z, 'cabeza', cabX, cabY, cabZ)
  girar(z, 'orejaI', 0, 0, orejas)
  girar(z, 'orejaD', 0, 0, -orejas)
  girar(z, 'brazoLev', levX, 0, levZ)
  girar(z, 'brazoBajo', bajX, 0, bajZ)
  girar(z, 'cola', 0, Math.sin(t * 1.6) * 0.35 + (g === 'risa' ? Math.sin(k * 30) * 0.3 * env : 0), Math.sin(t * 1.1) * 0.1)

  // cara
  // forma de la boca según la vocal que suena (a, e, i, o, m/reposo) y abertura según la energía
  const ab = Math.max(0, Math.min(1, e.boca ?? 0))
  const f = FORMAS[e.forma] ?? FORMAS.a
  const objX = (PUNTOS.anchoBoca / 2) * f.ancho * (0.85 + ab * 0.2)
  const objY = 0.0001 + ab * 0.036 * f.alto
  z.formaX = (z.formaX ?? objX) + (objX - (z.formaX ?? objX)) * 0.45
  z.formaY = (z.formaY ?? objY) + (objY - (z.formaY ?? objY)) * 0.5
  z.boca.visible = z.formaY > 0.0015
  z.boca.scale.y = z.formaY
  z.boca.scale.x = z.formaX
  z.malla.morphTargetInfluences[0] = cejas
  z.malla.morphTargetInfluences[1] = ab * Math.min(1, f.alto + 0.2)
  const p = Math.max(0, Math.min(1, e.parpadeo ?? 0))
  for (const tapa of z.parpados) {
    tapa.visible = p > 0.03
    tapa.scale.y = 0.0001 + p * PUNTOS.radioOjo * 2.1
  }
}
