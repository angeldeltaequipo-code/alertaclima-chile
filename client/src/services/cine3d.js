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
    window.__cine = this // diagnóstico desde la consola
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
      if (this.modelos === 12) this.alListo()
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
    clearTimeout(this.tListo)
    this.tListo = setTimeout(() => this.modelos < 12 && this.alListo(), 7000)
  }

  soltarTiles() {
    if (!this.tiles) return
    this.escena.remove(this.mundo)
    this.tiles.dispose()
    this.tiles = null
  }

  /** Mide dónde está el suelo bajo el centro del lugar (la altura del mapa no es exacta). */
  medirSuelo() {
    if (!this.tiles || this.sueloMedido) return
    this.rayo.set(new THREE.Vector3(0, 12000, 0), new THREE.Vector3(0, -1, 0))
    const t = this.rayo.intersectObject(this.tiles.group, true)[0]
    if (t) {
      this.suelo = t.point.y
      this.sueloMedido = this.modelos > 25
    }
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
      if (t) this.libre = Math.max(0, t.point.y + this.orbita.h * 0.45 - (this.suelo + this.orbita.h))
    }
    this.extra += ((this.libre ?? 0) - this.extra) * Math.min(1, dt * 1.5)
    if (!this.pausa) this.angulo += dt * 0.07 * this.giro // una vuelta en ~90 s
    this.llegada = Math.min(1, this.llegada + dt / 6)
    const e = 1 - Math.pow(1 - this.llegada, 3) // llega frenando suave
    const { r, h } = this.orbita
    const radio = r * (1 + 2.2 * (1 - e))
    const alto = this.suelo + this.extra + h * (1 + 3 * (1 - e)) + Math.sin(this.angulo * 2) * h * 0.04
    this.camara.position.set(Math.sin(this.angulo) * radio, alto, Math.cos(this.angulo) * radio)
    this.camara.lookAt(0, this.suelo + h * 0.12, 0)
    this.camara.updateMatrixWorld()
    this.tiles.setCamera(this.camara)
    this.tiles.update()
    this.renderer.render(this.escena, this.camara)
  }

  destruir() {
    clearTimeout(this.tListo)
    removeEventListener('resize', this.medir)
    this.renderer.setAnimationLoop(null)
    this.soltarTiles()
    this.renderer.dispose()
  }
}
