// Página de prueba de ZUMI en 3D (estilo Talking Tom), antes de llevarlo a la app.
// - Respira, parpadea, mueve la cola y te sigue con la mirada.
// - Reacciona si le tocas la cabeza, la guatita, las orejas, la cola o las patas.
// - «Mantén y háblale»: graba lo que dices y ZUMI lo repite con voz chistosa, moviendo la boca.
// - «Saluda» y «Cuéntame algo»: habla con su voz de siempre y la boca sigue cada sílaba.
import * as THREE from 'three'
import { animarZumi3D, cargarZumi3D } from './services/zumi3d'
import { pedirFrase } from './services/vozZumi'
import { sonar } from './services/sonidosZumi'

const $ = (id) => document.getElementById(id)
const globo = $('globo')
const decirEnGlobo = (t) => (globo.textContent = t ?? '')

// --- escena ---
const caja = $('escena')
const render = new THREE.WebGLRenderer({ antialias: true, alpha: true })
render.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
render.outputColorSpace = THREE.SRGBColorSpace
caja.appendChild(render.domElement)
const escena = new THREE.Scene()
escena.add(new THREE.HemisphereLight(0xffffff, 0xc9a07a, 2.6))
const sol = new THREE.DirectionalLight(0xffffff, 1.4)
sol.position.set(1, 2, 3)
escena.add(sol)
const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 20)

// sombra suave bajo las patas
const sombra = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62)
  r.addColorStop(0, 'rgba(20,50,70,0.45)')
  r.addColorStop(1, 'rgba(20,50,70,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
  m.rotation.x = -Math.PI / 2
  m.position.set(0.02, -0.5, 0)
  return m
})()
escena.add(sombra)

function ajustar() {
  const w = window.innerWidth
  const h = window.innerHeight
  render.setSize(w, h, false)
  camara.aspect = w / h
  // que quepa entero: alto ~1,25 m de modelo (con aire para el globo y los botones)
  const alto = 1.35
  const ancho = 0.85
  const fov = THREE.MathUtils.degToRad(camara.fov)
  const dAlto = alto / 2 / Math.tan(fov / 2)
  const dAncho = ancho / 2 / Math.tan(fov / 2) / camara.aspect
  camara.position.set(0, 0.02, Math.max(dAlto, dAncho))
  camara.lookAt(0, -0.02, 0)
  camara.updateProjectionMatrix()
}
window.addEventListener('resize', ajustar)
ajustar()

// --- estado del personaje ---
const est = { t: 0, boca: 0, mirar: { x: 0, y: 0 }, gesto: null, gestoT: 0, parpadeo: 0 }
const objetivoMirar = { x: 0, y: 0 }
let gestoInicio = 0
let gestoDura = 1
let ultimoToque = performance.now()
function gesto(nombre, dura = 1.2) {
  est.gesto = nombre
  gestoInicio = performance.now()
  gestoDura = dura
}

// boca: una fuente a la vez (voz del servidor con su envolvente, o tu grabación con un analizador)
let fuenteBoca = () => 0

// parpadeo natural (a veces doble)
let proximoParpadeo = performance.now() + 1500
function parpadeo(ahora) {
  const d = ahora - proximoParpadeo
  if (d < 0) return 0
  if (d > 170) {
    proximoParpadeo = ahora + 1800 + Math.random() * 3800
    if (Math.random() < 0.18) proximoParpadeo = ahora + 160
    return 0
  }
  return Math.sin((d / 170) * Math.PI)
}

// --- voz de ZUMI (la misma de la app) ---
const audioVoz = new Audio()
audioVoz.setAttribute('playsinline', '')
let hablando = false
async function hablar(texto, conGesto) {
  decirEnGlobo(texto)
  if (conGesto) gesto(conGesto, 1.6)
  try {
    const f = await pedirFrase(texto)
    audioVoz.src = f.url
    hablando = true
    fuenteBoca = () => {
      if (!f.env || audioVoz.paused) return 0
      return f.env[Math.floor(audioVoz.currentTime / 0.02)] ?? 0
    }
    await audioVoz.play()
    await new Promise((ok) => (audioVoz.onended = ok))
  } catch {
    // sin voz (sin conexión): solo globo y gestos
    sonar('tararea')
    await new Promise((ok) => setTimeout(ok, 1800))
  } finally {
    hablando = false
    fuenteBoca = () => 0
    setTimeout(() => !hablando && decirEnGlobo(''), 1500)
  }
}

