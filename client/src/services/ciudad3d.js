// «ZUMI: Ciudad Segura» — el juego. Un mundo abierto en 3D (three.js): ZUMI recorre una ciudad de Chile a pie o
// en bicicleta y cumple misiones de emergencia de verdad: armar la mochila, protegerse en un sismo, reunir a los
// vecinos, evacuar a zona alta (tsunami, crecida o lahar, según la ciudad) y alejarse del humo de un incendio.
// Después queda la ciudad libre, con minijuegos (carrera, mascotas, temporal) y misiones expertas (corte de
// luz, ola de calor y brigada de primeros auxilios).
// Este archivo es el motor (sin React): mueve a ZUMI, lleva las misiones y avisa a la pantalla por `onEvento`.
// Cómo se ve cada ciudad está en la carpeta juego/ (ciudades, cielo, texturas, ambiente y figuras).
import * as THREE from 'three'
import { cargarZumi3D, vestirZumi3D } from './zumi3d'
import { ALTO_VEREDA, crearAmbiente, crearLotes, crearNube } from './juego/ambiente'
import { ciudadDe, evacuacionDe } from './juego/ciudades'
import { crearBici, crearMochila, crearVehiculo, figura, matFigura, pintada } from './juego/figuras'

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

export const MINIJUEGOS = { 6: 'Carrera en bici', 7: 'Rescate de mascotas', 8: 'Temporal', 9: 'Corte de luz', 10: 'Ola de calor', 11: 'Brigada de primeros auxilios' }
/** Las expertas se abren al terminar las 5 misiones de la ciudad. */
export const EXPERTAS = [9, 10, 11]
const PORTALES = [
  { n: 6, x: -3.7, z: -9.2, color: 0x00d6c4, icono: '🚲', texto: 'Carrera' },
  { n: 7, x: 0, z: -9.2, color: 0xffb300, icono: '🐶', texto: 'Mascotas' },
  { n: 8, x: 3.7, z: -9.2, color: 0x4fa3ff, icono: '⛈️', texto: 'Temporal' },
]
// la carrera: aros por las calles, en orden
const ARCOS = [[14.5, 0], [14.5, -29], [29, -43.5], [43.5, -29], [58, -14.5], [72.5, 0], [58, 14.5], [43.5, 29], [29, 43.5], [0, 43.5], [-29, 43.5], [-43.5, 29], [-43.5, 0], [-29, -14.5], [0, -14.5]]
const MASCOTAS = [
  { nombre: 'Pelusa', tipo: 'gato', color: 0xf0a04b, x: -43.5, z: -8 },
  { nombre: 'Canela', tipo: 'perro', color: 0xb5713c, x: 14.5, z: -50 },
  { nombre: 'Copito', tipo: 'gato', color: 0xf4f4f4, x: 50, z: -14.5 },
  { nombre: 'Bruno', tipo: 'perro', color: 0x4a3a30, x: 43.5, z: 36 },
  { nombre: 'Motita', tipo: 'perro', color: 0xe8d3a8, x: -22, z: 43.5 },
]
// el temporal: casas por avisar, cruces inundados y cables caídos
const CASAS = [[29, -47.6], [47.6, 0], [29, 47.6], [-29, 39.4], [-47.6, -29]]
const POZAS = [[14.5, -14.5], [43.5, 14.5], [14.5, 43.5], [-43.5, 14.5], [-14.5, -43.5], [43.5, -43.5]]
const CABLES = [[0, 14.5], [29, -14.5], [-14.5, 0], [0, 43.5], [-43.5, -14.5]]
const R_POZA = 5.2
// a quién se visita en las misiones expertas (siempre en la vereda, junto a una casa)
const PUERTAS = [[39.7, -25], [-39.7, 33], [5, -47.3], [62, 18.3], [-62, -18.3]]
const PUERTAS_CALOR = [[33, 47.3], [-18.3, 62], [-47.3, 5], [68.7, -25], [-33, -39.7]]
const PUERTAS_BRIGADA = [[24.5, 39.7], [-18.3, -33], [47.3, -5], [-53, 18.3], [5, 68.7]]
const PILAS = [[18.3, 24], [-24, -10.7], [53, -39.7], [-39.7, 5]]
const A_VISITAR = ['la señora Elena, que usa oxígeno', 'don Manuel, que vive solo', 'la familia de la guagua', 'la señora Carmen, que usa silla de ruedas', 'don Hugo, que tiene 85 años']
const CON_CALOR = ['el cartero', 'la señora del quiosco', 'don Raúl, el jardinero', 'la Camila, que viene corriendo', 'el maestro de la construcción']
// primeros auxilios básicos: la respuesta correcta es siempre la primera (la pantalla las desordena)
const CASOS = [
  { quien: 'Don Luis', que: 'se quemó la mano con agua hirviendo.', op: ['Poner la mano bajo agua corriente fresca, unos 20 minutos', 'Ponerle mantequilla o pasta de dientes', 'Ponerle hielo directo en la piel'], porque: 'Agua corriente fresca, sin hielo ni cremas caseras. Si la quemadura es grande o está en la cara, llama al 131.' },
  { quien: 'La señora Rosa', que: 'se hizo un corte profundo y sangra mucho.', op: ['Apretar firme con un paño limpio, sin soltar', 'Sacar el paño a cada rato para mirar', 'Dejar la herida al aire para que se seque'], porque: 'Presión firme y constante con algo limpio. Si se empapa, pon otro encima sin sacar el primero, y llama al 131.' },
  { quien: 'La Antonia', que: 'se desmayó. No responde, pero respira.', op: ['Ponerla de lado y llamar al 131', 'Darle agua para que reaccione', 'Pararla y hacerla caminar'], porque: 'De lado respira mejor y no se ahoga. Nunca le des nada de beber a alguien que no responde.' },
  { quien: 'Pedro', que: 'se cayó. Le duele mucho la pierna y no puede moverla.', op: ['No moverle la pierna y llamar al 131', 'Enderezarle la pierna de un tirón', 'Pedirle que camine para ver si puede'], porque: 'Si puede ser una fractura, no se mueve: abrígalo, acompáñalo y espera a la ambulancia.' },
  { quien: 'Un caballero', que: 'no responde y no respira.', op: ['Llamar al 131 y empezar a comprimir fuerte el centro del pecho', 'Esperar a ver si despierta solo', 'Echarle agua en la cara'], porque: 'Llama al 131 y comprime fuerte y rápido el centro del pecho, sin parar, hasta que llegue ayuda.' },
]

{
  const q = THREE.ShaderChunk
  const ini = '#if defined( SHADOWMAP_TYPE_PCF )'
  const fin = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'
  const a = q.shadowmap_pars_fragment.indexOf(ini)
  const b = q.shadowmap_pars_fragment.indexOf(fin)
  if (a > 0 && b > a)
    q.shadowmap_pars_fragment = `${q.shadowmap_pars_fragment.slice(0, a + ini.length)}
			vec2 paso = 1.0 / shadowMapSize;
			vec2 f = fract( shadowCoord.xy * shadowMapSize - 0.5 );
			vec2 uv = shadowCoord.xy - f * paso;
			shadow = mix(
				mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( paso.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, paso.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + paso, shadowCoord.z ), f.x ),
				f.y );
		${q.shadowmap_pars_fragment.slice(b)}`
}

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

/** ZUMI en bloques: panda rojo con su chaqueta. Devuelve el grupo y las piezas que se animan. */
function crearZumi() {
  const g = new THREE.Group()
  const mat = (color) => new THREE.MeshStandardMaterial({ color })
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
  const mochila = crearMochila()
  mochila.position.set(0, 1.02, -0.42)
  g.add(mochila)
  mochila.visible = false
  return { g, cuerpo, cabeza, brazos, piernas, cola, mochila }
}

const PIELES = [0xf1c9a5, 0xe0ac82, 0xc98d63, 0xf6d7bb]
const PELOS = [0x2b1d14, 0x5a3a22, 0x8a8a8a, 0x1c1c1f, 0xa8652e]
let nVecino = 0
/** Una persona: cabeza con pelo y cara, polera, pantalón, y brazos y piernas que se mueven. */
function crearVecino(color) {
  const k = nVecino++
  const piel = PIELES[k % PIELES.length]
  const pelo = PELOS[(k * 3 + 1) % PELOS.length]
  const pantalon = [0x34495e, 0x4b3f35, 0x2f4f4f, 0x5b4b6b][k % 4]
  const mat = matFigura()
  const g = new THREE.Group()
  const largo = k % 2 === 0 // pelo largo o corto
  const cuerpo = figura([
    pintada(new THREE.CapsuleGeometry(0.27, 0.36, 4, 10), color, 0, 1.08, 0),
    pintada(new THREE.CylinderGeometry(0.25, 0.24, 0.22, 10), pantalon, 0, 0.78, 0),
    pintada(new THREE.SphereGeometry(0.29, 14, 12), piel, 0, 1.76, 0),
    pintada(new THREE.SphereGeometry(0.315, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), pelo, 0, 1.8, -0.035, -0.32),
    ...(largo ? [pintada(new THREE.CapsuleGeometry(0.2, 0.22, 3, 8), pelo, 0, 1.6, -0.17)] : []),
    pintada(new THREE.SphereGeometry(0.036, 6, 6), 0x1a1a1a, -0.1, 1.78, 0.272),
    pintada(new THREE.SphereGeometry(0.036, 6, 6), 0x1a1a1a, 0.1, 1.78, 0.272),
    pintada(new THREE.BoxGeometry(0.11, 0.022, 0.02), 0x9c4a3c, 0, 1.65, 0.268),
  ], mat)
  g.add(cuerpo)
  const miembro = (partes, x, y) => {
    const m = figura(partes, mat)
    m.position.set(x, y, 0)
    g.add(m)
    return m
  }
  const brazos = [-1, 1].map((l) => miembro([pintada(new THREE.CapsuleGeometry(0.085, 0.34, 3, 6), color, 0, -0.2, 0), pintada(new THREE.SphereGeometry(0.09, 8, 6), piel, 0, -0.46, 0)], l * 0.34, 1.32))
  const piernas = [-1, 1].map((l) => miembro([pintada(new THREE.CapsuleGeometry(0.105, 0.42, 3, 6), pantalon, 0, -0.3, 0), pintada(new THREE.BoxGeometry(0.17, 0.12, 0.3), 0x2a2a2e, 0, -0.64, 0.05)], l * 0.13, 0.7))
  g.userData = { brazos, piernas, fase: k * 1.7 }
  return g
}
/** Mueve brazos y piernas. `anda` de 0 (quieto) a 1; `cubre`: manos a la cabeza (sismo). */
function caminar(g, t, anda, cubre = false) {
  const { brazos, piernas, fase } = g.userData
  const s = Math.sin(t + fase) * 0.75 * anda
  piernas[0].rotation.x = s
  piernas[1].rotation.x = -s
  brazos[0].rotation.x = cubre ? -2.7 : -s
  brazos[1].rotation.x = cubre ? -2.7 : s
  brazos[0].rotation.z = cubre ? 0.35 : -0.1
  brazos[1].rotation.z = cubre ? -0.35 : 0.1
}

