// Cámara de documental sobre la maqueta fotorrealista de Google (Photorealistic 3D Tiles vía Cesium ion):
// la cámara llega volando y después rodea el lugar despacio, como un dron. Sin cubos ni dibujos: lo que se
// ve es Chile escaneado desde el aire.
import * as THREE from 'three'
import { TilesRenderer } from '3d-tiles-renderer'
import {
  CesiumIonAuthPlugin,
  GLTFExtensionsPlugin,
  TileCompressionPlugin,
  ReorientationPlugin,
  UnloadTilesPlugin,
} from '3d-tiles-renderer/plugins'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

const GOOGLE_3D = '2275207'
const D2R = Math.PI / 180

function cieloDegradado() {
  const c = document.createElement('canvas')
  c.width = 2
  c.height = 256
  const g = c.getContext('2d')
  const d = g.createLinearGradient(0, 0, 0, 256)
  d.addColorStop(0, '#3f78c4')
  d.addColorStop(0.55, '#8fbbe8')
  d.addColorStop(1, '#dbe9f5')
  g.fillStyle = d
  g.fillRect(0, 0, 2, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export class Cine3D {
  constructor(lienzo, { token, alListo = () => {} }) {
    this.token = token
    this.alListo = alListo
    if (location.search.includes('depurar')) window.__cine = this // diagnóstico: ?depurar
    this.movil = matchMedia('(pointer: coarse)').matches
    this.renderer = new THREE.WebGLRenderer({
      canvas: lienzo,
      antialias: !this.movil,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.movil ? 1.5 : 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.escena = new THREE.Scene()
    this.escena.background = cieloDegradado()
    this.camara = new THREE.PerspectiveCamera(48, 1, 2, 4e5)
    this.rayo = new THREE.Raycaster()
    this.reloj = new THREE.Clock()
    this.angulo = 0
    this.giro = 1 // 1 = gira solo; el dedo lo puede mover
    this.pausa = false
    this.medir = this.medir.bind(this)
    this.cuadro = this.cuadro.bind(this)
    this.medir()
    addEventListener('resize', this.medir)
    this.renderer.setAnimationLoop(this.cuadro)
  }

  medir() {
    const el = this.renderer.domElement
    const w = el.clientWidth || innerWidth
    const h = el.clientHeight || innerHeight
    this.renderer.setSize(w, h, false)
    this.camara.aspect = w / h
    this.camara.updateProjectionMatrix()
    this.tiles?.setResolutionFromRenderer(this.camara, this.renderer)
  }

  /** Vuela a un lugar: { lat, lng } y su órbita { r, h, alt }. */
  ir(lugar, orbita) {
    this.soltarTiles()
    const tiles = (this.tiles = new TilesRenderer())
    tiles.registerPlugin(new CesiumIonAuthPlugin({ apiToken: this.token, assetId: GOOGLE_3D, autoRefreshToken: true }))
    const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }))
    tiles.registerPlugin(new TileCompressionPlugin())
    tiles.registerPlugin(new UnloadTilesPlugin())
    // El lugar queda en el centro, con el cielo hacia +y
    tiles.registerPlugin(
      new ReorientationPlugin({ lat: lugar.lat * D2R, lon: lugar.lng * D2R, height: orbita.alt ?? 0 }),
    )
    tiles.errorTarget = this.movil ? 8 : 3
    tiles.lruCache.minSize = 400
    tiles.lruCache.maxSize = this.movil ? 700 : 1400
    tiles.setCamera(this.camara)
    tiles.setResolutionFromRenderer(this.camara, this.renderer)
    this.modelos = 0
    tiles.addEventListener('load-model', ({ scene }) => {
      // Las fotos de Google se ven tal cual (sin luces que las blanqueen u oscurezcan)
      scene.traverse((o) => {
        if (!o.isMesh || !o.material) return
        const viejo = o.material
        const m = new THREE.MeshBasicMaterial({ map: viejo.map ?? null, side: THREE.FrontSide })
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace
        viejo.dispose?.()
        o.material = m
      })
      this.modelos++
    })
    // El «arriba» de la maqueta puede quedar invertido según el lugar: se mide hacia dónde está el
    // centro de la Tierra y se gira todo para que el cielo quede siempre arriba (+y).
    this.mundo = new THREE.Group()
    this.mundo.add(tiles.group)
    this.escena.add(this.mundo)
    tiles.addEventListener('load-root-tileset', () => {
      this.mundo.quaternion.identity()
      this.mundo.updateMatrixWorld(true)
      const centro = new THREE.Vector3().applyMatrix4(tiles.group.matrixWorld)
      if (centro.lengthSq() > 1)
        this.mundo.quaternion.setFromUnitVectors(centro.negate().normalize(), new THREE.Vector3(0, 1, 0))
      this.mundo.updateMatrixWorld(true)
    })
    this.orbita = { r: orbita.r, h: orbita.h }
    this.suelo = 0
    this.sueloMedido = false
    this.cuadros = 0
    this.llegada = 0 // 0 → 1 durante el vuelo de llegada
    this.extra = 0
    this.libre = 0
    this.angulo = Math.random() * Math.PI * 2
    // Si en 7 s no cargó lo suficiente, igual se muestra (mejor ver algo que una pantalla de espera eterna)
    // La portada «Volando a…» se quita cuando el lugar ya se ve nítido (no quedan piezas por bajar),
    // o a los 20 s como máximo. Mientras tanto la cámara espera en su órbita final para que baje el
    // detalle de ese punto y no el de un vuelo lejano.
    this.mostrando = false
    this.desde = performance.now()
    this.quieto = 0
  }

  soltarTiles() {
    if (!this.tiles) return
    this.escena.remove(this.mundo)
    this.tiles.dispose()
    this.tiles = null
  }

  /** Mide dónde está el suelo bajo el centro del lugar (la altura del mapa no es exacta).
   *  Varios rayos alrededor del centro; se descartan medidas absurdas (un rayo que pasa por un hueco
   *  del mapa puede pegar kilómetros más abajo) y nunca se fija un valor malo para siempre. */
  medirSuelo() {
    if (!this.tiles) return
    const { r, h } = this.orbita
    const limite = Math.max(500, h * 2) // la altura de cada lugar ya está calibrada: el suelo anda cerca de 0
    const d = r / 4
    const alturas = []
    for (const [x, z] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]]) {
      this.rayo.set(new THREE.Vector3(x, 12000, z), new THREE.Vector3(0, -1, 0))
      const t = this.rayo.intersectObject(this.tiles.group, true)[0]
      if (t && Math.abs(t.point.y) < limite) alturas.push(t.point.y)
    }
    if (!alturas.length) return
    alturas.sort((a, b) => a - b)
    const mediana = alturas[Math.floor(alturas.length / 2)]
    this.suelo += (mediana - this.suelo) * (this.sueloMedido ? 0.15 : 0.5)
    this.sueloMedido = true
  }

  /** Arrastrar con el dedo hace girar la cámara alrededor del lugar. */
  empujar(dx) {
    this.angulo -= dx * 0.004
  }

  cuadro() {
    if (document.hidden || !this.tiles) return
    const dt = Math.min(0.05, this.reloj.getDelta())
    if (this.cuadros++ % 15 === 0) this.medirSuelo()
    // Nunca chocar con un cerro: mide el suelo bajo la cámara y, si está cerca, sube
    if (this.cuadros % 10 === 5) {
      const p = this.camara.position
      this.rayo.set(new THREE.Vector3(p.x, p.y + 4000, p.z), new THREE.Vector3(0, -1, 0))
      const t = this.rayo.intersectObject(this.tiles.group, true)[0]
      const { h } = this.orbita
      if (t && Math.abs(t.point.y - this.suelo) < Math.max(800, h * 4))
        this.libre = Math.min(h * 3, Math.max(0, t.point.y + h * 0.45 - (this.suelo + h)))
    }
    this.extra += ((this.libre ?? 0) - this.extra) * Math.min(1, dt * 1.5)
    if (!this.pausa) this.angulo += dt * 0.07 * this.giro // una vuelta en ~90 s
    if (!this.mostrando) {
      const st = this.tiles.stats ?? {}
      const ocupado = (st.downloading ?? 0) + (st.parsing ?? 0) > 0
      this.quieto = ocupado ? 0 : this.quieto + dt
      const espera = performance.now() - this.desde
      if ((this.modelos >= 40 && this.quieto > 0.8) || espera > 20000) {
        this.mostrando = true
        this.llegada = 0
        this.alListo()
      }
    } else this.llegada = Math.min(1, this.llegada + dt / 4)
    const e = this.mostrando ? 1 - Math.pow(1 - this.llegada, 3) : 1 // al aparecer, se acerca frenando suave
    const { r, h } = this.orbita
    const radio = r * (1 + 0.35 * (1 - e))
    const alto = this.suelo + this.extra + h * (1 + 0.5 * (1 - e)) + Math.sin(this.angulo * 2) * h * 0.04
    this.camara.position.set(Math.sin(this.angulo) * radio, alto, Math.cos(this.angulo) * radio)
    this.camara.lookAt(0, this.suelo + h * 0.12, 0)
    this.camara.updateMatrixWorld()
    this.tiles.setCamera(this.camara)
    this.tiles.update()
    this.renderer.render(this.escena, this.camara)
  }

  destruir() {
    removeEventListener('resize', this.medir)
    this.renderer.setAnimationLoop(null)
    this.soltarTiles()
    this.renderer.dispose()
  }
}