// --- «Mantén y háblale»: graba y repite con voz chistosa ---
let ctx = null
let grabadora = null
let trozos = []
const audioEco = new Audio()
audioEco.setAttribute('playsinline', '')
audioEco.preservesPitch = false
audioEco.mozPreservesPitch = false
audioEco.webkitPreservesPitch = false
let analizadorEco = null
const bufEco = new Uint8Array(1024)

async function empezarGrabar() {
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)()
    if (!analizadorEco) {
      const src = ctx.createMediaElementSource(audioEco)
      analizadorEco = ctx.createAnalyser()
      analizadorEco.fftSize = 1024
      src.connect(analizadorEco)
      analizadorEco.connect(ctx.destination)
    }
    await ctx.resume()
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    trozos = []
    grabadora = new MediaRecorder(mic)
    grabadora.ondataavailable = (e) => e.data.size && trozos.push(e.data)
    grabadora.onstop = () => {
      mic.getTracks().forEach((t) => t.stop())
      repetir()
    }
    grabadora.start()
    $('hablar').classList.add('grabando')
    $('hablar').textContent = 'Suelta para que repita'
    decirEnGlobo('Te escucho…')
  } catch {
    decirEnGlobo('Necesito permiso para usar el micrófono.')
  }
}
function soltarGrabar() {
  $('hablar').classList.remove('grabando')
  $('hablar').textContent = 'Mantén y háblale'
  if (grabadora?.state === 'recording') grabadora.stop()
}
async function repetir() {
  if (!trozos.length) return decirEnGlobo('')
  decirEnGlobo('')
  audioEco.src = URL.createObjectURL(new Blob(trozos, { type: grabadora.mimeType }))
  audioEco.playbackRate = 1.55 // voz de ardilla
  hablando = true
  fuenteBoca = () => {
    analizadorEco.getByteTimeDomainData(bufEco)
    let s = 0
    for (let i = 0; i < bufEco.length; i++) {
      const v = (bufEco[i] - 128) / 128
      s += v * v
    }
    return Math.min(1, Math.max(0, (Math.sqrt(s / bufEco.length) - 0.02) * 7))
  }
  try {
    await audioEco.play()
    await new Promise((ok) => (audioEco.onended = ok))
  } catch {
    /* nada */
  }
  hablando = false
  fuenteBoca = () => 0
  if (Math.random() < 0.5) {
    sonar('risa')
    gesto('risa', 1.1)
  }
}

// --- toques sobre ZUMI ---
const rayo = new THREE.Raycaster()
let zumi = null
function tocar(ev) {
  ultimoToque = performance.now()
  objetivoMirar.x = (ev.clientX / window.innerWidth) * 2 - 1
  objetivoMirar.y = -((ev.clientY / window.innerHeight) * 2 - 1)
  if (!zumi || ev.target.closest('button')) return
  rayo.setFromCamera(new THREE.Vector2(objetivoMirar.x, objetivoMirar.y), camara)
  const hit = rayo.intersectObject(zumi.malla, false)[0]
  if (!hit || hablando) return
  const { x, y, z } = hit.point
  if (y > 0.33 && Math.abs(x) > 0.1) {
    sonar('brrr')
    gesto('sorpresa', 0.8)
  } else if (y > 0.1) {
    sonar('oh')
    gesto(Math.random() < 0.5 ? 'sorpresa' : 'si', 1.1)
  } else if (z < -0.12) {
    sonar('uf')
    gesto('no', 1.1)
  } else if (y < -0.4) {
    sonar('tararea')
    gesto('salto', 0.9)
  } else {
    sonar('risa')
    gesto('cosquillas', 1.4)
  }
}
window.addEventListener('pointerdown', tocar)
window.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'mouse' || ev.buttons) {
    objetivoMirar.x = (ev.clientX / window.innerWidth) * 2 - 1
    objetivoMirar.y = -((ev.clientY / window.innerHeight) * 2 - 1)
    ultimoToque = performance.now()
  }
})

