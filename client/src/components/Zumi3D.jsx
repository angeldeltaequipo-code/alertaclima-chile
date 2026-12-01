// ZUMI «En vivo»: el personaje en 3D, en tiempo real (sin videos), parado en su sala.
// - La boca sigue la voz de ZUMI: la forma sale de la vocal que suena (labios.js, en español) y la
//   abertura de la energía real del audio.
// - Respira, parpadea, mueve cola y orejas, y te mira cuando tocas la pantalla.
// - Si le tocas la cabeza, la guatita, las orejas, la cola o las patas, reacciona con un gesto y un sonido.
// - Hace los gestos que le pide el guion (saludo, señalar, pensar, celebrar…).
// - Si el teléfono no puede mostrar 3D, avisa con onFallo (la portada vuelve al video).
import { useEffect, useRef } from 'react'
import { alCambiarBoca, energiaVoz } from '../services/labios'
import { sonar } from '../services/sonidosZumi'

const BASE = import.meta.env.BASE_URL
const ESCENAS = ['sala', 'noche', 'lluvia', 'alerta', 'estudio']
// gesto del guion → gesto 3D
const GESTOS = { saludo: 'saludo', senalar: 'pulgar', celebrar: 'salto', cueca: 'salto', curioso: 'curioso', pensar: 'pensar', calma: 'calma', verano: 'calma', invierno: 'calma' }
const DURA = { saludo: 1.8, pulgar: 1.4, salto: 1, curioso: 1.6, pensar: 2.2, calma: 2, sorpresa: 1, risa: 1.2, cosquillas: 1.4, si: 1.2, no: 1.2 }

