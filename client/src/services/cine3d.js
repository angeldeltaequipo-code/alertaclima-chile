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
const BRUMA = 0xbcd6f0 // el color del horizonte: cielo y bruma comparten este tono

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
    // Nitidez primero: hasta 2 píxeles por punto también en el teléfono (antes 1,5 se veía borroso)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.anisotropia = this.renderer.capabilities.getMaxAnisotropy()
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.escena = new THREE.Scene()
    // El cielo es una cúpula que acompaña a la cámara: en el horizonte tiene exactamente el color de la
    // bruma, así el paisaje lejano se funde con el cielo en vez de cortarse en una franja blanca.
    this.escena.background = new THREE.Color(BRUMA)
    const geoCielo = new THREE.SphereGeometry(1, 32, 16)
    const colores = new Float32Array(geoCielo.attributes.position.count * 3)
    const bajo = new THREE.Color(BRUMA)
    const alto = new THREE.Color(0x2f6fc4)
    const tmp = new THREE.Color()
    for (let i = 0; i < geoCielo.attributes.position.count; i++) {
      const y = geoCielo.attributes.position.getY(i)
      tmp.copy(bajo).lerp(alto, Math.min(1, Math.max(0, (y - 0.03) / 0.55)) ** 0.8)
      colores.set([tmp.r, tmp.g, tmp.b], i * 3)
    }
    geoCielo.setAttribute('color', new THREE.BufferAttribute(colores, 3))
    this.cielo = new THREE.Mesh(geoCielo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }))
    this.cielo.renderOrder = -1
    this.cielo.frustumCulled = false
    this.escena.add(this.cielo)
    this.camara = new THREE.PerspectiveCamera(48, 1, 2, 4e5)
    this.rayo = new THREE.Raycaster()
    this.reloj = new THREE.Clock()
    this.angulo = 0
    this.giro = 1 // 1 = gira solo; el dedo lo puede mover
    this.zoom = 1 // 1 = la órbita del lugar; menos = más cerca (pellizcar, rueda o botones)
    this.zoomMeta = 1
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
    this.reiniciarVuelo(orbita)
    // Un solo motor de mapa para todo el viaje: al cambiar de lugar solo se mueve el origen. Antes se
    // armaba uno nuevo en cada parada (volver a pedir permiso, el índice del mapa y el decodificador),
    // y eso hacía muy lenta cada llegada.
    if (this.tiles) {
      this.reorientar.transformLatLonHeightToOrigin(lugar.lat * D2R, lugar.lng * D2R, orbita.alt ?? 0)
      this.enderezar()
      return
    }
    const tiles = (this.tiles = new TilesRenderer())
    tiles.registerPlugin(new CesiumIonAuthPlugin({ apiToken: this.token, assetId: GOOGLE_3D, autoRefreshToken: true }))
    const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }))
    tiles.registerPlugin(new TileCompressionPlugin())
    tiles.registerPlugin(new UnloadTilesPlugin())
    // El lugar queda en el centro, con el cielo hacia +y
    this.reorientar = new ReorientationPlugin({ lat: lugar.lat * D2R, lon: lugar.lng * D2R, height: orbita.alt ?? 0 })
    tiles.registerPlugin(this.reorientar)
    tiles.errorTarget = this.movil ? 4 : 2
    // Memoria para las piezas del mapa. Con 1.400 se llenaba mirando una ciudad hasta el horizonte y
    // lo cercano se quedaba borroso para siempre (edificios como astillas): ahora cabe el lugar completo.
    tiles.lruCache.minSize = this.movil ? 500 : 900
    tiles.lruCache.maxSize = this.movil ? 1600 : 4000
    tiles.parseQueue.maxJobs = this.movil ? 5 : 10
    tiles.setCamera(this.camara)
    tiles.setResolutionFromRenderer(this.camara, this.renderer)
    this.modelos = 0
    tiles.addEventListener('load-model', ({ scene }) => {
      // Las fotos de Google se ven tal cual (sin luces que las blanqueen u oscurezcan)
      scene.traverse((o) => {
        if (!o.isMesh || !o.material) return
        const viejo = o.material
        const m = new THREE.MeshBasicMaterial({ map: viejo.map ?? null, side: THREE.FrontSide })
        if (m.map) {
          m.map.colorSpace = THREE.SRGBColorSpace
          // filtro anisotrópico: el suelo visto en diagonal (techos, calles, playa) queda nítido, no lavado
          m.map.anisotropy = this.anisotropia
          m.map.needsUpdate = true
        }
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
    tiles.addEventListener('load-root-tileset', () => this.enderezar())
  }

  /** Gira la maqueta para que el cielo quede arriba (+y) en el lugar actual. */
  enderezar() {
    const tiles = this.tiles
    if (!tiles?.root) return
    this.mundo.quaternion.identity()
    this.mundo.updateMatrixWorld(true)
    const centro = new THREE.Vector3().applyMatrix4(tiles.group.matrixWorld)
    if (centro.lengthSq() > 1)
      this.mundo.quaternion.setFromUnitVectors(centro.negate().normalize(), new THREE.Vector3(0, 1, 0))
    this.mundo.updateMatrixWorld(true)
  }

  reiniciarVuelo(orbita) {
    this.orbita = { r: orbita.r, h: orbita.h }
    // No se pide lo que está más allá de la bruma: así la memoria y la descarga se gastan en lo cercano
    const lejos = Math.max(7000, orbita.r * 13)
    this.camara.far = lejos
    this.camara.updateProjectionMatrix()
    this.escena.fog = new THREE.Fog(BRUMA, lejos * 0.5, lejos * 0.96)
    this.cielo.scale.setScalar(lejos * 0.92)
    this.zoom = this.zoomMeta = 1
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
    this.modelos = this.tiles ? 0 : this.modelos
  }

  /** Acercar (f < 1) o alejar (f > 1) la cámara; con límites para no atravesar el suelo ni perderse. */
  acercar(f) {
    // La maqueta es una foto tomada desde un avión: a menos de ~450 m los árboles y techos se deshacen
    // en trozos. El acercamiento se detiene justo antes, donde todavía se ve nítida.
    const { r, h } = this.orbita
    const minimo = Math.min(1, Math.max(0.3, 450 / Math.hypot(r, h)))
    this.zoomMeta = Math.min(1.6, Math.max(minimo, this.zoomMeta * f))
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
      const h = this.orbita.h * this.zoom
      if (t && Math.abs(t.point.y - this.suelo) < Math.max(800, h * 4))
        this.libre = Math.min(h * 3, Math.max(0, t.point.y + h * 0.45 - (this.suelo + h)))
    }
    this.extra += ((this.libre ?? 0) - this.extra) * Math.min(1, dt * 1.5)
    this.zoom += (this.zoomMeta - this.zoom) * Math.min(1, dt * 5)
    // Primero el lugar completo en baja resolución (llega rápido), después el detalle fino: al aparecer,
    // la exigencia baja en ~3 s hasta la nitidez máxima. Más cerca, más detalle todavía.
    const fino = (this.movil ? 4 : 2) * Math.min(1, Math.max(0.5, this.zoom))
    this.tiles.errorTarget = this.mostrando ? fino + (14 - fino) * Math.max(0, 1 - this.llegada * 1.4) : 14
    if (!this.pausa) this.angulo += dt * 0.07 * this.giro * Math.min(1, 0.4 + this.zoom) // una vuelta en ~90 s
    if (!this.mostrando) {
      const st = this.tiles.stats ?? {}
      const ocupado = (st.downloading ?? 0) + (st.parsing ?? 0) > 0
      this.quieto = ocupado ? 0 : this.quieto + dt
      const espera = performance.now() - this.desde
      // Se muestra apenas el lugar se reconoce (el detalle fino sigue llegando durante el vuelo de
      // llegada, que es justo cuando la cámara baja): antes esperaba todo, hasta 20 s.
      if (
        (this.modelos >= 40 && this.quieto > 0.5) ||
        (this.modelos >= 18 && espera > 2500) ||
        (this.quieto > 0.6 && espera > 1200 && (st.visible ?? 0) >= 4) || // volver a un lugar ya visto: está todo en memoria
        (this.modelos >= 6 && espera > 6000) ||
        espera > 10000
      ) {
        this.mostrando = true
        this.llegada = 0
        this.alListo()
      }
    } else this.llegada = Math.min(1, this.llegada + dt / 4)
    const e = this.mostrando ? 1 - Math.pow(1 - this.llegada, 3) : 1 // al aparecer, se acerca frenando suave
    const r = this.orbita.r * this.zoom
    const h = this.orbita.h * this.zoom
    const radio = r * (1 + 0.35 * (1 - e))
    const alto = this.suelo + this.extra + h * (1 + 0.5 * (1 - e)) + Math.sin(this.angulo * 2) * h * 0.04
    this.camara.position.set(Math.sin(this.angulo) * radio, alto, Math.cos(this.angulo) * radio)
    this.camara.lookAt(0, this.suelo + h * 0.12, 0)
    this.cielo.position.copy(this.camara.position)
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