// botones
const hablarBtn = $('hablar')
hablarBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault()
  hablarBtn.setPointerCapture?.(e.pointerId)
  empezarGrabar()
})
hablarBtn.addEventListener('pointerup', soltarGrabar)
hablarBtn.addEventListener('pointercancel', soltarGrabar)
$('saluda').addEventListener('click', () => !hablando && hablar('¡Hola! Soy ZUMI, y ahora me muevo en 3D. ¡Tócame la guatita!', 'saludo'))
const COSAS = [
  ['¿Sabías que los pandas rojos duermen arriba de los árboles?', 'si'],
  ['Cuando hace frío, me envuelvo con mi cola como si fuera bufanda.', 'pulgar'],
  ['Si me tocas la guatita, me dan cosquillas.', 'risa'],
  ['Mantén el botón naranjo, háblame, y te repito todo con mi voz.', 'saludo'],
  ['Yo te aviso si viene lluvia en tu comuna.', 'pulgar'],
]
let iCosa = 0
$('cuenta').addEventListener('click', () => {
  if (hablando) return
  const [t, g] = COSAS[iCosa++ % COSAS.length]
  hablar(t, g)
})

// --- vida propia cuando nadie lo toca ---
let proximaIdea = performance.now() + 7000
function vidaPropia(ahora) {
  if (hablando || ahora < proximaIdea) return
  proximaIdea = ahora + 7000 + Math.random() * 7000
  if (ahora - ultimoToque < 3000) return
  const r = Math.random()
  if (r < 0.35) {
    objetivoMirar.x = (Math.random() * 2 - 1) * 0.8
    objetivoMirar.y = Math.random() * 0.5 - 0.1
  } else if (r < 0.55) {
    sonar('bostezo')
    gesto('sorpresa', 1.3)
  } else if (r < 0.75) {
    gesto('pulgar', 1.4)
  } else {
    sonar('tararea')
    gesto('si', 1.4)
  }
}

// --- bucle ---
const reloj = new THREE.Clock()
let bocaSuave = 0
function cuadro() {
  const ahora = performance.now()
  est.t = reloj.getElapsedTime()
  if (est.gesto) {
    est.gestoT = (ahora - gestoInicio) / 1000 / gestoDura
    if (est.gestoT >= 1) est.gesto = null
  }
  if (!hablando && ahora - ultimoToque > 2500) {
    // vuelve a mirarte de frente poco a poco
    objetivoMirar.x *= 0.995
    objetivoMirar.y *= 0.995
  }
  est.mirar.x += (objetivoMirar.x - est.mirar.x) * 0.08
  est.mirar.y += (objetivoMirar.y - est.mirar.y) * 0.08
  const b = fuenteBoca()
  bocaSuave += (b - bocaSuave) * (b > bocaSuave ? 0.6 : 0.35)
  est.boca = bocaSuave
  est.parpadeo = hablando && bocaSuave > 0.5 ? 0 : parpadeo(ahora)
  vidaPropia(ahora)
  if (zumi) animarZumi3D(zumi, est)
  render.render(escena, camara)
  requestAnimationFrame(cuadro)
}

cargarZumi3D(new URL('zumi/3d/zumi.glb', document.baseURI).href)
  .then((z) => {
    zumi = z
    escena.add(z.raiz)
    $('cargando').remove()
    gesto('saludo', 1.6)
    decirEnGlobo('¡Hola! Tócame o mantén el botón naranjo y háblame.')
  })
  .catch((e) => (console.error('[zumi3d]', e?.stack ?? e), ($('cargando').textContent = 'No pude cargar a ZUMI. Revisa tu conexión.')))
requestAnimationFrame(cuadro)