export default function Zumi3D({ escena = 'sala', hablando = false, gesto = null, onTocar, onFallo, className = '' }) {
  const caja = useRef(null)
  const vivo = useRef({ hablando, gesto: null, gestoInicio: 0, gestoDura: 1 })
  vivo.current.hablando = hablando
  const onTocarRef = useRef(onTocar)
  onTocarRef.current = onTocar

  // gestos que manda el guion (llegan como «nombre:hora»)
  useEffect(() => {
    const nombre = GESTOS[String(gesto ?? '').split(':')[0]]
    if (!nombre) return
    Object.assign(vivo.current, { gesto: nombre, gestoInicio: performance.now(), gestoDura: DURA[nombre] ?? 1.4 })
  }, [gesto])

  useEffect(() => {
    const el = caja.current
    let cancelado = false
    let limpiar = () => {}
    ;(async () => {
      let THREE, Z
      try {
        ;[THREE, Z] = await Promise.all([import('three'), import('../services/zumi3d')])
      } catch {
        onFallo?.()
        return
      }
      if (cancelado) return
      let render
      try {
        render = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
      } catch {
        onFallo?.()
        return
      }
      render.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
      render.outputColorSpace = THREE.SRGBColorSpace
      render.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:manipulation'
      el.appendChild(render.domElement)
      const escena3 = new THREE.Scene()
      escena3.add(new THREE.HemisphereLight(0xfff4e6, 0xc9a07a, 2.5))
      const sol = new THREE.DirectionalLight(0xffe9cc, 1.3)
      sol.position.set(-1.2, 2, 2.5)
      escena3.add(sol)
      const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 20)

      // sombra suave sobre la alfombra
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const g = c.getContext('2d')
      const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62)
      rg.addColorStop(0, 'rgba(60,35,15,0.5)')
      rg.addColorStop(1, 'rgba(60,35,15,0)')
      g.fillStyle = rg
      g.fillRect(0, 0, 128, 128)
      const sombra = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }))
      sombra.rotation.x = -Math.PI / 2
      sombra.position.set(0.02, -0.5, 0)
      escena3.add(sombra)

      // encuadre cara a cara (como Talking Tom): de las orejas a la guatita, en la franja libre entre el globo
      // y los botones de abajo; las patas quedan bajo los controles.
      const ARRIBA = 0.25 // la punta de las orejas, a este alto de la pantalla (bajo el globo)
      const ABAJO = 0.79 // la guatita (y = -0,15 del modelo)
      const ajustar = () => {
        const w = el.clientWidth || 1
        const h = el.clientHeight || 1
        render.setSize(w, h, false)
        camara.aspect = w / h
        const fov = THREE.MathUtils.degToRad(camara.fov)
        // alto del mundo que se ve; en pantallas anchas manda que quepa el ancho de ZUMI
        const visible = Math.max(0.65 / (ABAJO - ARRIBA), 0.95 / camara.aspect)
        const d = visible / 2 / Math.tan(fov / 2)
        const centroY = 0.5 - (1 - 2 * ARRIBA) * (visible / 2)
        camara.position.set(0, centroY + 0.06, d)
        camara.lookAt(0, centroY, 0)
        camara.updateProjectionMatrix()
      }
      const ro = new ResizeObserver(ajustar)
      ro.observe(el)
      ajustar()

      let zumi = null
      try {
        zumi = await Z.cargarZumi3D(`${BASE}zumi/3d/zumi.glb`)
      } catch {
        if (!cancelado) onFallo?.()
      }
      if (cancelado || !zumi) {
        ro.disconnect()
        render.dispose()
        render.domElement.remove()
        return
      }
      escena3.add(zumi.raiz)

      // boca: forma de la vocal que suena
      let forma = 'reposo'
      const quitarBoca = alCambiarBoca((v) => (forma = v))

      // mirada: sigue el dedo; si no tocas, vuelve a mirarte
      const mirar = { x: 0, y: 0 }
      const objetivo = { x: 0, y: 0 }
      let ultimoToque = 0
      const rayo = new THREE.Raycaster()
      const coords = (ev) => {
        const r = el.getBoundingClientRect()
        return { x: ((ev.clientX - r.left) / r.width) * 2 - 1, y: -(((ev.clientY - r.top) / r.height) * 2 - 1) }
      }
      const gesto3 = (n) => Object.assign(vivo.current, { gesto: n, gestoInicio: performance.now(), gestoDura: DURA[n] ?? 1.2 })
      const alTocar = (ev) => {
        const p = coords(ev)
        Object.assign(objetivo, { x: p.x * 0.9, y: p.y * 0.6 })
        ultimoToque = performance.now()
        rayo.setFromCamera(p, camara)
        const hit = rayo.intersectObject(zumi.malla, false)[0]
        if (!hit) return
        const { x, y, z } = hit.point
        let zona
        if (y > 0.33 && Math.abs(x) > 0.1) zona = 'oreja'
        else if (y > 0.1) zona = 'cabeza'
        else if (z < -0.12) zona = 'cola'
        else if (y < -0.4) zona = 'patas'
        else zona = 'guatita'
        if (!vivo.current.hablando) {
          const r = { oreja: ['brrr', 'sorpresa'], cabeza: ['oh', 'curioso'], cola: ['uf', 'no'], patas: ['tararea', 'salto'], guatita: ['risa', 'cosquillas'] }[zona]
          sonar(r[0])
          gesto3(r[1])
        }
        onTocarRef.current?.(zona)
      }
      el.addEventListener('pointerdown', alTocar)

      // parpadeo natural (a veces doble)
      let proximoParpadeo = performance.now() + 1500
      const parpadeo = (ahora) => {
        const d = ahora - proximoParpadeo
        if (d < 0) return 0
        if (d > 170) {
          proximoParpadeo = ahora + 1800 + Math.random() * 3800
          if (Math.random() < 0.18) proximoParpadeo = ahora + 160
          return 0
        }
        return Math.sin((d / 170) * Math.PI)
      }
      // de vez en cuando mira para el lado (está vivo)
      let proximaMirada = performance.now() + 5000

      // solo dibuja si se ve (ahorra batería)
      let aLaVista = true
      const io = new IntersectionObserver(([e]) => (aLaVista = e.isIntersecting))
      io.observe(el)

      const t0 = performance.now()
      let boca = 0
      let raf = 0
      const cuadro = () => {
        raf = requestAnimationFrame(cuadro)
        if (!aLaVista || document.hidden) return
        const ahora = performance.now()
        const v = vivo.current
        let gestoT = 0
        if (v.gesto) {
          gestoT = (ahora - v.gestoInicio) / 1000 / v.gestoDura
          if (gestoT >= 1) v.gesto = null
        }
        if (ahora - ultimoToque > 2500) {
          if (ahora > proximaMirada) {
            proximaMirada = ahora + 4000 + Math.random() * 6000
            const lejos = !v.hablando && Math.random() < 0.4
            objetivo.x = lejos ? (Math.random() * 2 - 1) * 0.7 : 0
            objetivo.y = lejos ? Math.random() * 0.4 - 0.1 : 0
          }
        }
        mirar.x += (objetivo.x - mirar.x) * 0.07
        mirar.y += (objetivo.y - mirar.y) * 0.07
        const e = v.hablando ? energiaVoz() : 0
        // dibujo animado: la boca abre generosa con cada sílaba; en «m/b/p» se cierra
        const objBoca = v.hablando ? (forma === 'reposo' ? Math.min(0.15, e) : Math.min(1, 0.4 + e * 0.9)) : 0
        boca += (objBoca - boca) * (objBoca > boca ? 0.55 : 0.3)
        window.__zumiAbre = boca // para medir la sincronía en pruebas
        Z.animarZumi3D(zumi, {
          t: (ahora - t0) / 1000,
          boca,
          forma: v.hablando ? forma : 'reposo',
          mirar,
          gesto: v.gesto,
          gestoT,
          parpadeo: v.hablando && boca > 0.6 ? 0 : parpadeo(ahora),
        })
        render.render(escena3, camara)
      }
      raf = requestAnimationFrame(cuadro)

      limpiar = () => {
        cancelAnimationFrame(raf)
        quitarBoca()
        io.disconnect()
        ro.disconnect()
        el.removeEventListener('pointerdown', alTocar)
        escena3.traverse((o) => {
          o.geometry?.dispose?.()
          const m = o.material
          if (m) for (const x of [].concat(m)) {
            x.map?.dispose?.()
            x.dispose?.()
          }
        })
        render.dispose()
        render.domElement.remove()
      }
    })()
    return () => {
      cancelado = true
      limpiar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fondo = ESCENAS.includes(escena) ? escena : 'sala'
  return (
    <div
      ref={caja}
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{ backgroundImage: `url(${BASE}zumi/marioneta/${fondo}/fondo.webp)`, backgroundSize: 'cover', backgroundPosition: '50% 45%' }}
    />
  )
}
