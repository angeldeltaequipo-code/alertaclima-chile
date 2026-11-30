// ZUMI con jetpack, como en un videojuego: el cuerpo tiene inercia (se inclina al girar y al acelerar,
// se aplasta un poco con el empuje), las toberas echan fuego, chispas y humo con física simple, hay un
// brillo que ilumina debajo, líneas de velocidad en los bordes y el sonido de la turbina.
// Todo se dibuja en un canvas encima del mundo 3D, siguiendo el punto donde va ZUMI.

const MAX_PARTICULAS = 420
const azar = (a, b) => a + Math.random() * (b - a)

export function crearJetpack(elemento, lienzo, { conSonido = () => false } = {}) {
  const ctx = lienzo.getContext('2d')
  const calma = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const pide = { x: 0, y: 0, giro: 0, rapidez: 0, visible: false } // lo que manda el motor 3D
  const ve = { x: null, y: null, giro: 0, empuje: 1, incl: 0, vx: 0, vy: 0 } // lo que se ve (suavizado)
  const parts = []
  let raf = 0
  let antes = performance.now()
  let dpr = 1
  let t = 0
  let audio = null

  const medir = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1)
    const r = lienzo.getBoundingClientRect()
    lienzo.width = Math.round(r.width * dpr)
    lienzo.height = Math.round(r.height * dpr)
  }
  medir()
  window.addEventListener('resize', medir)

  // ---- Sonido de turbina: ruido filtrado que sube de tono con la velocidad ----
  function prenderSonido() {
    if (audio || !conSonido()) return
    try {
      const AC = window.AudioContext || window.webkitAudioContext
      const ac = new AC()
      const largo = ac.sampleRate * 2
      const buf = ac.createBuffer(1, largo, ac.sampleRate)
      const d = buf.getChannelData(0)
      let ultimo = 0
      for (let i = 0; i < largo; i++) {
        // ruido «marrón»: grave, como un motor
        ultimo = (ultimo + 0.02 * (Math.random() * 2 - 1)) / 1.02
        d[i] = ultimo * 3.5
      }
      const fuente = ac.createBufferSource()
      fuente.buffer = buf
      fuente.loop = true
      const filtro = ac.createBiquadFilter()
      filtro.type = 'lowpass'
      filtro.frequency.value = 500
      filtro.Q.value = 0.8
      const vol = ac.createGain()
      vol.gain.value = 0
      fuente.connect(filtro).connect(vol).connect(ac.destination)
      fuente.start()
      audio = { ac, filtro, vol }
    } catch {
      audio = null
    }
  }
  const alTocar = () => prenderSonido()
  window.addEventListener('pointerdown', alTocar)
  window.addEventListener('keydown', alTocar)

  function emitir(tx, ty, dirX, dirY, fuerza) {
    if (parts.length > MAX_PARTICULAS) return
    // fuego: corto, brillante, sale disparado
    for (let i = 0; i < 3; i++)
      parts.push({ tipo: 'fuego', x: tx + azar(-2, 2), y: ty, vx: dirX * azar(260, 380) * fuerza + azar(-25, 25), vy: dirY * azar(260, 380) * fuerza + azar(-20, 20), vida: 0, max: azar(0.12, 0.24) * fuerza, r: azar(5, 8) })
    // humo: sale más lento, crece y se queda atrás
    if (Math.random() < 0.55)
      parts.push({ tipo: 'humo', x: tx, y: ty + dirY * 18, vx: dirX * azar(60, 120) + azar(-18, 18), vy: dirY * azar(60, 120) + azar(-10, 10), vida: 0, max: azar(0.8, 1.4), r: azar(5, 8), gris: azar(150, 210) })
    // chispas de vez en cuando
    if (Math.random() < 0.18 * fuerza)
      parts.push({ tipo: 'chispa', x: tx, y: ty, vx: dirX * azar(200, 420) + azar(-120, 120), vy: dirY * azar(200, 420) + azar(-60, 60), vida: 0, max: azar(0.25, 0.5), r: 1.4 })
  }

  function cuadro(ahora) {
    const dt = Math.max(0, Math.min(0.05, (ahora - antes) / 1000))
    antes = ahora
    try {
      dibujar(dt)
    } catch (e) {
      // un cuadro malo no puede congelar al jetpack
      parts.length = 0
      console.warn('jetpack', e)
    }
    raf = requestAnimationFrame(cuadro)
  }
  function dibujar(dt) {
    t += dt
    const W = lienzo.width / dpr
    const H = lienzo.height / dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    if (pide.visible) {
      const primera = ve.x == null
      // posición con un pelín de inercia (se siente el peso)
      const k = primera ? 1 : 1 - Math.exp(-dt * 14)
      const px = ve.x ?? pide.x
      const py = ve.y ?? pide.y
      ve.x = px + (pide.x - px) * k
      ve.y = py + (pide.y - py) * k
      ve.vx = primera ? 0 : (ve.x - px) / Math.max(dt, 0.001)
      ve.vy = primera ? 0 : (ve.y - py) / Math.max(dt, 0.001)
      const rap = Math.min(1, Math.max(0, Math.abs(pide.rapidez) / 50))
      // inclinación al girar (como un avión) y hacia adelante al acelerar
      ve.giro += (-pide.giro * 24 - ve.giro) * (1 - Math.exp(-dt * 5))
      const empuje = 1 + rap * 1.1 + 0.08 * Math.sin(t * 31)
      ve.empuje += (empuje - ve.empuje) * (1 - Math.exp(-dt * 9))
      ve.incl += (rap * 10 - ve.incl) * (1 - Math.exp(-dt * 4))
      const flota = calma ? 0 : Math.sin(t * 2.4) * 4 + Math.sin(t * 5.3) * 1.2
      const aplasta = 1 + (calma ? 0 : 0.025 * Math.sin(t * 9) + rap * 0.03)
      elemento.style.display = 'block'
      elemento.style.transform = `translate(${ve.x.toFixed(1)}px, ${(ve.y + flota).toFixed(1)}px) translate(-50%, -62%) rotate(${ve.giro.toFixed(2)}deg) scale(${(1 / aplasta).toFixed(3)}, ${aplasta.toFixed(3)})`
      elemento.style.setProperty('--empuje', ve.empuje.toFixed(2))
      elemento.style.setProperty('--incl', `${ve.incl.toFixed(1)}deg`)

      // toberas: abajo de cada tanque, giradas con el cuerpo
      const ang = (ve.giro * Math.PI) / 180
      const cos = Math.cos(ang)
      const sin = Math.sin(ang)
      const base = { x: ve.x, y: ve.y + flota + 14 }
      const toberas = [-31, 31].map((dx) => ({ x: base.x + dx * cos - 0 * sin, y: base.y + dx * sin }))
      const dirX = -sin
      const dirY = cos
      if (!calma) for (const tb of toberas) emitir(tb.x, tb.y, dirX, dirY, ve.empuje * 0.85)

      // brillo del fuego que ilumina abajo
      ctx.globalCompositeOperation = 'lighter'
      const brillo = ctx.createRadialGradient(base.x, base.y + 30, 0, base.x, base.y + 30, Math.max(1, 90 + rap * 40))
      brillo.addColorStop(0, `rgba(255,170,60,${0.32 + 0.12 * Math.sin(t * 27)})`)
      brillo.addColorStop(1, 'rgba(255,120,30,0)')
      ctx.fillStyle = brillo
      ctx.fillRect(base.x - 160, base.y - 120, 320, 300)
      ctx.globalCompositeOperation = 'source-over'

      // líneas de velocidad en los bordes al ir rápido
      if (rap > 0.45 && !calma) {
        const n = Math.round(10 + rap * 18)
        ctx.strokeStyle = `rgba(255,255,255,${0.05 + (rap - 0.45) * 0.35})`
        ctx.lineWidth = 1.5
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2
          const r0 = Math.max(W, H) * azar(0.38, 0.55)
          const largo = azar(40, 120) * rap
          const cx = W / 2
          const cy = H * 0.55
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
          ctx.lineTo(cx + Math.cos(a) * (r0 + largo), cy + Math.sin(a) * (r0 + largo))
          ctx.stroke()
        }
      }

      // sonido: más fuerte y más agudo con la velocidad
      if (audio) {
        const v = conSonido() ? 0.05 + rap * 0.11 : 0
        audio.vol.gain.setTargetAtTime(v, audio.ac.currentTime, 0.15)
        audio.filtro.frequency.setTargetAtTime(380 + rap * 900, audio.ac.currentTime, 0.2)
      }
    } else {
      elemento.style.display = 'none'
      ve.x = null
      if (audio) audio.vol.gain.setTargetAtTime(0, audio.ac.currentTime, 0.1)
    }

    // partículas (el mundo pasa por debajo: lo de atrás se va hacia la cámara)
    const arrastre = Math.min(1, pide.rapidez / 50) * 140
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]
      p.vida += dt
      if (p.vida >= p.max) {
        parts.splice(i, 1)
        continue
      }
      const u = Math.min(1, Math.max(0, p.vida / p.max))
      p.x += p.vx * dt
      p.y += (p.vy + arrastre * (p.tipo === 'humo' ? 1 : 0.4)) * dt
      if (p.tipo === 'humo') {
        p.vx *= 0.96
        p.vy *= 0.96
        p.y -= 12 * dt // el humo caliente sube un poco
        const r = Math.max(0.5, p.r + u * 26)
        ctx.fillStyle = `rgba(${p.gris | 0},${p.gris | 0},${(p.gris + 8) | 0},${0.3 * (1 - u)})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalCompositeOperation = 'lighter'
    for (const p of parts) {
      const u = Math.min(1, Math.max(0, p.vida / p.max))
      if (p.tipo === 'fuego') {
        const r = Math.max(0.5, p.r * (1 - u * 0.55))
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
        g.addColorStop(0, `rgba(255,255,230,${0.95 * (1 - u)})`)
        g.addColorStop(0.35, `rgba(255,${(200 - u * 110) | 0},60,${0.8 * (1 - u)})`)
        g.addColorStop(1, 'rgba(255,60,10,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
      } else if (p.tipo === 'chispa') {
        ctx.strokeStyle = `rgba(255,220,120,${1 - u})`
        ctx.lineWidth = p.r
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03)
        ctx.stroke()
        p.vy += 380 * dt // gravedad
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  raf = requestAnimationFrame(cuadro)

  return {
    actualizar(estado) {
      Object.assign(pide, estado)
    },
    destruir() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', medir)
      window.removeEventListener('pointerdown', alTocar)
      window.removeEventListener('keydown', alTocar)
      audio?.ac.close().catch(() => {})
    },
  }
}