/** Un perro o un gato: cuerpo de una malla y la cola aparte, que se mueve. */
function crearMascota(tipo, color) {
  const mat = matFigura()
  const g = new THREE.Group()
  const gato = tipo === 'gato'
  const claro = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45).getHex()
  const pata = (x, z) => pintada(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 7), color, x, 0.17, z)
  const oreja = (l) => gato
    ? pintada(new THREE.ConeGeometry(0.09, 0.18, 5), color, l * 0.13, 0.98, 0.42)
    : pintada(new THREE.SphereGeometry(0.1, 8, 6).scale(0.6, 1.5, 0.8), new THREE.Color(color).multiplyScalar(0.6).getHex(), l * 0.23, 0.78, 0.42)
  g.add(figura([
    pintada(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10), color, 0, 0.47, 0, Math.PI / 2),
    pintada(new THREE.SphereGeometry(0.235, 12, 10), color, 0, 0.77, 0.45),
    pintada(new THREE.SphereGeometry(gato ? 0.1 : 0.125, 10, 8), claro, 0, 0.7, 0.64),
    pintada(new THREE.SphereGeometry(0.04, 6, 6), 0x1a1a1a, 0, 0.745, gato ? 0.735 : 0.76),
    pintada(new THREE.SphereGeometry(0.036, 6, 6), 0x1a1a1a, -0.09, 0.83, 0.655),
    pintada(new THREE.SphereGeometry(0.036, 6, 6), 0x1a1a1a, 0.09, 0.83, 0.655),
    pintada(new THREE.TorusGeometry(0.17, 0.03, 6, 14), 0xe53935, 0, 0.62, 0.34, 1.1),
    oreja(-1), oreja(1), pata(-0.12, 0.22), pata(0.12, 0.22), pata(-0.12, -0.24), pata(0.12, -0.24),
  ], mat))
  const cola = figura([pintada(new THREE.CapsuleGeometry(0.05, gato ? 0.42 : 0.28, 3, 6), color, 0, gato ? 0.24 : 0.17, 0)], mat)
  cola.position.set(0, 0.55, -0.4)
  cola.rotation.x = -0.6
  g.add(cola)
  g.userData = { cola }
  g.scale.setScalar(1.35)
  return g
}

/** Un cartel pintado (para los portales): emoji y nombre. */
function cartel(icono, texto, color) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 160
  const g = c.getContext('2d')
  g.fillStyle = '#14231b'
  g.beginPath()
  g.roundRect(4, 4, 248, 152, 26)
  g.fill()
  g.lineWidth = 8
  g.strokeStyle = '#' + new THREE.Color(color).getHexString()
  g.stroke()
  g.textAlign = 'center'
  g.font = '60px sans-serif'
  g.fillText(icono, 128, 76)
  g.fillStyle = '#fff'
  g.font = '900 42px Archivo, system-ui, sans-serif'
  g.fillText(texto, 128, 132)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.69), new THREE.MeshBasicMaterial({ map: t, transparent: true }))
}

/**
 * Crea el juego sobre un <canvas>. `guardado`: { mision, estrellas } de una partida anterior.
 * `onEvento(e)`: { tipo: 'mision'|'tiempo'|'progreso'|'decir'|'logro'|'cerca'|'fallo'|'guardar'|'temblor', … }.
 */
export function crearCiudad(canvas, { momento = 'dia', ciudad: idCiudad = 'linares', guardado = {}, onEvento = () => {}, modelo = null, look = null, fina = true, portada = false } = {}) {
  const noche = momento === 'noche'
  const ciudad = ciudadDe(idCiudad)
  const evac = evacuacionDe(ciudad)
  const orilla = ciudad.agua.tipo === 'mar' ? 'la costanera' : 'el lado del río'
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  // la nitidez con la que este teléfono anduvo bien la última vez (y un escalón más, por si ese día estaba ocupado)
  const NITIDEZ = [1.75, 1.4, 1.15, 1, 0.85]
  let nivel0 = 0
  try {
    nivel0 = Math.max(0, Math.min(3, Number(localStorage.getItem('ac:zumi:calidad') ?? (matchMedia('(pointer: coarse)').matches ? 1 : 0))))
  } catch {
    /* sin almacenamiento */
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, NITIDEZ[nivel0]))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  // sombra de borde suave con 4 lecturas en vez de 17: en un teléfono es la diferencia entre fluido y a tirones
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false // se redibuja cuadro por medio (en el bucle)
  const escena = new THREE.Scene()
  const camara = new THREE.PerspectiveCamera(58, 1, 0.3, 900)
  const cajas = []
  const bloques = manzanas()
  const lotes = crearLotes(ciudad, bloques)
  for (const l of lotes) cajas.push({ x0: l.x - l.a / 2, x1: l.x + l.a / 2, z0: l.z - l.a / 2, z1: l.z + l.a / 2 })
  const LINEAS = [-72.5, -43.5, -14.5, 14.5, 43.5, 72.5] // el eje de cada calle
  const amb = crearAmbiente({ renderer, escena, ciudad, momento, lotes, manzanas: bloques, altura, MUNDO, LINEAS, cajas, fina })
  const { sol } = amb
  const T = MUNDO.max - MUNDO.min
  // la vereda es un poco más alta que la calle
  const conVereda = new Set([...bloques, { x: 0, z: 0 }].map((m) => `${m.x},${m.z}`))
  const piso = (x, z) => {
    const h = altura(x, z)
    if (h > ALTO_VEREDA) return h
    const bx = Math.round(x / PASO) * PASO
    const bz = Math.round(z / PASO) * PASO
    return Math.abs(x - bx) < 11.3 && Math.abs(z - bz) < 11.3 && conVereda.has(`${bx},${bz}`) ? Math.max(h, ALTO_VEREDA) : h
  }
  // de noche, una luz tibia acompaña a ZUMI: siempre se le ve la cara y la ropa
  const farolito = noche ? new THREE.PointLight(0xffdca8, 14, 13, 1.7) : null
  if (farolito) escena.add(farolito)
  // la linterna del corte de luz
  const linterna = new THREE.SpotLight(0xfff0cf, 0, 46, 0.52, 0.55, 1.2)
  linterna.visible = false
  escena.add(linterna, linterna.target)

  const zona = (x, z, r, color) => {
    const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.7, r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }))
    o.position.set(x, piso(x, z) + 0.1, z)
    escena.add(o)
    return o
  }
  const aroPlaza = zona(MUNDO.plaza.x, MUNDO.plaza.z, MUNDO.plaza.r, 0x39d98a)
  const aroCerro = zona(MUNDO.cerro.x, MUNDO.cerro.z, MUNDO.cerro.r - 2, 0x39d98a)
  // letrero de punto de encuentro y de zona de evacuación (un poste con placa verde)
  const letrero = (x, z) => {
    const g = new THREE.Group()
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }))
    palo.position.y = 2
    const placa = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x1b9e5a, emissive: 0x0c4a2a }))
    placa.position.y = 3.7
    g.add(palo, placa)
    g.position.set(x, altura(x, z), z)
    escena.add(g)
  }
  letrero(-8.6, 1.5)
  letrero(MUNDO.cerro.x, MUNDO.cerro.z)

  // ---- La ciudad con vida: autos y gente que camina
  const ra = azar(515)
  const crearAuto = (tipo, color) => {
    const g = crearVehiculo(tipo, color, noche)
    escena.add(g)
    return g
  }
  const COLORES_AUTO = [0xb71c1c, 0xe8e8e6, 0x27508f, 0x9aa0a6, 0x1d1f22, 0xf0f0ee, 0x5a6b4a, 0xc2c5c8]
  const TIPOS_AUTO = ['auto', 'micro', 'suv', 'camioneta', 'colectivo', 'auto', 'suv', 'auto', 'colectivo', 'camioneta', 'micro']
  // cada uno recorre su calle ida y vuelta, por su pista (se maneja por la derecha)
  const autos = Array.from({ length: 11 }, (_, i) => ({
    m: crearAuto(TIPOS_AUTO[i], TIPOS_AUTO[i] === 'micro' ? new THREE.Color(ciudad.acento) : TIPOS_AUTO[i] === 'colectivo' ? 0x141517 : COLORES_AUTO[i % COLORES_AUTO.length]),
    radio: TIPOS_AUTO[i] === 'micro' ? 3 : 2,
    eje: i % 2 ? 'x' : 'z', linea: LINEAS[(i * 5 + (i >> 1)) % 6], sentido: i % 4 < 2 ? 1 : -1,
    s: (ra() * 2 - 1) * 70, tope: 7 + ra() * 3.5, vel: 0, lado: 2.1, bocina: 0,
  }))
  const gente = Array.from({ length: 14 }, (_, i) => {
    const m = crearVecino([0x6f5a9c, 0x3f8f86, 0xc2622a, 0x4d5b9a, 0xb03a5e, 0x2f7a6c, 0x6d4c41, 0x39458a, 0xd9c08a, 0x8a3b32, 0x44606f, 0xe0dccf, 0x7a8f4a, 0x2f3338][i])
    m.scale.setScalar(0.92)
    m.traverse((o) => o.isMesh && (o.castShadow = true))
    escena.add(m)
    return { m, eje: i % 2 ? 'z' : 'x', linea: LINEAS[(i * 2 + 1) % 6], sentido: i % 3 ? 1 : -1, s: (ra() * 2 - 1) * 70, tope: 1.2 + ra() * 0.6, vel: 0, lado: 3.95 }
  })
  /** Avanza por su calle; se devuelve al llegar al borde de la ciudad o a la falda del cerro. */
  const posDe = (o, s = o.s) => (o.eje === 'z' ? { x: o.linea - o.sentido * o.lado, z: s } : { x: s, z: o.linea + o.sentido * o.lado })
  function andar(o, vel, dt) {
    o.vel += (vel - o.vel) * Math.min(1, dt * 3)
    const sig = o.s + o.sentido * o.vel * dt
    const q = posDe(o, sig + o.sentido * 3)
    const fin = o.eje === 'z' ? 100 : sig > 0 ? 100 : 80
    if (Math.abs(sig) > fin || altura(q.x, q.z) > 0.4) o.sentido *= -1
    else o.s = sig
    const p = posDe(o)
    o.m.position.set(p.x, o.lado > 3 ? piso(p.x, p.z) : altura(p.x, p.z) + 0.03, p.z)
    o.m.rotation.y = o.eje === 'z' ? (o.sentido > 0 ? 0 : Math.PI) : (o.sentido > 0 ? Math.PI / 2 : -Math.PI / 2)
    return p
  }

  // ---- ZUMI, la bici, los vecinos, las cosas de la mochila y las estrellas
  const zumi = crearZumi()
  zumi.g.traverse((o) => o.isMesh && (o.castShadow = true))
  escena.add(zumi.g)
  // El ZUMI de verdad (el modelo 3D, con su ropa) reemplaza al de bloques apenas termina de cargar.
  // Si no carga (sin conexión, teléfono antiguo), se sigue jugando con el de bloques.
  const ALTO_ZUMI = 2.3
  if (modelo)
    cargarZumi3D(modelo)
      .then((z) => {
        if (muerto) return
        vestirZumi3D(z, look)
        z.raiz.scale.setScalar(ALTO_ZUMI)
        z.raiz.position.y = ALTO_ZUMI / 2
        z.raiz.traverse((o) => {
          if (!o.isMesh) return
          o.castShadow = true
          o.frustumCulled = false
          // con luz de cine el pelaje se iba al amarillo: se devuelve a su rojizo de panda rojo, sin tocar blancos ni negros
          o.material.onBeforeCompile = (q) => {
            q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              float mx = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b), mn = min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
              float sat = smoothstep(.35, .85, (mx - mn) / max(mx, .001)) * step(diffuseColor.b, diffuseColor.r);
              diffuseColor.rgb *= mix(vec3(1.), vec3(1., .5, .42), sat);`)
          }
          o.material.customProgramCacheKey = () => 'pelaje'
          o.material.needsUpdate = true
        })
        for (const hijo of zumi.g.children) if (hijo !== zumi.mochila) hijo.visible = false
        zumi.mochila.position.set(0, 0.98, -0.42)
        zumi.g.add(z.raiz)
        zumi.modelo = z
      })
      .catch(() => {})
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }))
  sombra.visible = false // con sombras de verdad no hace falta; vuelve si el teléfono no da para tanto
  escena.add(sombra)
  // la flecha chica que flota sobre la cabeza de ZUMI y apunta a donde hay que ir
  const flecha = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f }))
  escena.add(flecha)
  const bici = crearBici()
  bici.traverse((o) => o.isMesh && (o.castShadow = true))
  const biciPos = { x: 5.5, z: 0 }
  escena.add(bici)
  const marcador = (color) => {
    const g = new THREE.Group()
    const caja = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45 }))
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
    m.position.set(it.x, piso(it.x, it.z), it.z)
    return { ...it, m, listo: false }
  })
  const vecinos = VECINOS.map((v) => {
    const m = crearVecino(v.color)
    m.traverse((o) => o.isMesh && (o.castShadow = true))
    m.position.set(v.x, piso(v.x, v.z), v.z)
    const señal = marcador(0xffffff)
    señal.position.set(v.x, piso(v.x, v.z), v.z)
    escena.add(m)
    return { ...v, m, señal, sigue: false, a: 0 }
  })
  const estrellas = []
  const geoEstrella = new THREE.OctahedronGeometry(0.45)
  const matEstrella = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa000, emissiveIntensity: 0.6 })
  const re = azar(99)
  for (let i = 0; i < 24; i++) {
    // sobre las calles; una de cada cuatro queda alta: hay que saltar
    const k = Math.round((re() * 2 - 1) * N)
    const libre = (re() * 2 - 1) * (N * PASO + 8)
    const x = i % 2 ? k * PASO + PASO / 2 : libre
    const z = i % 2 ? libre : k * PASO + PASO / 2
    const alta = i % 4 === 0
    const m = new THREE.Mesh(geoEstrella, matEstrella)
    m.position.set(x, alta ? 3 : 1.1, z)
    m.visible = false
    escena.add(m)
    estrellas.push({ m, x, z, alta, lista: false })
  }
  // lo que avanza en la evacuación (mar, río o lahar): un frente de agua que se mueve de verdad, con su espuma
  const CORTES = [0, 0.15, 0.4, 0.8, 1.4, 2.3, 3.6, 6, 10, 17, 30, 60, 120, 220]
  const geoOla = new THREE.PlaneGeometry(1, 1, CORTES.length - 1, 120)
  {
    const q = geoOla.attributes.position
    const u = geoOla.attributes.uv
    for (let i = 0; i < q.count; i++) {
      const k = Math.round((q.getX(i) + 0.5) * (CORTES.length - 1))
      const d = CORTES[CORTES.length - 1 - k]
      const z = -q.getY(i) * 260
      q.setXYZ(i, -d, d === 0 ? -0.4 : 0.6 + 3.9 * (1 - Math.exp(-d * 1.15)) - Math.min(1.6, d * 0.03), z)
      u.setXY(i, d / 7, z / 7)
    }
    geoOla.computeVertexNormals()
  }
  const nOla = amb.normalAgua.clone()
  nOla.repeat.set(1, 1)
  const tOla = { value: 0 }
  const matOla = new THREE.MeshStandardMaterial({ color: ciudad.ola.color, roughness: ciudad.ola.nombre === 'lahar' ? 0.75 : 0.2, normalMap: nOla, normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide })
  matOla.onBeforeCompile = (q) => {
    q.uniforms.uT = tOla
    q.vertexShader = 'uniform float uT;\n' + q.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float al = smoothstep(-.4, 3., position.y);
      transformed.y += (sin(position.z*.31 + uT*2.1 + position.x*.24)*.42 + sin(position.z*.9 - uT*3.3)*.16)*al;
      transformed.x += (sin(position.z*.19 + uT*.9)*1.5 + sin(position.z*.63 - uT*1.7)*.5)*(.4 + al);`)
  }
  const ola = new THREE.Mesh(geoOla, matOla)
  ola.frustumCulled = false
  ola.visible = false
  escena.add(ola)
  const espuma = crearNube(130, { color: ciudad.ola.nombre === 'mar' ? 0xffffff : ciudad.ola.nombre === 'rio' ? 0xd8c7ac : 0x8d8278 })
  espuma.m.visible = false
  escena.add(espuma.m)

  // el incendio: humo que tapa algunas esquinas y el frente de fuego que baja desde los cerros del este
  const HUMO = [[43.5, 14.5], [43.5, -43.5], [14.5, 43.5], [14.5, -14.5], [-14.5, 14.5], [-14.5, -72.5], [-43.5, -14.5], [-43.5, 43.5], [43.5, 72.5]]
  const R_HUMO = 6.6
  const COSTA = -66 // al oeste de esta línea está la zona segura
  const alea = Array.from({ length: 220 }, () => [ra(), ra(), ra(), ra()])
  const humo = crearNube(HUMO.length * 13, { color: noche ? 0x3b332d : 0x77675a })
  const llamas = crearNube(220, { tipo: 'llama', color: 0xff4a06, suma: true })
  const humoFrente = crearNube(70, { color: noche ? 0x241d19 : 0x4a3d33 })
  const luzFuego = new THREE.PointLight(0xff7a2a, 0, 60, 1.4)
  for (const q of [humo, llamas, humoFrente]) {
    q.m.visible = false
    escena.add(q.m)
  }
  luzFuego.visible = false
  escena.add(luzFuego)
  const lineaCosta = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, T - 30), new THREE.MeshBasicMaterial({ color: 0x39d98a, transparent: true, opacity: 0.9 }))
  lineaCosta.position.set(COSTA, 0.1, 0)
  lineaCosta.visible = false
  escena.add(lineaCosta)
  letrero(-76.5, 5)

  // lo que cae de los edificios cuando tiembla (con su aviso rojo en el suelo)
  const matEscombro = new THREE.MeshStandardMaterial({ color: 0x9a8f86 })
  const matAviso = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.75, depthWrite: false })
  const escombros = Array.from({ length: 14 }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), matEscombro)
    m.castShadow = true
    const aro = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 20).rotateX(-Math.PI / 2), matAviso)
    m.visible = aro.visible = false
    escena.add(m, aro)
    return { m, aro, x: 0, z: 0, y: 0, vy: 0, activo: false }
  })
  /** El punto del contorno de un edificio (agrandado `m` metros) más cercano a (px, pz). */
  function bordeDe(l, px, pz, m) {
    const x0 = l.x - l.a / 2 - m, x1 = l.x + l.a / 2 + m, z0 = l.z - l.a / 2 - m, z1 = l.z + l.a / 2 + m
    let x = Math.min(x1, Math.max(x0, px))
    let z = Math.min(z1, Math.max(z0, pz))
    if (x > x0 && x < x1 && z > z0 && z < z1) {
      const d = [x - x0, x1 - x, z - z0, z1 - z]
      const k = d.indexOf(Math.min(...d))
      if (k === 0) x = x0
      else if (k === 1) x = x1
      else if (k === 2) z = z0
      else z = z1
    }
    return { x, z }
  }

  // chispas: al recoger algo, al caer un escombro, al cumplir una misión
  const NP = 120
  const pPos = new Float32Array(NP * 3).fill(-999)
  const pCol = new Float32Array(NP * 3)
  const pVel = new Float32Array(NP * 3)
  const pVida = new Float32Array(NP)
  const geoP = new THREE.BufferGeometry()
  geoP.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
  geoP.setAttribute('color', new THREE.BufferAttribute(pCol, 3))
  const puntos = new THREE.Points(geoP, new THREE.PointsMaterial({ size: 0.26, vertexColors: true, transparent: true, depthWrite: false }))
  puntos.frustumCulled = false
  escena.add(puntos)
  let pSig = 0
  const cTmp = new THREE.Color()
  function chispas(x, y, z, color, n = 16, fuerza = 5) {
    cTmp.set(color)
    for (let k = 0; k < n; k++) {
      const i = pSig++ % NP
      const a = Math.random() * Math.PI * 2
      const f = (0.4 + Math.random() * 0.6) * fuerza
      pPos.set([x, y, z], i * 3)
      pVel.set([Math.cos(a) * f, 2.5 + Math.random() * fuerza, Math.sin(a) * f], i * 3)
      pCol.set([cTmp.r, cTmp.g, cTmp.b], i * 3)
      pVida[i] = 0.6 + Math.random() * 0.5
    }
  }

  // ---- Los minijuegos: portales en la plaza, aros de la carrera, mascotas y temporal
  const portales = PORTALES.map((p) => {
    const g = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.45 })
    const arco = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.13, 8, 28, Math.PI), mat)
    arco.position.y = 1.5
    for (const l of [-1.25, 1.25]) {
      const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.5, 8), mat)
      pie.position.set(l, 0.75, 0)
      g.add(pie)
    }
    const velo = new THREE.Mesh(new THREE.CircleGeometry(1.2, 28), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }))
    velo.position.y = 1.5
    const letra = cartel(p.icono, p.texto, p.color)
    letra.position.set(0, 3.75, 0.05)
    g.add(arco, velo, letra)
    g.position.set(p.x, piso(p.x, p.z), p.z)
    escena.add(g)
    return { ...p, g, velo }
  })
  const geoAro = new THREE.TorusGeometry(2.7, 0.17, 8, 32)
  const aros = [0, 1].map((i) => {
    const m = new THREE.Mesh(geoAro, new THREE.MeshBasicMaterial({ color: i ? 0xffffff : 0xffd23f, transparent: true, opacity: i ? 0.35 : 1 }))
    m.visible = false
    escena.add(m)
    return m
  })
  const mascotas = MASCOTAS.map((q) => {
    const m = crearMascota(q.tipo, q.color)
    m.traverse((o) => o.isMesh && (o.castShadow = true))
    const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 22, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }))
    haz.position.y = 11
    haz.scale.setScalar(1 / 1.35)
    m.add(haz)
    m.visible = false
    escena.add(m)
    return { ...q, m, haz, px: q.x, pz: q.z, dir: 0, sigue: false, susto: 0, vel: 0 }
  })
  const casas = CASAS.map(([x, z]) => {
    const m = marcador(0x4fa3ff)
    m.position.set(x, 0, z)
    m.visible = false
    return { x, z, m, listo: false }
  })
  // las personas de las misiones expertas, y las llaves de agua de la ola de calor
  const personas = PUERTAS.map((_, i) => {
    const m = crearVecino([0x8d5a97, 0x4f6d8f, 0xb5563c, 0x3f7f5f, 0x7a6a4f][i])
    m.traverse((o) => o.isMesh && (o.castShadow = true))
    const señal = marcador(0xffffff)
    m.visible = señal.visible = false
    escena.add(m)
    return { m, señal, x: 0, z: 0, listo: false }
  })
  const pilas = PILAS.map(([x, z]) => {
    const m = marcador(0x35b6ff)
    m.position.set(x, piso(x, z), z)
    m.visible = false
    return { x, z, m, seca: 0 }
  })
  // la sombra de los árboles, marcada en el suelo cuando hace calor
  const frescos = new THREE.InstancedMesh(new THREE.CircleGeometry(2.5, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2fd3a5, transparent: true, opacity: 0.2, depthWrite: false }), amb.arboles.length)
  const mTmp = new THREE.Matrix4()
  amb.arboles.forEach((a, i) => frescos.setMatrixAt(i, mTmp.makeTranslation(a.x, ALTO_VEREDA + 0.05, a.z)))
  frescos.frustumCulled = false
  frescos.visible = false
  escena.add(frescos)
  const temporal = new THREE.Group()
  const matPoza = new THREE.MeshStandardMaterial({ color: 0x55636a, transparent: true, opacity: 0.86, depthWrite: false, roughness: 0.04, metalness: 0.2, normalMap: amb.normalAgua, normalScale: new THREE.Vector2(0.18, 0.18) })
  for (const [x, z] of POZAS) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(R_POZA, 28).rotateX(-Math.PI / 2), matPoza)
    m.position.set(x, 0.1, z)
    temporal.add(m)
  }
  const chispasCable = []
  for (const [x, z] of CABLES) {
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 6, 7), new THREE.MeshStandardMaterial({ color: 0x7a5a3c }))
    poste.position.set(x, 1.1, z + 0.8)
    poste.rotation.z = 1.15
    const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x - 2.6, 2.3, z + 0.8), new THREE.Vector3(x - 1.4, 0.7, z + 0.2), new THREE.Vector3(x, 0.12, z), new THREE.Vector3(x + 1.2, 0.12, z - 0.7), new THREE.Vector3(x + 1.9, 0.3, z - 0.2)]), 20, 0.06, 5), new THREE.MeshStandardMaterial({ color: 0x111114 }))
    const aviso = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc400, transparent: true, opacity: 0.85, depthWrite: false }))
    aviso.position.set(x, 0.12, z)
    temporal.add(poste, cable, aviso)
    chispasCable.push({ x: x + 1.9, z: z - 0.2, t: 0 })
  }
  temporal.visible = false
  escena.add(temporal)
  // la lluvia: rayitas en una caja que acompaña a la cámara
  const NL = 420
  const posLluvia = new Float32Array(NL * 6)
  for (let i = 0; i < NL; i++) {
    const x = (ra() - 0.5) * 34
    const yy = ra() * 20
    const z = (ra() - 0.5) * 34
    posLluvia.set([x, yy, z, x + 0.06, yy + 0.65, z], i * 6)
  }
  const geoLluvia = new THREE.BufferGeometry()
  geoLluvia.setAttribute('position', new THREE.BufferAttribute(posLluvia, 3))
  const lluvia = new THREE.LineSegments(geoLluvia, new THREE.LineBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0.5 }))
  lluvia.frustumCulled = false
  lluvia.visible = false
  escena.add(lluvia)
  const chocaEn = (x, z) => cajas.some((c) => x > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.5 && z < c.z1 + 0.5)

  // ---- Estado del juego
  const FINAL = 5 // la ciudad libre, después de las 5 misiones
  const E = {
    x: 0, z: 3, dir: Math.PI, vel: 0, yaw: Math.PI, t: 0, alto: 0, vy: 0,
    mando: { x: 0, y: 0 }, corre: false, enBici: false,
    mision: Math.min(FINAL, guardado.mision ?? 0), fase: 'inicio', tiempo: 0, limite: 0, reloj: 0,
    estrellas: 0, temblor: 0, olaX: MUNDO.mar - T / 2, aviso: 0, cercaDe: null, pausa: false,
    golpes: 0, aturdido: 0, tEscombro: 0, aire: 1, aireMin: 1, frente: 200, rumbo: -1, salto: true,
    medir: { t: 0, n: 0, nivel: nivel0, bien: 0, listo: false }, fov: 60,
    paso: 0, espera: 0, vuelve: 0, arco: 0, errores: 0, enPoza: false,
    piso: 0, pitch: 0.3, manual: 0, sigue: null, caso: null, avisoSed: 0,
  }
  const decir = (texto) => onEvento({ tipo: 'decir', texto })
  const mision = (titulo, sub) => onEvento({ tipo: 'mision', titulo, sub, n: E.mision })
  const progreso = (n, de) => onEvento({ tipo: 'progreso', n, de })
  const lejos = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz)
  /** Lleva a ZUMI a un punto (al empezar una misión lejos de su meta). La cámara salta con él. */
  function poner(x, z, dir) {
    E.x = x
    E.z = z
    E.vel = 0
    E.salto = true
    if (dir != null) E.dir = E.yaw = dir // queda mirando hacia donde hay que ir
    // los vecinos que lo acompañan llegan con él
    vecinos.forEach((v, i) => v.sigue && v.m.position.set(x + 0.6 * (i + 1), 0, z + 0.6))
    E.piso = piso(x, z)
  }
  /** A dónde hay que ir ahora (para el minimapa y la flecha). */
  function metas() {
    return E.mision === 0 ? items.filter((i) => !i.listo).map((i) => ({ x: i.x, z: i.z, c: '#' + i.color.toString(16).padStart(6, '0') }))
      : E.mision === 1 ? [{ x: 0, z: 0, c: '#39d98a' }]
      : E.mision === 2 ? (vecinos.some((v) => !v.sigue) ? vecinos.filter((v) => !v.sigue).map((v) => ({ x: v.x, z: v.z, c: '#ffffff' })) : [{ x: 0, z: 0, c: '#39d98a' }])
      : E.mision === 3 ? [{ x: MUNDO.cerro.x, z: MUNDO.cerro.z, c: '#39d98a' }]
      : E.mision === 4 ? [{ x: COSTA - 5, z: Math.max(-80, Math.min(80, E.z)), c: '#39d98a' }]
      : E.mision === 6 ? (ARCOS[E.arco] ? [{ x: ARCOS[E.arco][0], z: ARCOS[E.arco][1], c: '#ffd23f' }] : [])
      : E.mision === 7 ? (mascotas.some((q) => !q.sigue) ? mascotas.filter((q) => !q.sigue).map((q) => ({ x: q.m.position.x, z: q.m.position.z, c: '#ffb300' })) : [{ x: 0, z: 0, c: '#39d98a' }])
      : E.mision >= 9 ? personas.filter((q) => !q.listo).map((q) => ({ x: q.x, z: q.z, c: '#ffffff' }))
      : E.mision === 8 ? casas.filter((c) => !c.listo).map((c) => ({ x: c.x, z: c.z, c: '#7ab8ff' }))
      : estrellas.filter((s) => !s.lista).map((s) => ({ x: s.x, z: s.z, c: '#ffd23f' }))
  }

  function empezar(n) {
    if (n > FINAL && E.mision <= FINAL) E.vuelve = E.mision
    E.mision = n
    E.espera = 0
    E.errores = 0
    E.enPoza = false
    E.fase = 'jugando'
    E.tiempo = 0
    E.reloj = 0
    E.limite = 0
    E.temblor = 0
    E.golpes = 0
    E.aturdido = 0
    E.aire = E.aireMin = 1
    E.rumbo = -1
    ola.visible = false
    E.olaX = MUNDO.mar - T / 2
    onEvento({ tipo: 'tiempo', seg: null })
    onEvento({ tipo: 'aire', v: null })
    E.sigue = null
    if (n <= FINAL) onEvento({ tipo: 'guardar', mision: n })
    onEvento({ tipo: 'cuenta', n: null })
    items.forEach((i) => ((i.m.visible = n === 0 && !i.listo), n > 0 && (i.listo = true)))
    zumi.mochila.visible = n > 0
    vecinos.forEach((v, i) => {
      v.señal.visible = n === 2 && !v.sigue
      if (n !== 2) v.sigue = false
      // con tsunami o incendio ya evacuaron; después esperan en la plaza
      v.m.visible = n !== 3 && n !== 4 && n < 8
      if (n === FINAL) v.m.position.set([-6.5, 7.5, -8][i], 0, [5, 4, -3][i])
    })
    aroPlaza.visible = n === 1 || n === 2 || n === 7
    portales.forEach((q) => (q.g.visible = n === 0 || n === 2 || n === FINAL))
    aros.forEach((a) => (a.visible = n === 6))
    mascotas.forEach((q) => {
      Object.assign(q, { sigue: false, susto: 0, vel: 0 })
      q.m.position.set(q.px, piso(q.px, q.pz), q.pz)
      q.m.visible = q.haz.visible = n === 7
    })
    casas.forEach((c) => ((c.listo = false), (c.m.visible = n === 8)))
    temporal.visible = lluvia.visible = n === 8
    gente.forEach((q) => (q.m.visible = n !== 8 && n !== 9))
    aroCerro.visible = n === 3
    estrellas.forEach((s) => (s.m.visible = n === FINAL && !s.lista))
    escombros.forEach((e) => ((e.activo = false), (e.m.visible = e.aro.visible = false)))
    for (const q of [humo, llamas, humoFrente]) q.m.visible = n === 4
    espuma.m.visible = n === 3
    lineaCosta.visible = n === 4
    luzFuego.intensity = 0
    linterna.intensity = 0
    // una luz apagada igual se calcula en cada pixel: solo existen en su misión
    luzFuego.visible = n === 4
    linterna.visible = n === 9
    // cada emergencia trae su luz: humo anaranjado, temporal gris, noche sin faroles, sol de mediodía
    const riada = n === 3 && ciudad.ola.nombre !== 'mar'
    if (riada && ciudad.ola.nombre === 'rio') lluvia.visible = true
    amb.hora(n === 4 ? 'humo' : n === 8 || riada ? 'temporal' : n === 9 ? 'noche' : n === 10 ? 'dia' : momento, { apagon: n === 9 })
    for (const q of [humo, humoFrente, espuma]) q.niebla(escena.fog)
    // las personas que hay que visitar en las misiones expertas
    const puertas = n === 9 ? PUERTAS : n === 10 ? PUERTAS_CALOR : PUERTAS_BRIGADA
    personas.forEach((q, i) => {
      const [x, z] = puertas[i]
      Object.assign(q, { x, z, listo: false })
      q.m.visible = q.señal.visible = n >= 9
      const y = piso(x, z)
      q.m.position.set(x, y, z)
      q.m.rotation.set(0, i * 1.3, 0)
      q.m.scale.setScalar(1)
      q.señal.position.set(x, y + 1.5, z)
      if (n === 11 && (i === 2 || i === 4)) {
        // no responde: está en el suelo
        q.m.rotation.set(-Math.PI / 2, 0, i)
        q.m.position.y = y + 0.32
      }
    })
    pilas.forEach((q) => ((q.m.visible = n === 10), (q.seca = 0)))
    frescos.visible = n === 10
    if (n === 0) {
      mision('Arma tu mochila', 'Busca las 5 luces de colores por la ciudad')
      progreso(items.filter((i) => i.listo).length, items.length)
      decir('¡Bienvenido a mi ciudad! Antes de cualquier emergencia hay que tener la mochila lista. Busca las cinco luces de colores. Si quieres ir más rápido, súbete a la bici de la plaza.')
    } else if (n === 1) {
      // empieza entre edificios: hay que llegar a la plaza sin pasar pegado a las murallas
      if (lejos(E.x, E.z, 0, 0) < 48) poner(43.5, 43.5, -Math.PI / 2)
      mision('¡Está temblando!', 'Ve a la plaza por el medio de la calle')
      E.temblor = 1
      E.limite = 30
      progreso(null)
      onEvento({ tipo: 'temblor', activo: true })
      decir('¡Está temblando! Aléjate de las murallas: caen cosas de los edificios. Ve por el medio de la calle hasta la plaza, el círculo verde.')
    } else if (n === 2) {
      mision('Reúne a tus vecinos', 'Encuentra a 3 vecinos y llévalos al punto de encuentro')
      progreso(0, vecinos.length)
      decir('Ya pasó. Ahora busquemos a los vecinos, sigue las luces blancas, y llevémoslos al punto de encuentro de la plaza.')
    } else if (n === 3) {
      mision(evac.titulo, evac.sub)
      E.limite = 42
      ola.visible = true
      progreso(null)
      onEvento({ tipo: 'temblor', activo: true, sirena: true })
      decir(evac.decir)
    } else if (n === 4) {
      poner(72.5, 14.5, -Math.PI / 2)
      const seco = ciudad.id === 'antofagasta'
      mision(seco ? 'Incendio en las bodegas' : 'Incendio en los cerros', `Evacúa hacia ${orilla} sin meterte al humo`)
      E.limite = 75
      progreso(null)
      onEvento({ tipo: 'temblor', activo: true, sirena: true })
      onEvento({ tipo: 'aire', v: 1, rotulo: 'Aire' })
      decir(`¡Hay un incendio ${seco ? 'en las bodegas del este' : 'en los cerros'}! Lo más peligroso es el humo. Evacúa hacia ${orilla}, la línea verde, y rodea las esquinas con humo.`)
    } else if (n === 6) {
      poner(14.5, 14.5, Math.PI)
      E.enBici = true
      E.arco = 0
      E.espera = 3.4
      E.limite = 75
      ponerAros()
      mision('Carrera en bici', 'Pasa por todos los aros amarillos')
      progreso(0, ARCOS.length)
      decir('¡Carrera por la ciudad! Pasa por los aros amarillos lo más rápido que puedas. En la bici de verdad, siempre con casco.')
    } else if (n === 7) {
      E.limite = 170
      mision('Rescate de mascotas', 'Acércate caminando: si corres, se asustan')
      progreso(0, mascotas.length)
      decir('Después de un susto grande, las mascotas se esconden. Hay cinco perdidas. Acércate despacio, sin correr, y llévalas a la plaza.')
    } else if (n === 8) {
      E.limite = 150
      mision('Temporal', 'Avisa a 5 casas. Rodea el agua y los cables')
      progreso(0, casas.length)
      decir('Hay un temporal muy fuerte. Avisemos a cinco casas. No cruces calles inundadas y nunca te acerques a un cable caído.')
    } else if (n === 9) {
      E.limite = 170
      mision('Corte de luz', 'Visita a 5 personas. Cuida la batería de la linterna')
      progreso(0, personas.length)
      onEvento({ tipo: 'aire', v: 1, rotulo: 'Batería' })
      decir('Se cortó la luz en toda la ciudad. Hay vecinos que pueden necesitar ayuda. Usa la linterna, nunca velas, y ojo en los cruces: los semáforos están apagados.')
    } else if (n === 10) {
      E.limite = 190
      E.aire = 1
      mision('Ola de calor', 'Lleva agua a 5 personas. Descansa a la sombra')
      progreso(0, personas.length)
      onEvento({ tipo: 'aire', v: 1, rotulo: 'Frescura' })
      decir(`Hay ${ciudad.calor} grados a la sombra. Llevemos agua a cinco personas. Si te acaloras, descansa bajo un árbol o toma agua en las luces celestes.`)
    } else if (n === 11) {
      E.limite = 0
      mision('Brigada de primeros auxilios', 'Ayuda a 5 personas: elige bien qué hacer')
      progreso(0, personas.length)
      decir('Hoy somos brigada. Cinco personas necesitan ayuda. Acércate a cada una y elige qué hacer. Si es grave, siempre se llama al 131.')
    } else {
      mision('Ciudad segura', 'Recorre la ciudad y junta las estrellas. Las altas se alcanzan saltando')
      progreso(E.estrellas, estrellas.length)
      decir('La ciudad es tuya: junta las estrellas, o entra a un portal de la plaza para jugar una carrera, rescatar mascotas o enfrentar un temporal.')
    }
  }
  /** El aro que toca ahora y, más tenue, el que viene. Quedan de frente a quien llega. */
  function ponerAros() {
    aros.forEach((m, i) => {
      const a = ARCOS[E.arco + i]
      m.visible = Boolean(a)
      if (!a) return
      const de = ARCOS[E.arco + i - 1] ?? [14.5, 14.5]
      m.position.set(a[0], 2.5, a[1])
      m.rotation.y = Math.atan2(a[0] - de[0], a[1] - de[1])
    })
  }
  /** Misión cumplida. `medallas`: 1 a 3 según qué tan bien lo hiciste (suman puntos). */
  function lograr(xp, texto, medallas = 1, seg = null) {
    const total = xp + (medallas - 1) * 10
    onEvento({ tipo: 'logro', xp: total, texto, mision: E.mision, medallas, seg })
    onEvento({ tipo: 'temblor', activo: false })
    onEvento({ tipo: 'aire', v: null })
    chispas(E.x, altura(E.x, E.z) + 2, E.z, 0xffd23f, 40, 7)
    chispas(E.x, altura(E.x, E.z) + 2, E.z, 0x39d98a, 30, 6)
    E.fase = 'pausa'
    E.temblor = 0
    const mini = E.mision > FINAL
    const sig = mini ? E.vuelve : Math.min(FINAL, E.mision + 1)
    E.sigue = () => {
      if (mini) {
        // de vuelta a la plaza, con la bici estacionada
        E.enBici = false
        biciPos.x = 5.5
        biciPos.z = 0
        poner(0, 3, Math.PI)
      }
      empezar(sig)
    }
  }
  function fallar(texto) {
    E.fase = 'pausa'
    onEvento({ tipo: 'fallo', texto })
    onEvento({ tipo: 'temblor', activo: false })
    E.sigue = () => {
      poner(0, 3, Math.PI)
      empezar(E.mision)
    }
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
  const qTmp = new THREE.Quaternion()
  const eTmp = new THREE.Euler()
  function cuadro(ahora) {
    raf = requestAnimationFrame(cuadro)
    const real = (ahora - antes) / 1000
    const dt = Math.min(0.05, real)
    antes = ahora
    if (E.pausa) return
    E.t += dt
    // si el teléfono no da 40 cuadros por segundo se alivia de a poco: resolución y luego sombras
    // (los tirones sueltos, al cargar o al volver a la pantalla, no cuentan)
    if (!E.medir.listo && E.t > 4 && real < 0.2) {
      E.medir.t += real
      E.medir.n += 1
      if (E.medir.t > 2.5) {
        const fps = E.medir.n / E.medir.t
        E.medir.t = E.medir.n = 0
        if (fps < 38 && E.medir.nivel < 4) calidad(E.medir.nivel + 1)
        else if ((E.medir.bien += 1) > 8) {
          E.medir.listo = true // va bien: no se mide más
          try {
            localStorage.setItem('ac:zumi:calidad', Math.max(0, E.medir.nivel - 1))
          } catch {
            /* sin almacenamiento */
          }
        }
      }
    }

    // mando → dirección en el mundo (relativa a la cámara)
    const emergencia = E.fase === 'jugando' && (E.mision === 1 || E.mision === 3 || E.mision === 4)
    if (E.aturdido > 0) E.aturdido -= dt
    const fuerza = Math.min(1, Math.hypot(E.mando.x, E.mando.y))
    if (E.espera > 0) {
      // 3, 2, 1… la carrera todavía no parte
      const antes3 = Math.ceil(E.espera)
      E.espera -= dt
      const n = Math.ceil(E.espera)
      if (n !== antes3 || antes3 === 4) onEvento({ tipo: 'cuenta', n: Math.min(3, Math.max(0, n)) })
    }
    const max = (E.enBici ? 17 : E.corre ? 10.5 : 6.5) * (E.enPoza ? 0.38 : 1)
    const objetivo = E.fase !== 'jugando' || E.aturdido > 0 || E.espera > 0 ? 0 : fuerza * max
    E.vel += (objetivo - E.vel) * Math.min(1, dt * (objetivo > E.vel ? 5 : 8))
    if (fuerza > 0.08 && E.fase === 'jugando') {
      const a = Math.atan2(E.mando.x, E.mando.y) + E.yaw
      let d = a - E.dir
      d = Math.atan2(Math.sin(d), Math.cos(d))
      E.dir += d * Math.min(1, dt * (E.enBici ? 4.5 : 9))
    }
    if (E.vel > 0.05) mover(Math.sin(E.dir) * E.vel * dt, Math.cos(E.dir) * E.vel * dt)
    // salto
    if (E.alto > 0 || E.vy > 0) {
      E.vy -= 21 * dt
      E.alto += E.vy * dt
      if (E.alto <= 0) {
        E.alto = 0
        E.vy = 0
      }
    }

    // autos: andan por su pista, frenan si ZUMI se cruza y se detienen en una emergencia
    for (const a of autos) {
      const p0 = posDe(a)
      const delante = ((a.eje === 'z' ? E.z - p0.z : E.x - p0.x) * a.sentido)
      const alLado = Math.abs(a.eje === 'z' ? E.x - p0.x : E.z - p0.z)
      const frena = delante > 0 && delante < 9 && alLado < 2.7
      if (frena && a.vel > 3 && E.t - a.bocina > 5) {
        a.bocina = E.t
        onEvento({ tipo: 'bocina' })
      }
      const p = andar(a, emergencia || frena ? 0 : a.tope, dt)
      // no se puede atravesar un auto
      const d = lejos(E.x, E.z, p.x, p.z)
      if (d < a.radio && E.alto < 1.2) {
        const k = (a.radio - d) / (d || 1)
        mover((E.x - p.x) * k, (E.z - p.z) * k)
      }
    }
    // la gente: pasea; si tiembla se agacha y se cubre; con tsunami o incendio, corre
    for (const g of gente) {
      const agachada = emergencia && E.mision === 1
      const p = andar(g, agachada ? 0 : emergencia ? 6 : g.tope, dt)
      caminar(g.m, E.t * (emergencia ? 13 : 7), Math.min(1, g.vel / 1.1), agachada)
      g.m.scale.y = 0.92 * (agachada ? 0.62 : 1)
      g.m.position.y = piso(p.x, p.z) + Math.abs(Math.sin(E.t * (emergencia ? 14 : 8) + g.s)) * 0.07 * (g.vel > 0.3 ? 1 : 0)
    }
    // sube a la vereda sin saltito
    E.piso += (piso(E.x, E.z) - E.piso) * Math.min(1, dt * 14)
    const y = E.piso

    // ZUMI
    if (!E.enBici) E.paso += dt * (4 + E.vel * 1.05) // la zancada se acumula: al cambiar de velocidad no salta
    const paso = E.paso
    const anda = Math.min(1, E.vel / 6)
    const enAire = E.alto > 0.05
    zumi.g.position.set(E.x, y + E.alto + (E.enBici ? 0.45 : enAire ? 0 : Math.abs(Math.sin(paso)) * 0.08 * anda), E.z)
    zumi.g.rotation.y = E.dir
    zumi.g.rotation.z = E.aturdido > 0 ? Math.sin(E.t * 30) * 0.12 : 0
    zumi.piernas[0].rotation.x = E.enBici ? -1.1 : enAire ? -0.7 : Math.sin(paso) * 0.9 * anda
    zumi.piernas[1].rotation.x = E.enBici ? -1.1 : enAire ? 0.5 : -Math.sin(paso) * 0.9 * anda
    zumi.brazos[0].rotation.x = E.enBici ? -1.2 : enAire ? -2.6 : -Math.sin(paso) * 0.8 * anda
    zumi.brazos[1].rotation.x = E.enBici ? -1.2 : enAire ? -2.6 : Math.sin(paso) * 0.8 * anda
    zumi.cola.rotation.x = -0.5 + Math.sin(E.t * 3) * 0.12 + (enAire ? 0.5 : 0)
    zumi.cabeza.rotation.z = Math.sin(E.t * 1.7) * 0.04
    if (zumi.modelo) {
      // camina de verdad: da pasos con las piernas, balancea el cuerpo y mueve los brazos y la cola
      const { huesos, reposo } = zumi.modelo
      const pon = (n, x, yy, z) => huesos[n].quaternion.copy(reposo[n]).multiply(qTmp.setFromEuler(eTmp.set(x, yy, z)))
      const vaiven = Math.sin(paso)
      zumi.modelo.raiz.rotation.z = E.enBici ? 0 : vaiven * 0.06 * anda
      zumi.modelo.raiz.rotation.x = E.enBici ? 0.12 : enAire ? -0.18 : 0.1 * anda * (E.corre ? 1.6 : 1)
      pon('espalda', 0, vaiven * 0.06 * anda, 0)
      pon('cabeza', enAire ? -0.2 : 0, -vaiven * 0.05 * anda, Math.sin(E.t * 1.7) * 0.04)
      pon('brazoBajo', E.enBici ? -0.9 : enAire ? -1.2 : vaiven * 0.7 * anda, 0, 0)
      pon('brazoLev', E.enBici ? -0.5 : -vaiven * 0.35 * anda, 0, 0)
      const zancada = Math.sin(paso) * (0.55 + (E.corre ? 0.25 : 0)) * anda
      const pedal = Math.sin(E.t * (3 + E.vel * 0.7)) * 0.3 * anda
      pon('piernaI', E.enBici ? -0.75 + pedal : enAire ? -0.55 : zancada, 0, 0)
      pon('piernaD', E.enBici ? -0.75 - pedal : enAire ? 0.4 : -zancada, 0, 0)
      pon('cola', 0, Math.sin(E.t * 3) * 0.22 + vaiven * 0.2 * anda, 0)
      pon('orejaI', 0, 0, Math.sin(E.t * 2.3) * 0.05)
      pon('orejaD', 0, 0, -Math.sin(E.t * 2.3) * 0.05)
    }
    sombra.position.set(E.x, y + 0.03, E.z)
    sombra.scale.setScalar(1 / (1 + E.alto * 0.5))
    if (E.enBici) {
      bici.position.set(E.x, y + E.alto, E.z)
      bici.rotation.y = E.dir
      biciPos.x = E.x
      biciPos.z = E.z
    } else bici.position.set(biciPos.x, piso(biciPos.x, biciPos.z), biciPos.z)
    if (farolito) farolito.position.set(E.x - Math.sin(E.yaw) * 3.2, y + 4.4, E.z - Math.cos(E.yaw) * 3.2)
    amb.cuadro(dt, E.t, E.x, E.z)

    // cámara: detrás de ZUMI, gira suave hacia donde va
    if (E.manual > 0) E.manual -= dt
    else if (E.vel > 1) {
      let d = E.dir - E.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      E.yaw += d * Math.min(1, dt * 1.6)
      E.pitch += (0.3 - E.pitch) * Math.min(1, dt * 1.2)
    }
    const tiembla = E.temblor ? (Math.sin(E.t * 47) + Math.sin(E.t * 31)) * 0.16 * E.temblor : 0
    if (E.fase === 'portada') {
      // la presentación: la cámara da la vuelta por la plaza y deja ver la ciudad
      const a = E.t * 0.07 + 0.35
      camara.position.set(Math.sin(a) * 17, 6.2 + Math.sin(E.t * 0.16) * 1.6, Math.cos(a) * 17)
      camara.lookAt(0, 5.6, -5)
      E.salto = true
    } else {
      // la cámara se acerca si quedaría dentro de un edificio (al doblar una esquina)
      const largo = E.enBici ? 10.4 : 8.2
      let lejosCam = largo
      for (; lejosCam > 2.6; lejosCam -= 0.7) {
        const cx = E.x - Math.sin(E.yaw) * lejosCam
        const cz = E.z - Math.cos(E.yaw) * lejosCam
        // ni la cámara ni la línea hasta ZUMI pueden quedar tapadas por un edificio
        const tapa = (f) => {
          const qx = E.x + (cx - E.x) * f
          const qz = E.z + (cz - E.z) * f
          return cajas.some((c) => c.x1 - c.x0 > 2 && qx > c.x0 - 0.5 && qx < c.x1 + 0.5 && qz > c.z0 - 0.5 && qz < c.z1 + 0.5)
        }
        if (!tapa(1) && !tapa(0.66) && !tapa(0.33)) break
      }
      const alto = 1.75 + Math.tan(E.pitch) * largo * (0.55 + 0.45 * (lejosCam / largo))
      v3.set(E.x - Math.sin(E.yaw) * lejosCam + tiembla, Math.max(y + 0.6, y + alto) + Math.abs(tiembla), E.z - Math.cos(E.yaw) * lejosCam)
      v3.y = Math.max(v3.y, altura(v3.x, v3.z) + 0.7)
      if (E.salto) {
        camara.position.copy(v3)
        E.salto = false
      } else camara.position.lerp(v3, Math.min(1, dt * (E.manual > 0 ? 12 : 6)))
      camara.lookAt(E.x, y + 1.85 + E.alto * 0.4, E.z)
    }
    // a toda velocidad la cámara abre el ángulo: se siente que vas rápido
    const fov = E.fov + Math.min(9, Math.max(0, E.vel - 7.5) * 0.95)
    if (Math.abs(fov - camara.fov) > 0.05) {
      camara.fov += (fov - camara.fov) * Math.min(1, dt * 4)
      camara.updateProjectionMatrix()
    }

    // luces que giran
    for (const it of items) if (it.m.visible) it.m.userData.caja.rotation.y = E.t * 2
    for (const v of vecinos) if (v.señal.visible) v.señal.userData.caja.rotation.y = E.t * 2
    for (const s of estrellas) if (s.m.visible) s.m.rotation.y = E.t * 2.4
    for (const q of personas) if (q.m.visible) {
      q.señal.visible = !q.listo
      q.señal.userData.caja.rotation.y = E.t * 2
      if (q.m.rotation.x === 0) caminar(q.m, E.t * 2, q.listo ? 0.25 : 0.1)
    }
    for (const q of pilas) if (q.m.visible) q.m.userData.caja.rotation.y = E.t * 2
    if (humo.m.visible) {
      humo.cuadro((i, t, o) => {
        const [x, z] = HUMO[i % HUMO.length]
        const [a, b, c, d] = alea[i]
        const f = (a + t * 0.07) % 1
        o.x = x + Math.sin(b * 6.28 + t * 0.2) * (2.2 + d * 3.4)
        o.z = z + Math.cos(b * 6.28 + t * 0.2) * (2.2 + d * 3.4)
        o.y = 0.8 + f * 9
        o.t = 5 + f * 6 + c * 2
        o.a = 0.62 * Math.sin(f * 3.14)
        o.g = c * 6 + t * 0.12
        o.c = c * 0.6
      }, E.t)
      llamas.cuadro((i, t, o) => {
        const [a, b, c, d] = alea[i]
        const f = (a + t * (0.9 + d * 0.7)) % 1
        // más llamas cerca de ZUMI, que es donde se ven
        const ancho = i % 3 ? 44 : 130
        const z = (((b * ancho - E.z) % ancho) + ancho) % ancho - ancho / 2 + E.z
        o.x = E.frente + c * 6 + Math.sin(z * 0.3) * 1.5
        o.z = z
        o.y = altura(o.x, o.z) + 1.6 + f * (3.5 + d * 6)
        o.t = (5.5 + d * 6.5) * (1 - f * 0.5)
        o.a = Math.sin(Math.min(1, f * 1.4) * 3.14) * 0.95
        o.g = (d - 0.5) * 0.5
        o.c = 1 - f
      }, E.t)
      humoFrente.cuadro((i, t, o) => {
        const [a, b, c, d] = alea[i + 100]
        const f = (a + t * 0.09) % 1
        o.x = E.frente + 4 + c * 14 - f * 10
        o.z = (((b * 170 - E.z) % 170) + 170) % 170 - 85 + E.z
        o.y = 5 + f * 34
        o.t = 13 + f * 20
        o.a = 0.6 * Math.sin(f * 3.14)
        o.g = c * 6 + t * 0.05
        o.c = d * 0.7
      }, E.t)
      luzFuego.position.set(E.frente - 3, 4, E.z)
      luzFuego.intensity = 150 + Math.sin(E.t * 13) * 32 + Math.sin(E.t * 21) * 22
    }
    if (ola.visible) {
      tOla.value = E.t
      nOla.offset.set(E.t * -0.35, E.t * 0.04)
      espuma.cuadro((i, t, o) => {
        const [a, b, c, d] = alea[i]
        const f = (a + t * (0.5 + c * 0.5)) % 1
        o.z = (((b * 110 - E.z) % 110) + 110) % 110 - 55 + E.z
        o.x = E.olaX + T / 2 + Math.sin(o.z * 0.19 + t * 0.9) * 1.5 + (f - 0.6) * 3.4
        o.y = 0.4 + Math.sin(f * 3.14) * (2 + d * 2.6)
        o.t = 1.5 + d * 2.6 + f
        o.a = 0.75 * Math.sin(f * 3.14)
        o.g = c * 6 + t
        o.c = 0.7
      }, E.t)
    }

    // la flecha: apunta a la meta más cercana y avisa cuántos metros faltan
    let meta = null
    let dMeta = Infinity
    if (E.fase === 'jugando')
      for (const m of metas()) {
        const d = lejos(E.x, E.z, m.x, m.z)
        if (d < dMeta) {
          dMeta = d
          meta = m
        }
      }
    flecha.visible = Boolean(meta) && dMeta > 5
    if (meta) {
      const am = Math.atan2(meta.x - E.x, meta.z - E.z)
      const lf = 0.5 + Math.sin(E.t * 5) * 0.18
      flecha.position.set(E.x + Math.sin(am) * lf, y + E.alto + 2.85, E.z + Math.cos(am) * lf)
      flecha.rotation.y = am
    }
    const rumbo = meta ? Math.round(dMeta / 5) * 5 : -1
    if (rumbo !== E.rumbo) {
      E.rumbo = rumbo
      onEvento({ tipo: 'rumbo', m: rumbo < 0 ? null : rumbo })
    }

    // chispas
    for (let i = 0; i < NP; i++) {
      if (pVida[i] <= 0) continue
      pVida[i] -= dt
      pVel[i * 3 + 1] -= 14 * dt
      pPos[i * 3] += pVel[i * 3] * dt
      pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt
      if (pVida[i] <= 0) pPos[i * 3 + 1] = -999
    }
    geoP.attributes.position.needsUpdate = true
    geoP.attributes.color.needsUpdate = true

    // ¿cerca de la bici?
    const portal = E.fase === 'jugando' && !E.enBici ? portales.find((q) => q.g.visible && lejos(E.x, E.z, q.x, q.z) < 2.2) : null
    E.portal = portal?.n ?? null
    const cerca = E.mision === 6 ? null : portal ? 'portal' + portal.n : !E.enBici && lejos(E.x, E.z, biciPos.x, biciPos.z) < 3.2 ? 'bici' : E.enBici ? 'bajar' : null
    for (const q of portales) if (q.g.visible) q.velo.material.opacity = 0.26 + Math.sin(E.t * 3 + q.x) * 0.1
    if (lluvia.visible) {
      lluvia.position.set(camara.position.x + Math.sin(E.yaw) * 12, y, camara.position.z + Math.cos(E.yaw) * 12)
      const arr = posLluvia
      const baja = dt * 26
      for (let i = 0; i < NL; i++) {
        let yy = arr[i * 6 + 1] - baja
        if (yy < 0) yy += 20
        arr[i * 6 + 1] = yy
        arr[i * 6 + 4] = yy + 0.65
      }
      geoLluvia.attributes.position.needsUpdate = true
      for (const c of chispasCable) {
        c.t -= dt
        if (c.t > 0) continue
        c.t = 0.25 + Math.random() * 0.7
        if (lejos(E.x, E.z, c.x, c.z) < 45) chispas(c.x, 0.4, c.z, 0xfff06a, 5, 3)
      }
    }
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
      caminar(v.m, E.t * 10, d > 2.3 ? 1 : 0)
      v.m.position.y = piso(v.m.position.x, v.m.position.z) + Math.abs(Math.sin(E.t * 9)) * 0.06 * (d > 2.3 ? 1 : 0)
      fx = v.m.position.x
      fz = v.m.position.z
    }

    // las mascotas: quietas esperan; si se asustan arrancan; rescatadas, siguen la fila
    if (E.mision === 7)
      for (const q of mascotas) {
        const pq = q.m.position
        let dx = 0
        let dz = 0
        if (q.sigue) {
          const d = lejos(pq.x, pq.z, fx, fz)
          if (d > 1.7) {
            const k = Math.min(1, ((d - 1.7) / d) * Math.min(1, dt * 7))
            dx = (fx - pq.x) * k
            dz = (fz - pq.z) * k
          }
          fx = pq.x
          fz = pq.z
        } else if (q.susto > 0) {
          q.susto -= dt
          const d = lejos(E.x, E.z, pq.x, pq.z) || 1
          dx = ((pq.x - E.x) / d) * 9 * dt
          dz = ((pq.z - E.z) / d) * 9 * dt
          if (chocaEn(pq.x + dx, pq.z)) dx = 0
          if (chocaEn(pq.x, pq.z + dz)) dz = 0
          if (Math.abs(pq.x + dx) > 88 || Math.abs(pq.z + dz) > 88) dx = dz = 0
        }
        const v = Math.hypot(dx, dz) / (dt || 1)
        pq.x += dx
        pq.z += dz
        if (v > 0.4) q.m.rotation.y = Math.atan2(dx, dz)
        pq.y = piso(pq.x, pq.z) + (v > 0.4 ? Math.abs(Math.sin(E.t * 15 + q.px)) * 0.16 : 0)
        q.m.userData.cola.rotation.z = Math.sin(E.t * (q.sigue ? 14 : 5)) * (q.sigue ? 0.6 : 0.2)
      }

    // los escombros caen siempre hasta el suelo, aunque la misión ya haya terminado
    for (const e of escombros) {
      if (!e.activo) continue
      e.vy -= 14 * dt
      e.y += e.vy * dt
      e.m.position.y = e.y
      e.m.rotation.x += dt * 3
      e.m.rotation.z += dt * 2
      e.aro.scale.setScalar(0.7 + 0.3 * Math.abs(Math.sin(E.t * 10)))
      if (e.y > 0.35) continue
      e.activo = false
      e.m.visible = e.aro.visible = false
      chispas(e.x, 0.4, e.z, 0xb9aea4, 10, 3.5)
      onEvento({ tipo: 'caida', cerca: lejos(E.x, E.z, e.x, e.z) < 14 })
      if (E.fase === 'jugando' && E.mision === 1 && E.alto < 1.5 && lejos(E.x, E.z, e.x, e.z) < 1.5) {
        E.golpes += 1
        E.aturdido = 0.9
        E.vel = 0
        E.tiempo += 3
        onEvento({ tipo: 'golpe' })
        if (E.golpes === 1) decir('¡Cuidado! Eso cayó de un edificio. Camina por el medio de la calle, lejos de las murallas.')
      }
    }

    // ---- Reglas de cada misión
    if (E.fase === 'jugando') {
      if (E.espera <= 0) E.reloj += dt
      if (E.limite && E.espera <= 0) {
        E.tiempo += dt
        const queda = Math.max(0, Math.ceil(E.limite - E.tiempo))
        if (queda !== E.aviso) {
          E.aviso = queda
          onEvento({ tipo: 'tiempo', seg: queda })
        }
      }
      const queda = E.limite - E.tiempo
      if (E.mision === 0) {
        for (const it of items) {
          if (it.listo || lejos(E.x, E.z, it.x, it.z) > 2) continue
          it.listo = true
          it.m.visible = false
          chispas(it.x, 1.5, it.z, it.color, 22, 5)
          const n = items.filter((i) => i.listo).length
          progreso(n, items.length)
          onEvento({ tipo: 'recoger', nombre: it.nombre })
          if (n === items.length) {
            zumi.mochila.visible = true
            lograr(60, '¡Mochila lista! Agua, linterna, botiquín, radio y comida.', E.reloj <= 80 ? 3 : E.reloj <= 130 ? 2 : 1)
          } else decir(`${it.nombre}, ¡a la mochila! Faltan ${items.length - n}.`)
        }
      } else if (E.mision === 1) {
        // cae material junto a las murallas cercanas: el aviso rojo marca dónde
        E.tEscombro -= dt
        if (E.tEscombro <= 0) {
          E.tEscombro = 0.32
          const cercanos = lotes.filter((l) => lejos(l.x, l.z, E.x, E.z) < 24)
          const libre = escombros.find((e) => !e.activo)
          if (cercanos.length && libre) {
            const l = cercanos[Math.floor(Math.random() * cercanos.length)]
            const p = bordeDe(l, E.x + (Math.random() - 0.5) * 9, E.z + (Math.random() - 0.5) * 9, 1.1)
            Object.assign(libre, { x: p.x, z: p.z, y: l.h, vy: 0, activo: true })
            libre.m.position.set(p.x, l.h, p.z)
            libre.aro.position.set(p.x, 0.09, p.z)
            libre.m.visible = libre.aro.visible = true
          }
        }
        const enPlaza = lejos(E.x, E.z, MUNDO.plaza.x, MUNDO.plaza.z) < MUNDO.plaza.r
        if (enPlaza && E.tiempo > 2)
          lograr(70, E.golpes ? '¡Llegaste! En un sismo: lugar abierto, lejos de edificios, postes y cables. La próxima, sin pegarte a las murallas.' : '¡Perfecto! En un sismo: lugar abierto, lejos de edificios, postes y cables.', E.golpes === 0 && queda >= 12 ? 3 : queda >= 5 ? 2 : 1)
        else if (E.tiempo > E.limite) fallar('Se acabó el tiempo. En un sismo, busca rápido un lugar abierto. ¡Otra vez!')
      } else if (E.mision === 2) {
        for (const v of vecinos) {
          if (v.sigue || lejos(E.x, E.z, v.m.position.x, v.m.position.z) > 2.6) continue
          v.sigue = true
          v.señal.visible = false
          chispas(v.m.position.x, 2, v.m.position.z, 0xffffff, 16, 4)
          const n = vecinos.filter((x) => x.sigue).length
          progreso(n, vecinos.length)
          onEvento({ tipo: 'recoger', nombre: v.nombre })
          decir(n < vecinos.length ? `Encontraste a ${v.nombre}. Te sigue. Faltan ${vecinos.length - n}.` : `Ya está ${v.nombre}. Están todos: ahora, a la plaza.`)
        }
        if (vecinos.every((v) => v.sigue && lejos(v.m.position.x, v.m.position.z, 0, 0) < MUNDO.plaza.r + 2) && lejos(E.x, E.z, 0, 0) < MUNDO.plaza.r)
          lograr(80, '¡Todos en el punto de encuentro! Así nadie queda solo en una emergencia.', E.reloj <= 70 ? 3 : E.reloj <= 110 ? 2 : 1)
      } else if (E.mision === 3) {
        // la ola avanza: lenta al principio, luego rápido
        const frente = MUNDO.mar + Math.pow(E.tiempo / E.limite, 1.6) * (MUNDO.cerro.x - 24 - MUNDO.mar)
        E.olaX = frente - T / 2
        ola.position.set(frente, 0, 0)
        if (y > MUNDO.cerro.alto - 1.2) lograr(100, evac.logro, queda >= 14 ? 3 : queda >= 6 ? 2 : 1)
        else if (E.x < frente + 1 && y < 5) fallar(evac.fallo)
      } else if (E.mision === 4) {
        // el fuego baja desde el este; en el humo se acaba el aire
        E.frente = 112 - (E.tiempo / E.limite) * 170
        if (Math.random() < dt * 14) chispas(E.frente, 1 + Math.random() * 6, E.z + (Math.random() - 0.5) * 50, Math.random() < 0.5 ? 0xff9a1a : 0xff4a1a, 2, 3)
        const enHumo = HUMO.some(([hx, hz]) => lejos(E.x, E.z, hx, hz) < R_HUMO)
        const aire = Math.max(0, Math.min(1, E.aire + dt * (enHumo ? -0.24 : 0.07)))
        if (Math.round(aire * 20) !== Math.round(E.aire * 20)) onEvento({ tipo: 'aire', v: aire, humo: enHumo, rotulo: 'Aire' })
        E.aire = aire
        E.aireMin = Math.min(E.aireMin, aire)
        if (E.x < COSTA) lograr(110, '¡A salvo! En un incendio: evacúa apenas te avisen, aléjate del humo y no vuelvas hasta que lo autoricen.', E.aireMin >= 0.6 && queda >= 22 ? 3 : E.aireMin >= 0.25 ? 2 : 1)
        else if (E.aire <= 0) fallar('Respiraste mucho humo. El humo es lo más peligroso de un incendio: rodéalo, no lo cruces. ¡Otra vez!')
        else if (E.x > E.frente - 1.5 || E.tiempo > E.limite) fallar('El fuego te alcanzó. No esperes a verlo cerca: evacúa apenas te avisen. ¡Otra vez!')
      } else if (E.mision === 6) {
        const a = ARCOS[E.arco]
        if (a && lejos(E.x, E.z, a[0], a[1]) < 3.4) {
          chispas(a[0], 2.5, a[1], 0xffd23f, 18, 6)
          E.arco += 1
          ponerAros()
          progreso(E.arco, ARCOS.length)
          onEvento({ tipo: 'estrella', n: E.arco, de: Infinity })
          if (E.arco === ARCOS.length) {
            const seg = Math.round(E.reloj * 10) / 10
            lograr(60, `¡Llegaste a la meta en ${String(seg).replace('.', ',')} segundos! En la calle de verdad: casco puesto, luces y ojo en los cruces.`, seg <= 32 ? 3 : seg <= 44 ? 2 : 1, seg)
          }
        } else if (E.tiempo > E.limite) fallar('Se acabó el tiempo. Mira la flecha y el mapa para tomar bien las curvas. ¡Otra vez!')
      } else if (E.mision === 7) {
        const ruido = E.enBici || E.vel > 7.2 // corriendo o en bici, se asustan
        for (const q of mascotas) {
          if (q.sigue) continue
          const pq = q.m.position
          const d = lejos(E.x, E.z, pq.x, pq.z)
          if (ruido && d < 8 && q.susto <= 0) {
            q.susto = 1.1
            E.errores += 1
            onEvento({ tipo: 'susto' })
            if (E.errores === 1) decir(`${q.nombre} se asustó. Baja la velocidad y acércate caminando.`)
          }
          if (d < 2.1 && !ruido) {
            q.sigue = true
            q.haz.visible = false
            chispas(pq.x, 1.2, pq.z, 0xffb300, 18, 4)
            const n = mascotas.filter((o) => o.sigue).length
            progreso(n, mascotas.length)
            onEvento({ tipo: 'recoger', nombre: q.nombre })
            decir(n < mascotas.length ? `¡Encontraste a ${q.nombre}! Faltan ${mascotas.length - n}.` : `¡Ya está ${q.nombre}! Están todas. Ahora, a la plaza.`)
          }
        }
        if (mascotas.every((q) => q.sigue && lejos(q.m.position.x, q.m.position.z, 0, 0) < MUNDO.plaza.r + 3) && lejos(E.x, E.z, 0, 0) < MUNDO.plaza.r)
          lograr(80, '¡Todas a salvo! Tu mascota también es parte del plan: ten su correa, su comida y una placa con tu teléfono.', E.reloj <= 90 && E.errores <= 1 ? 3 : E.reloj <= 125 ? 2 : 1)
        else if (E.tiempo > E.limite) fallar('Se hizo tarde y falta más de una mascota. Acércate caminando para que no se escapen. ¡Otra vez!')
      } else if (E.mision === 8) {
        const poza = E.alto < 0.4 && POZAS.some(([px, pz]) => lejos(E.x, E.z, px, pz) < R_POZA)
        if (poza && !E.enPoza) {
          E.errores += 1
          onEvento({ tipo: 'poza' })
          if (E.errores === 1) decir('¡Cuidado! El agua esconde hoyos y te puede arrastrar. Mejor busca otra calle.')
        }
        if (poza && E.vel > 1 && Math.random() < dt * 12) chispas(E.x, 0.2, E.z, 0xbfe0ff, 3, 2.5)
        E.enPoza = poza
        if (E.aturdido <= 0 && CABLES.some(([cx, cz]) => lejos(E.x, E.z, cx, cz) < 1.9)) {
          E.errores += 1
          E.tiempo += 6
          E.aturdido = 0.8
          chispas(E.x, 1.2, E.z, 0xfff06a, 24, 6)
          onEvento({ tipo: 'golpe' })
          decir('¡Un cable caído! Nunca lo toques ni te acerques: puede tener electricidad. Aléjate y avisa.')
          // sale por donde venía
          E.dir += Math.PI
          mover(Math.sin(E.dir) * 3.4, Math.cos(E.dir) * 3.4)
        }
        for (const c of casas) {
          if (c.listo || lejos(E.x, E.z, c.x, c.z) > 2.4) continue
          c.listo = true
          c.m.visible = false
          chispas(c.x, 1.6, c.z, 0x4fa3ff, 18, 5)
          const n = casas.filter((o) => o.listo).length
          progreso(n, casas.length)
          onEvento({ tipo: 'recoger', nombre: 'aviso' })
          if (n === casas.length) lograr(90, E.errores ? '¡Todos avisados! En un temporal: no cruces agua que corre y aléjate de los cables caídos.' : '¡Perfecto! Avisaste a todos sin cruzar el agua ni acercarte a un cable.', E.errores === 0 ? 3 : E.errores <= 2 ? 2 : 1)
          else decir(`¡Casa avisada! Faltan ${casas.length - n}.`)
        }
        if (E.fase === 'jugando' && E.tiempo > E.limite) fallar('Se acabó el tiempo. Mira el mapa: lo celeste está inundado y lo amarillo son cables. ¡Otra vez!')
      } else if (E.mision === 9) {
        // la linterna gasta batería; se recarga un poco en cada casa que visitas
        const v = Math.max(0, E.aire - dt / 62)
        if (Math.round(v * 40) !== Math.round(E.aire * 40)) onEvento({ tipo: 'aire', v, rotulo: 'Batería' })
        if (v < 0.25 && E.aire >= 0.25) decir('Queda poca batería. En casa, ten siempre pilas de repuesto.')
        E.aire = v
        E.aireMin = Math.min(E.aireMin, v)
        const pide = v > 0 ? (v < 0.2 && Math.sin(E.t * 30) > 0.6 ? 30 : 190) : 0
        linterna.intensity += (pide - linterna.intensity) * Math.min(1, dt * 12)
        linterna.position.set(E.x + Math.sin(E.dir) * 0.5, y + E.alto + 1.35, E.z + Math.cos(E.dir) * 0.5)
        linterna.target.position.set(E.x + Math.sin(E.dir) * 12, y + 0.7, E.z + Math.cos(E.dir) * 12)
        for (const [i, q] of personas.entries()) {
          if (q.listo || lejos(E.x, E.z, q.x, q.z) > 2.4) continue
          q.listo = true
          q.m.rotation.y = Math.atan2(E.x - q.x, E.z - q.z)
          E.aire = Math.min(1, E.aire + 0.34)
          chispas(q.x, 1.6, q.z, 0xffe08a, 18, 4)
          const n = personas.filter((o) => o.listo).length
          progreso(n, personas.length)
          onEvento({ tipo: 'recoger', nombre: A_VISITAR[i] })
          onEvento({ tipo: 'aire', v: E.aire, rotulo: 'Batería' })
          if (n === personas.length) lograr(120, '¡Todos acompañados! En un corte de luz: linterna y no velas, y ojo con quienes usan equipos médicos eléctricos.', E.aireMin > 0.2 && queda >= 45 ? 3 : queda >= 20 ? 2 : 1)
          else decir(`Visitaste a ${A_VISITAR[i]}. Faltan ${personas.length - n}.`)
        }
        if (E.fase === 'jugando' && E.tiempo > E.limite) fallar('Se hizo muy tarde. Mira el mapa y visita primero a quien esté más cerca. ¡Otra vez!')
      } else if (E.mision === 10) {
        const sombraCerca = amb.arboles.some((a) => lejos(E.x, E.z, a.x, a.z) < 2.6)
        const gasto = sombraCerca ? 0.2 : E.enBici || E.vel > 7.2 ? -0.05 : E.vel > 1 ? -0.032 : -0.02
        let v = Math.max(0, Math.min(1, E.aire + dt * gasto))
        for (const q of pilas) {
          if (q.seca > 0) {
            q.seca -= dt
            q.m.visible = q.seca <= 0
          } else if (lejos(E.x, E.z, q.x, q.z) < 2.2 && v < 0.96) {
            v = 1
            q.seca = 25
            q.m.visible = false
            chispas(q.x, 1.4, q.z, 0x6fd0ff, 26, 4)
            onEvento({ tipo: 'recoger', nombre: 'agua' })
          }
        }
        if (Math.round(v * 40) !== Math.round(E.aire * 40)) onEvento({ tipo: 'aire', v, rotulo: 'Frescura', humo: v < 0.25 && !sombraCerca })
        if (v < 0.35 && E.aire >= 0.35 && E.t - E.avisoSed > 12) {
          E.avisoSed = E.t
          decir('Tengo mucho calor. Busquemos la sombra de un árbol o agua fresca.')
        }
        E.aire = v
        E.aireMin = Math.min(E.aireMin, v)
        for (const [i, q] of personas.entries()) {
          if (q.listo || lejos(E.x, E.z, q.x, q.z) > 2.4) continue
          q.listo = true
          q.m.rotation.y = Math.atan2(E.x - q.x, E.z - q.z)
          chispas(q.x, 1.6, q.z, 0x6fd0ff, 22, 4)
          const n = personas.filter((o) => o.listo).length
          progreso(n, personas.length)
          onEvento({ tipo: 'recoger', nombre: CON_CALOR[i] })
          if (n === personas.length) lograr(120, '¡Todos hidratados! Con calor extremo: agua seguido, sombra al mediodía y nunca dejes a nadie dentro de un auto.', E.aireMin > 0.35 && queda >= 60 ? 3 : queda >= 25 ? 2 : 1)
          else decir(`¡Agua para ${CON_CALOR[i]}! Faltan ${personas.length - n}.`)
        }
        if (E.fase === 'jugando' && v <= 0) fallar('Te acaloraste demasiado. Con calor extremo hay que parar a la sombra y tomar agua antes de sentir sed. ¡Otra vez!')
        else if (E.fase === 'jugando' && E.tiempo > E.limite) fallar('Se acabó el tiempo. Planea el camino por la sombra y pasa por las luces celestes. ¡Otra vez!')
      } else if (E.mision === 11) {
        for (const [i, q] of personas.entries()) {
          if (q.listo || lejos(E.x, E.z, q.x, q.z) > 2.5) continue
          E.fase = 'pregunta'
          E.caso = i
          E.vel = 0
          onEvento({ tipo: 'pregunta', n: personas.filter((o) => o.listo).length + 1, de: personas.length, ...CASOS[i] })
          break
        }
      } else {
        for (const s of estrellas) {
          if (s.lista || lejos(E.x, E.z, s.x, s.z) > 1.8 || (s.alta && E.alto < 0.7)) continue
          s.lista = true
          s.m.visible = false
          E.estrellas += 1
          chispas(s.x, s.alta ? 3 : 1.2, s.z, 0xffd23f, 14, 4)
          progreso(E.estrellas, estrellas.length)
          onEvento({ tipo: 'estrella', n: E.estrellas, de: estrellas.length })
        }
      }
    }
    nCuadro += 1
    if (nCuadro % (E.medir.nivel >= 2 ? 3 : 2) === 0 || nCuadro < 4) renderer.shadowMap.needsUpdate = true
    renderer.render(escena, camara)
  }

  let nCuadro = 0
  function calidad(n) {
    E.medir.nivel = n
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, NITIDEZ[n]))
    amb.aliviar(n)
    nCuadro = 0
    sombra.visible = !sol.castShadow
    medir()
  }
  function medir() {
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    renderer.setSize(w, h, false)
    camara.aspect = w / h
    E.fov = camara.fov = w < h ? 66 : 56
    camara.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(medir)
  ro.observe(canvas)
  if (nivel0) calidad(nivel0)
  else medir()
  camara.position.set(0, 8, 18)
  const aPortada = () => {
    // detrás de la presentación, la ciudad ya está viva
    zumi.mochila.visible = false
    aroPlaza.visible = aroCerro.visible = false
    items.forEach((i) => (i.m.visible = false))
    vecinos.forEach((v) => (v.señal.visible = false))
    E.fase = 'portada'
  }
  if (portada) aPortada()
  else empezar(E.mision)
  raf = requestAnimationFrame(cuadro)

  return {
    /** Sale de la presentación y empieza la misión en la que quedó (o la que se pida). */
    jugar(n) {
      if (n == null) empezar(E.mision)
      else this.ir(n)
    },
    aPortada() {
      const m = E.mision > FINAL ? Math.min(FINAL, E.vuelve || 0) : E.mision
      empezar(FINAL) // apaga lo que estuviera pasando (ola, humo, reloj)
      E.mision = m
      E.sigue = null
      poner(0, 3, Math.PI)
      aPortada()
    },
    /** Después del cartel de victoria o de derrota: sigue con lo que toca. */
    seguir() {
      const f = E.sigue
      E.sigue = null
      f?.()
    },
    repetir() {
      this.ir(E.mision)
    },
    /** Brigada: la persona eligió qué hacer. Se aprende igual si se equivoca; solo baja la medalla. */
    responder(bien) {
      if (E.fase !== 'pregunta') return
      const q = personas[E.caso]
      q.listo = true
      E.fase = 'jugando'
      if (!bien) E.errores += 1
      chispas(q.x, 1.5, q.z, bien ? 0x39d98a : 0xffb300, 24, 4)
      if (E.caso === 2) q.m.rotation.set(-Math.PI / 2, Math.PI / 2, 2)
      const n = personas.filter((o) => o.listo).length
      progreso(n, personas.length)
      if (n === personas.length) lograr(130, E.errores ? '¡Brigada completa! Repite la misión para acertar en todo: saber primeros auxilios salva vidas.' : '¡Perfecto, brigadista! Acertaste en todo. Si es grave, siempre se llama al 131.', E.errores === 0 ? 3 : E.errores <= 2 ? 2 : 1)
    },
    /** Mirar alrededor con el dedo (o el mouse). */
    girar(dx, dy) {
      if (E.fase === 'portada') return
      E.yaw -= dx
      E.pitch = Math.max(-0.12, Math.min(0.95, E.pitch + dy))
      E.manual = 2.4
    },
    ciudad: ciudad.id,
    mando: (x, y) => ((E.mando.x = x), (E.mando.y = y)),
    correr: (si) => (E.corre = si),
    /** Sube o baja de la bici. */
    accion() {
      if (E.fase !== 'jugando' || E.mision === 6) return
      if (E.portal) return this.ir(E.portal)
      if (E.enBici) E.enBici = false
      else if (lejos(E.x, E.z, biciPos.x, biciPos.z) < 3.2) E.enBici = true
      else return
      onEvento({ tipo: 'bici', arriba: E.enBici })
    },
    saltar() {
      if (E.fase !== 'jugando' || E.aturdido > 0 || E.alto > 0) return
      E.vy = E.enBici ? 6.5 : 8
      E.alto = 0.01
      onEvento({ tipo: 'salto' })
    },
    pausar: (si) => ((E.pausa = si), (antes = performance.now())),
    /** Juega una misión (0 a 5) o un minijuego (6 a 8) desde el principio: para repetirla y mejorar las medallas. */
    ir(n) {
      if (E.mision > FINAL) E.mision = Math.min(FINAL, E.vuelve || 0)
      const m = MINIJUEGOS[n] ? n : Math.max(0, Math.min(FINAL, n))
      if (m === 0) items.forEach((i) => (i.listo = false))
      if (m <= 2) vecinos.forEach((v) => ((v.sigue = false), v.m.position.set(v.x, piso(v.x, v.z), v.z)))
      E.enBici = false
      biciPos.x = 5.5
      biciPos.z = 0
      poner(0, 3, Math.PI)
      empezar(m)
    },
    reiniciar() {
      estrellas.forEach((e) => (e.lista = false))
      E.estrellas = 0
      this.ir(0)
    },
    /** El color de la bici (se ganan más colores con medallas). */
    pintarBici: (color) => bici.userData.pintura.color.set(color),
    /** Solo para probar el juego (zumichile.com/app/?prueba): lleva a ZUMI a un punto. */
    _ir: (x, z) => ((E.x = x), (E.z = z)),
    _calidad: (n) => ((E.medir.listo = true), calidad(n)),
    _pasa: (seg) => (E.tiempo += seg),
    _sigue: () => (E.pausa = false),
    _rend: () => ({ llamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles, texturas: renderer.info.memory.textures }),
    _foto: (px, py, pz, lx, ly, lz) => ((E.pausa = true), camara.position.set(px, py, pz), camara.lookAt(lx, ly, lz), (renderer.shadowMap.needsUpdate = true), renderer.render(escena, camara)),
    _estado: () => ({ yaw: E.yaw, vel: E.vel, reloj: E.reloj, errores: E.errores, metas: metas(), mision: E.mision, fase: E.fase, x: E.x, z: E.z, y: altura(E.x, E.z), alto: E.alto, tiempo: E.tiempo, estrellas: E.estrellas, aire: E.aire, golpes: E.golpes, frente: E.frente, sombras: sol.castShadow, escombros: escombros.filter((e) => e.activo).length }),
    /** Para el minimapa: dónde está ZUMI y hacia dónde hay que ir. */
    mapa() {
      const juega = E.fase === 'jugando'
      return {
        x: E.x, z: E.z, dir: E.dir, metas: metas(), bici: E.enBici ? null : { ...biciPos },
        ola: E.mision === 3 && juega ? E.olaX + T / 2 : null,
        fuego: E.mision === 4 && juega ? E.frente : null,
        pilas: E.mision === 10 ? pilas.filter((q) => q.seca <= 0) : null, nivel: E.medir.nivel,
        humo: E.mision === 4 ? HUMO : null, radioHumo: R_HUMO, costa: E.mision === 4 ? COSTA : null,
        autos: autos.map((a) => posDe(a)),
        pozas: E.mision === 8 ? POZAS : null, radioPoza: R_POZA, cables: E.mision === 8 ? CABLES : null,
        portales: portales[0].g.visible ? PORTALES : null,
      }
    },
    destruir() {
      muerto = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      escena.background = escena.environment = null
      escena.traverse((o) => {
        o.geometry?.dispose?.()
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.map?.dispose?.(), m.normalMap?.dispose?.(), m.roughnessMap?.dispose?.(), m.emissiveMap?.dispose?.(), m.dispose?.()))
      })
      amb.soltar()
      renderer.dispose()
    },
  }
}
