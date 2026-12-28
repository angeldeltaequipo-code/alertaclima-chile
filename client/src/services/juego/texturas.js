// Texturas realistas dibujadas en el teléfono (no se descarga nada): cada una trae su color, su relieve
// (para que la luz marque marcos, tablas y tejas), qué tan lisa es (los vidrios reflejan) y sus luces de noche.
import * as THREE from 'three'

export const azar = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
const gris = (v) => `rgb(${(v * 255) | 0} ${(v * 255) | 0} ${(v * 255) | 0})`

/** Un juego de lienzos que se pintan juntos: color, relieve (alto), rugosidad y luz. */
export class Pintor {
  constructor(w, h, { luz = false, chico = 2 } = {}) {
    this.w = w
    this.h = h
    this.k = 1 / chico
    const crear = (e) => {
      const c = document.createElement('canvas')
      c.width = w * e
      c.height = h * e
      const g = c.getContext('2d', { willReadFrequently: true })
      g.scale(e, e)
      return g
    }
    this.c = crear(1)
    this.a = crear(this.k)
    this.r = crear(this.k)
    this.l = luz ? crear(this.k) : null
    this.fondo('#fff', 0.5, 0.92)
  }
  fondo(color, alto, rug) {
    this.rect(0, 0, this.w, this.h, { color, alto, rug })
    if (this.l) {
      this.l.fillStyle = '#000'
      this.l.fillRect(0, 0, this.w, this.h)
    }
  }
  rect(x, y, w, h, { color, alto, rug, luz } = {}) {
    if (color != null) (this.c.fillStyle = color), this.c.fillRect(x, y, w, h)
    if (alto != null) (this.a.fillStyle = gris(alto)), this.a.fillRect(x, y, w, h)
    if (rug != null) (this.r.fillStyle = gris(rug)), this.r.fillRect(x, y, w, h)
    if (this.l && luz !== undefined) (this.l.fillStyle = luz ?? '#000'), this.l.fillRect(x, y, w, h)
  }
  /** Manchitas finas (revoque, asfalto, tierra) sobre color y relieve. */
  grano(n, r, { a = 0.07, alto = 0.05, tam = 3, oscuro = '0 0 0', claro = '255 255 255', x = 0, y = 0, w = this.w, h = this.h } = {}) {
    for (let i = 0; i < n; i++) {
      const px = x + r() * w
      const py = y + r() * h
      const s = 0.6 + r() * tam
      const c = r() > 0.5
      this.c.fillStyle = `rgb(${c ? claro : oscuro} / ${a * r()})`
      this.c.fillRect(px, py, s, s)
      if (alto) {
        this.a.fillStyle = `rgb(${c ? '255 255 255' : '0 0 0'} / ${alto * r()})`
        this.a.fillRect(px, py, s, s)
      }
    }
  }
  manchas(n, r, { a = 0.06, tam = 60, color = '60 45 30' } = {}) {
    for (let i = 0; i < n; i++) {
      const x = r() * this.w
      const y = r() * this.h
      const t = tam * (0.4 + r())
      const g = this.c.createRadialGradient(x, y, 0, x, y, t)
      g.addColorStop(0, `rgb(${color} / ${a})`)
      g.addColorStop(1, `rgb(${color} / 0)`)
      this.c.fillStyle = g
      this.c.fillRect(x - t, y - t, 2 * t, 2 * t)
    }
  }
  /** El relieve pasa a mapa de normales (Sobel, con bordes que calzan al repetirse). */
  normales(fuerza) {
    const W = this.a.canvas.width
    const H = this.a.canvas.height
    const d = this.a.getImageData(0, 0, W, H).data
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    const g = c.getContext('2d')
    const o = g.createImageData(W, H)
    const A = (x, y) => d[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = (A(x - 1, y) - A(x + 1, y)) * fuerza
        const dy = (A(x, y + 1) - A(x, y - 1)) * fuerza
        const n = 1 / Math.hypot(dx, dy, 1)
        const i = (y * W + x) * 4
        o.data[i] = (dx * n * 0.5 + 0.5) * 255
        o.data[i + 1] = (dy * n * 0.5 + 0.5) * 255
        o.data[i + 2] = (n * 0.5 + 0.5) * 255
        o.data[i + 3] = 255
      }
    g.putImageData(o, 0, 0)
    return c
  }
  /** Las texturas listas para un material estándar. */
  material({ fuerza = 3, repetir = true, ...extra } = {}) {
    const t = (c, color) => {
      const x = new THREE.CanvasTexture(c)
      if (repetir) x.wrapS = x.wrapT = THREE.RepeatWrapping
      if (color) x.colorSpace = THREE.SRGBColorSpace
      x.anisotropy = color ? 8 : 4
      return x
    }
    const m = { map: t(this.c.canvas, true), roughnessMap: t(this.r.canvas), normalMap: t(this.normales(fuerza)), roughness: 1, metalness: 0, ...extra }
    if (this.l) Object.assign(m, { emissiveMap: t(this.l.canvas, true), emissive: new THREE.Color(0xffffff) })
    const mat = new THREE.MeshStandardMaterial(m)
    this.a = this.r = null
    return mat
  }
}

// ---- Fachadas: 4 × 4 celdas de 256 px; cada celda es una ventana de un piso (2,6 m de ancho × 3 m de alto)
const CORTINAS = ['#e9e1d2', '#d8cbb4', '#c9d3d8', '#e4d0c0', '#f0ece4']
function ventana(p, r, x, y, w, h, { marco = '#f1eee6', grosor = 9, hojas = 2, travesano = false, noche }) {
  p.rect(x - grosor, y - grosor, w + 2 * grosor, h + 2 * grosor, { color: marco, alto: 0.72, rug: 0.55, luz: null })
  // sombra que da profundidad arriba del vidrio
  const luzOn = noche && r() > 0.5
  const tono = r()
  const g = p.c.createLinearGradient(x, y, x + w * 0.4, y + h)
  if (noche) {
    g.addColorStop(0, luzOn ? '#ffdf9c' : '#1a222d')
    g.addColorStop(1, luzOn ? '#f0b45e' : '#0e141c')
  } else {
    g.addColorStop(0, tono > 0.5 ? '#4b6478' : '#3d5265')
    g.addColorStop(0.55, '#2a3a49')
    g.addColorStop(1, '#1c2833')
  }
  p.rect(x, y, w, h, { color: g, alto: 0.22, rug: 0.07, luz: luzOn ? ['#ffcf85', '#ffbf66', '#ffe0ab', '#e8d6b0'][(r() * 4) | 0] : null })
  // cortinas
  if (r() > 0.35) {
    p.c.fillStyle = CORTINAS[(r() * CORTINAS.length) | 0]
    p.c.globalAlpha = noche ? (luzOn ? 0.55 : 0.12) : 0.62
    const a = w * (0.16 + r() * 0.2)
    p.c.fillRect(x, y, a, h)
    p.c.fillRect(x + w - a, y, a, h)
    if (r() > 0.6) p.c.fillRect(x, y, w, h * (0.2 + r() * 0.4))
    p.c.globalAlpha = 1
  }
  for (let i = 1; i < hojas; i++) p.rect(x + (w * i) / hojas - 4, y, 8, h, { color: marco, alto: 0.6, rug: 0.55, luz: null })
  if (travesano) p.rect(x, y + h * 0.36, w, 6, { color: marco, alto: 0.6, rug: 0.55, luz: null })
  p.c.fillStyle = 'rgb(0 0 0 / 0.32)'
  p.c.fillRect(x, y, w, 9)
  p.c.fillRect(x, y, 6, h)
}
const alfeizar = (p, x, y, w, color = '#ded8cc') => {
  p.rect(x, y, w, 11, { color, alto: 0.92, rug: 0.8 })
  p.c.fillStyle = 'rgb(0 0 0 / 0.2)'
  p.c.fillRect(x, y + 11, w, 7)
  const g = p.c.createLinearGradient(0, y + 14, 0, y + 74) // chorreado de la lluvia
  g.addColorStop(0, 'rgb(60 48 36 / 0.16)')
  g.addColorStop(1, 'rgb(60 48 36 / 0)')
  p.c.fillStyle = g
  p.c.fillRect(x + 4, y + 14, 14, 60)
  p.c.fillRect(x + w - 18, y + 14, 12, 60)
}

const MUROS = {
  estuco(p, r) {
    p.manchas(26, r, { a: 0.07, tam: 90 })
    p.grano(16000, r, { a: 0.09, alto: 0.09 })
  },
  calamina(p, r) {
    // plancha acanalada: canales verticales que la luz marca
    for (let x = 0; x < p.w; x += 16) {
      const g = p.a.createLinearGradient(x, 0, x + 16, 0)
      g.addColorStop(0, gris(0.36))
      g.addColorStop(0.5, gris(0.6))
      g.addColorStop(1, gris(0.36))
      p.a.fillStyle = g
      p.a.fillRect(x, 0, 16, p.h)
      const s = p.c.createLinearGradient(x, 0, x + 16, 0)
      s.addColorStop(0, 'rgb(0 0 0 / 0.17)')
      s.addColorStop(0.5, 'rgb(255 255 255 / 0.1)')
      s.addColorStop(1, 'rgb(0 0 0 / 0.17)')
      p.c.fillStyle = s
      p.c.fillRect(x, 0, 16, p.h)
    }
    p.rect(0, 0, p.w, p.h, { rug: 0.62 })
    p.manchas(24, r, { a: 0.1, tam: 50, color: '120 62 28' })
    p.grano(5000, r, { a: 0.08, alto: 0 })
  },
  madera(p, r) {
    // tinglado: tablas horizontales traslapadas, cada una con su tono y su veta
    for (let y = 0; y < p.h; y += 21.333) {
      const t = 0.8 + r() * 0.28
      p.c.fillStyle = `rgb(${t > 1 ? '255 240 215' : '40 22 8'} / ${Math.abs(1 - t) * 0.9})`
      p.c.fillRect(0, y, p.w, 21.4)
      const g = p.a.createLinearGradient(0, y, 0, y + 21.4)
      g.addColorStop(0, gris(0.36))
      g.addColorStop(0.9, gris(0.66))
      g.addColorStop(1, gris(0.2))
      p.a.fillStyle = g
      p.a.fillRect(0, y, p.w, 21.4)
      p.c.fillStyle = 'rgb(20 10 4 / 0.42)'
      p.c.fillRect(0, y + 19, p.w, 2.6)
      for (let i = 0; i < 26; i++) {
        p.c.fillStyle = `rgb(40 20 8 / ${0.05 + r() * 0.1})`
        p.c.fillRect(r() * p.w, y + r() * 19, 30 + r() * 120, 1)
      }
    }
    p.rect(0, 0, p.w, p.h, { rug: 0.82 })
  },
  norte(p, r) {
    p.manchas(40, r, { a: 0.09, tam: 80, color: '150 92 48' })
    p.grano(20000, r, { a: 0.11, alto: 0.13 })
  },
}

/** Pisos de arriba. `tipo`: estuco, calamina, madera, norte, depto o vidrio. */
export function fachada(tipo, noche, semilla = 5) {
  const r = azar(semilla)
  const p = new Pintor(1024, 1024, { luz: noche })
  const C = 256
  if (tipo === 'vidrio') {
    // muro cortina: paños de vidrio con montantes; refleja el cielo de verdad
    p.rect(0, 0, 1024, 1024, { color: '#3c4a57', alto: 0.6, rug: 0.4 })
    for (let fy = 0; fy < 4; fy++)
      for (let k = 0; k < 8; k++) {
        const x = k * 128
        const y = fy * C
        const t = r()
        const on = noche && r() > 0.42
        const base = noche ? (on ? ['#ffe3ad', '#f4c983', '#dfe9f2'][(r() * 3) | 0] : '#0c1219') : `rgb(${58 + t * 26} ${84 + t * 30} ${104 + t * 34})`
        p.rect(x + 4, y + 58, 120, 194, { color: base, alto: 0.42, rug: 0.05 + r() * 0.05, luz: on ? base : null })
        p.rect(x + 4, y + 4, 120, 50, { color: noche ? '#0a0f15' : `rgb(${40 + t * 14} ${58 + t * 16} ${74 + t * 18})`, alto: 0.42, rug: 0.14, luz: null })
        if (on) {
          p.c.fillStyle = 'rgb(0 0 0 / 0.25)'
          p.c.fillRect(x + 4, y + 190, 120, 62)
        }
      }
    return p.material({ fuerza: 2.2, envMapIntensity: 1.5 })
  }
  if (tipo === 'depto') {
    MUROS.estuco(p, r)
    for (let fy = 0; fy < 4; fy++)
      for (let fx = 0; fx < 4; fx++) {
        const x = fx * C
        const y = fy * C
        p.rect(x, y + 238, C, 18, { color: '#b9b4aa', alto: 0.8, rug: 0.85 }) // canto de la losa
        p.c.fillStyle = 'rgb(0 0 0 / 0.16)'
        p.c.fillRect(x, y, C, 8)
        const grande = (fx + fy * 0) % 2 === 0
        if (grande) {
          ventana(p, r, x + 26, y + 46, 204, 184, { marco: '#3b4046', grosor: 7, hojas: 3, noche })
          // baranda del balcón
          for (let i = 0; i <= 17; i++) p.rect(x + 20 + i * 12.7, y + 150, 3.4, 86, { color: '#2c3035', alto: 0.95, rug: 0.4, luz: null })
          p.rect(x + 16, y + 144, 224, 8, { color: '#2c3035', alto: 1, rug: 0.4, luz: null })
        } else {
          ventana(p, r, x + 62, y + 68, 132, 112, { marco: '#e8e5de', grosor: 6, hojas: 2, noche })
          alfeizar(p, x + 50, y + 188, 156, '#cfcabf')
          if (r() > 0.55) {
            // equipo de aire acondicionado
            p.rect(x + 196, y + 190, 46, 32, { color: '#dcdcd8', alto: 1, rug: 0.5 })
            p.rect(x + 202, y + 195, 24, 22, { color: '#8d9092', alto: 0.7, rug: 0.6 })
          }
        }
      }
    return p.material({ fuerza: 3.4 })
  }
  MUROS[tipo](p, r)
  const marco = tipo === 'madera' ? '#f2ead9' : tipo === 'calamina' ? '#fbf8f0' : '#efe9dc'
  for (let fy = 0; fy < 4; fy++)
    for (let fx = 0; fx < 4; fx++) {
      const x = fx * C
      const y = fy * C
      const alta = tipo === 'estuco' && fx % 2 === 0
      const w = alta ? 88 : 112
      const h = alta ? 156 : tipo === 'norte' ? 92 : 122
      const vx = x + (C - w) / 2
      const vy = y + (alta ? 56 : 66)
      if (tipo === 'estuco') p.rect(vx - 24, vy - 34, w + 48, 13, { color: 'rgb(255 255 255 / 0.55)', alto: 0.85 }) // dintel
      ventana(p, r, vx, vy, w, h, { marco, grosor: tipo === 'norte' ? 6 : 12, hojas: 2, travesano: tipo !== 'norte', noche })
      if (alta) {
        // balcón de fierro forjado
        p.rect(vx - 20, vy + h + 2, w + 40, 12, { color: '#cfc7b8', alto: 0.95, rug: 0.8 })
        for (let i = 0; i <= 10; i++) p.rect(vx - 14 + i * ((w + 28) / 10) - 1.5, vy + h - 52, 3, 54, { color: '#23262a', alto: 1, rug: 0.4, luz: null })
        p.rect(vx - 18, vy + h - 56, w + 36, 5, { color: '#23262a', alto: 1, rug: 0.4, luz: null })
      } else alfeizar(p, vx - 20, vy + h + 12, w + 40, tipo === 'madera' ? '#e7dcc6' : '#ded8cc')
      if (tipo === 'madera' || (tipo === 'calamina' && fx % 2)) {
        // postigos
        const col = ['#2f5d4a', '#7a2f27', '#2d4a6b', '#6b4a24'][(r() * 4) | 0]
        for (const s of [-1, 1]) {
          const px = s < 0 ? vx - 46 : vx + w + 14
          p.rect(px, vy - 8, 32, h + 16, { color: col, alto: 0.86, rug: 0.7 })
          for (let i = 0; i < 9; i++) p.rect(px + 4, vy + i * ((h + 4) / 9), 24, 4, { color: 'rgb(0 0 0 / 0.28)', alto: 0.62 })
        }
      }
      p.rect(x, y + 250, C, 6, { color: 'rgb(0 0 0 / 0.07)', alto: 0.64 }) // unión entre pisos
    }
  return p.material({ fuerza: tipo === 'madera' ? 4 : 3 })
}

const TIENDAS = [
  ['ALMACÉN', '#b5342b', '#fff6e0'], ['PANADERÍA', '#d98a1f', '#3b1f08'], ['FARMACIA', '#1f8a4c', '#ffffff'], ['FERRETERÍA', '#1d4f8f', '#ffe14d'],
  ['CAFÉ', '#3f2a1e', '#f6dfb4'], ['LIBRERÍA', '#5b3a86', '#ffffff'], ['FRUTERÍA', '#3f8f2f', '#fff3b0'], ['PELUQUERÍA', '#c23b78', '#ffffff'],
]
/** Primer piso: 8 vitrinas con su letrero (arriba) y 8 entradas de casa (abajo). Celdas de 256 px. */
export function primerPiso(noche, tipo) {
  const r = azar(77)
  const p = new Pintor(1024, 1024, { luz: noche })
  const C = 256
  TIENDAS.forEach(([nombre, fondo, letra], i) => {
    const x = (i % 4) * C
    const y = Math.floor(i / 4) * C
    p.rect(x, y, C, C, { color: '#d9d2c5', alto: 0.5, rug: 0.88 })
    p.grano(900, r, { x, y, w: C, h: C, a: 0.1 })
    // vitrina
    const g = p.c.createLinearGradient(x, y + 74, x, y + 220)
    if (noche) (g.addColorStop(0, '#ffeabf'), g.addColorStop(1, '#c98a3f'))
    else (g.addColorStop(0, '#5c7182'), g.addColorStop(1, '#25313c'))
    p.rect(x + 14, y + 70, 142, 150, { color: '#33373c', alto: 0.78, rug: 0.45, luz: null })
    p.rect(x + 20, y + 76, 130, 138, { color: g, alto: 0.25, rug: 0.06, luz: noche ? '#ffd48a' : null })
    // lo que se ve adentro: repisas con cosas
    for (let f = 0; f < 3; f++) {
      p.c.fillStyle = 'rgb(40 28 18 / 0.75)'
      p.c.fillRect(x + 24, y + 122 + f * 32, 122, 4)
      for (let k = 0; k < 11; k++) {
        p.c.fillStyle = `hsl(${r() * 360} ${45 + r() * 30}% ${noche ? 48 : 40}%)`
        const h = 9 + r() * 14
        p.c.fillRect(x + 26 + k * 11, y + 122 + f * 32 - h, 8, h)
      }
    }
    // puerta
    p.rect(x + 168, y + 66, 74, 184, { color: '#2e2a26', alto: 0.78, rug: 0.5, luz: null })
    p.rect(x + 176, y + 76, 58, 120, { color: noche ? '#f5c67c' : '#33414d', alto: 0.3, rug: 0.08, luz: noche ? '#ffc777' : null })
    p.rect(x + 222, y + 158, 6, 26, { color: '#d9b55a', alto: 1, rug: 0.25 })
    // zócalo y letrero
    p.rect(x, y + 226, 160, 30, { color: '#8a8378', alto: 0.62, rug: 0.9 })
    p.rect(x + 4, y + 8, 248, 50, { color: fondo, alto: 0.95, rug: 0.5, luz: noche ? fondo : null })
    p.c.strokeStyle = letra
    p.c.globalAlpha = 0.6
    p.c.lineWidth = 2
    p.c.strokeRect(x + 9, y + 13, 238, 40)
    p.c.globalAlpha = 1
    for (const [c, ok] of [[p.c, true], [p.l, noche]]) {
      if (!ok || !c) continue
      c.fillStyle = letra
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = `900 ${nombre.length > 8 ? 30 : 34}px Archivo, system-ui, sans-serif`
      c.fillText(nombre, x + 128, y + 35, 226)
    }
  })
  // entradas de casa: muro del color de la casa, puerta y ventana con protección
  const muro = tipo === 'calamina' || tipo === 'madera' ? tipo : 'estuco'
  const q = new Pintor(1024, 512, { luz: false })
  MUROS[muro](q, r)
  p.c.drawImage(q.c.canvas, 0, 512)
  p.a.drawImage(q.a.canvas, 0, 0, 512, 256, 0, 512, 1024, 512)
  p.rect(0, 512, 1024, 512, { rug: 0.88, luz: null })
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * C
    const y = 512 + Math.floor(i / 4) * C
    const col = ['#5b2d1c', '#1f4d3a', '#2d3f66', '#7a4a22', '#3a3a3d', '#7d241f', '#28545c', '#6b5a2a'][i]
    p.rect(x + 22, y + 52, 92, 204, { color: '#f0eadd', alto: 0.8, rug: 0.7 })
    p.rect(x + 32, y + 62, 72, 194, { color: col, alto: 0.6, rug: 0.5 })
    for (const [px, py] of [[40, 74], [72, 74], [40, 160], [72, 160]]) p.rect(x + px, y + py, 24, 74, { color: 'rgb(0 0 0 / 0.22)', alto: 0.42 })
    p.rect(x + 92, y + 158, 7, 7, { color: '#e2c15e', alto: 1, rug: 0.2 })
    ventana(p, r, x + 146, y + 86, 84, 96, { marco: '#f0eadd', grosor: 9, hojas: 2, noche })
    for (let k = 0; k <= 6; k++) p.rect(x + 146 + k * 14 - 1.5, y + 80, 3, 108, { color: '#2a2c30', alto: 1, rug: 0.4, luz: null })
    p.rect(x, y + 232, 22, 24, { color: 'rgb(60 50 42 / 0.35)', alto: 0.66 })
    p.rect(x + 114, y + 232, 142, 24, { color: 'rgb(60 50 42 / 0.35)', alto: 0.66 })
  }
  return p.material({ fuerza: 3.2, repetir: false })
}

/** Techos: teja, zinc, tejuela de madera o losa con gravilla. */
export function techo(tipo) {
  const r = azar(41)
  const p = new Pintor(512, 512)
  if (tipo === 'zinc') {
    for (let x = 0; x < 512; x += 32) {
      const g = p.a.createLinearGradient(x, 0, x + 32, 0)
      g.addColorStop(0, gris(0.3))
      g.addColorStop(0.5, gris(0.7))
      g.addColorStop(1, gris(0.3))
      p.a.fillStyle = g
      p.a.fillRect(x, 0, 32, 512)
    }
    p.rect(0, 0, 512, 512, { color: '#ffffff', rug: 0.42 })
    p.manchas(30, r, { a: 0.24, tam: 60, color: '140 72 34' })
    p.manchas(20, r, { a: 0.18, tam: 70, color: '70 78 84' })
    return p.material({ fuerza: 4, metalness: 0.45 })
  }
  if (tipo === 'plano') {
    p.rect(0, 0, 512, 512, { color: '#b7b3ab', alto: 0.5, rug: 0.95 })
    p.grano(26000, r, { a: 0.3, alto: 0.4, tam: 3 })
    p.manchas(16, r, { a: 0.2, tam: 110, color: '50 50 50' })
    return p.material({ fuerza: 2 })
  }
  const alto = tipo === 'teja' ? 42.66 : 32
  const ancho = tipo === 'teja' ? 32 : 42.66
  p.rect(0, 0, 512, 512, { color: tipo === 'teja' ? '#6d2f1c' : '#4a3a2c', alto: 0.1, rug: 0.88 })
  for (let f = 0; f * alto < 511; f++)
    for (let k = -1; k * ancho < 512; k++) {
      const x = k * ancho + (f % 2 && tipo !== 'teja' ? ancho / 2 : 0)
      const y = f * alto
      const t = r()
      p.c.fillStyle = tipo === 'teja' ? `hsl(${12 + t * 9} ${46 + t * 14}% ${36 + t * 15}%)` : `hsl(${26 + t * 8} ${18 + t * 14}% ${28 + t * 18}%)`
      p.c.fillRect(x + 1, y, ancho - 2, alto - 1)
      const g = tipo === 'teja' ? p.a.createLinearGradient(x, 0, x + ancho, 0) : p.a.createLinearGradient(0, y, 0, y + alto)
      g.addColorStop(0, gris(tipo === 'teja' ? 0.2 : 0.3))
      g.addColorStop(tipo === 'teja' ? 0.5 : 0.95, gris(0.85))
      g.addColorStop(1, gris(0.2))
      p.a.fillStyle = g
      p.a.fillRect(x + 1, y, ancho - 2, alto - 1)
      p.c.fillStyle = 'rgb(0 0 0 / 0.34)'
      p.c.fillRect(x, y + alto - 5, ancho, 5)
    }
  p.manchas(18, r, { a: 0.16, tam: 70, color: '50 62 34' })
  return p.material({ fuerza: 4.5 })
}

export function asfalto() {
  const r = azar(9)
  const p = new Pintor(1024, 1024)
  p.rect(0, 0, 1024, 1024, { color: '#5a5d61', alto: 0.5, rug: 0.86 })
  p.manchas(40, r, { a: 0.16, tam: 150, color: '20 20 22' })
  p.manchas(24, r, { a: 0.1, tam: 120, color: '170 165 155' })
  p.grano(60000, r, { a: 0.34, alto: 0.42, tam: 2.4 })
  // parches y grietas selladas
  for (let i = 0; i < 4; i++) {
    const x = r() * 800
    const y = r() * 800
    p.rect(x, y, 90 + r() * 130, 70 + r() * 120, { color: 'rgb(38 40 43 / 0.42)', rug: 0.78 })
  }
  for (let i = 0; i < 9; i++) {
    let x = r() * 1024
    let y = r() * 1024
    let a = r() * 6.28
    for (const g of [p.c, p.a]) {
      g.beginPath()
      g.moveTo(x, y)
    }
    for (let k = 0; k < 16; k++) {
      a += (r() - 0.5) * 1.1
      x += Math.cos(a) * 22
      y += Math.sin(a) * 22
      p.c.lineTo(x, y)
      p.a.lineTo(x, y)
    }
    p.c.strokeStyle = 'rgb(22 23 26 / 0.7)'
    p.c.lineWidth = 3
    p.c.stroke()
    p.a.strokeStyle = gris(0.2)
    p.a.lineWidth = 3
    p.a.stroke()
  }
  return p.material({ fuerza: 1.5 })
}

export function vereda(plaza) {
  const r = azar(13)
  const p = new Pintor(512, 512)
  const n = plaza ? 4 : 8
  const t = 512 / n
  p.rect(0, 0, 512, 512, { color: '#8d877c', alto: 0.2, rug: 0.95 })
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = r()
      const c = plaza ? ((x + y) % 2 ? [198, 178, 150] : [176, 150, 124]) : [186, 181, 171]
      p.rect(x * t + 2, y * t + 2, t - 4, t - 4, { color: `rgb(${c.map((v) => (v + (k - 0.5) * 22) | 0).join(' ')})`, alto: 0.62 + k * 0.1, rug: 0.78 + k * 0.16 })
      if (!plaza) for (let i = 1; i < 4; i++) p.rect(x * t + 2, y * t + (i * t) / 4, t - 4, 1.6, { color: 'rgb(60 55 48 / 0.22)', alto: 0.45 })
    }
  p.grano(16000, r, { a: 0.18, alto: 0.12 })
  p.manchas(16, r, { a: 0.13, tam: 70 })
  return p.material({ fuerza: 2 })
}

export function pasto(seco) {
  const r = azar(23)
  const p = new Pintor(512, 512)
  p.rect(0, 0, 512, 512, { color: '#ffffff', alto: 0.4, rug: 0.97 })
  if (seco) {
    p.grano(30000, r, { a: 0.26, alto: 0.4, tam: 4 })
    p.manchas(30, r, { a: 0.16, tam: 60, color: '120 80 40' })
    return p.material({ fuerza: 2 })
  }
  for (let i = 0; i < 26000; i++) {
    const x = r() * 512
    const y = r() * 512
    const l = 4 + r() * 9
    const a = -1.57 + (r() - 0.5) * 1.5
    const k = r()
    p.c.strokeStyle = k > 0.5 ? `rgb(255 255 214 / ${0.12 + r() * 0.22})` : `rgb(18 44 6 / ${0.12 + r() * 0.26})`
    p.c.lineWidth = 1.2
    p.c.beginPath()
    p.c.moveTo(x, y)
    p.c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    p.c.stroke()
    if (i % 3 === 0) {
      p.a.strokeStyle = gris(0.3 + r() * 0.7)
      p.a.lineWidth = 1.6
      p.a.beginPath()
      p.a.moveTo(x, y)
      p.a.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      p.a.stroke()
    }
  }
  return p.material({ fuerza: 2.4 })
}

/** Olitas: solo el mapa de normales (suma de ondas que calzan al repetirse). */
export function normalAgua() {
  const L = 256
  const r = azar(3)
  const ondas = Array.from({ length: 26 }, () => {
    const k = 1 + ((r() * 9) | 0)
    const j = (((r() * 2 - 1) * 9) | 0) || 1
    return [k * (r() > 0.5 ? 1 : -1), j, r() * 6.28, 1 / Math.hypot(k, j)]
  })
  const alto = new Float32Array(L * L)
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++) {
      let s = 0
      for (const [a, b, f, m] of ondas) s += Math.sin(((a * x + b * y) / L) * 6.2832 + f) * m
      alto[y * L + x] = s
    }
  const c = document.createElement('canvas')
  c.width = c.height = L
  const g = c.getContext('2d')
  const o = g.createImageData(L, L)
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++) {
      const A = (i, j) => alto[((j + L) % L) * L + ((i + L) % L)]
      const dx = (A(x - 1, y) - A(x + 1, y)) * 2.4
      const dy = (A(x, y + 1) - A(x, y - 1)) * 2.4
      const n = 1 / Math.hypot(dx, dy, 1)
      o.data.set([(dx * n * 0.5 + 0.5) * 255, (dy * n * 0.5 + 0.5) * 255, (n * 0.5 + 0.5) * 255, 255], (y * L + x) * 4)
    }
  g.putImageData(o, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Una rama con hojas (transparente), para armar copas de árbol creíbles. `tipo`: hoja, aguja, palma. */
export function follaje(tipo, noche) {
  const r = azar(tipo === 'hoja' ? 61 : tipo === 'aguja' ? 62 : 63)
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const o = noche ? 0.8 : 1
  if (tipo === 'palma') {
    // una hoja de palmera: nervio al centro y folíolos a los lados (la base queda abajo)
    g.lineCap = 'round'
    for (let i = 0; i < 46; i++) {
      const y = 250 - i * 5.3
      const l = Math.sin((i / 46) * 2.5 + 0.45) * 104
      for (const s of [-1, 1]) {
        g.strokeStyle = `hsl(${88 + r() * 18} ${38 + r() * 14}% ${(24 + r() * 18) * o}%)`
        g.lineWidth = 4.2
        g.beginPath()
        g.moveTo(128, y)
        g.quadraticCurveTo(128 + s * l * 0.6, y - 16, 128 + s * l, y + 10 + r() * 14)
        g.stroke()
      }
    }
    g.strokeStyle = `hsl(70 40% ${34 * o}%)`
    g.lineWidth = 6
    g.beginPath()
    g.moveTo(128, 254)
    g.lineTo(128, 8)
    g.stroke()
  } else {
    const n = tipo === 'aguja' ? 560 : 330
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283
      const d = Math.sqrt(r()) * 112
      const x = 128 + Math.cos(a) * d
      const y = 128 + Math.sin(a) * d
      const luz = 0.72 + 0.4 * (1 - y / 256) + r() * 0.2
      g.save()
      g.translate(x, y)
      g.rotate(r() * 6.283)
      if (tipo === 'aguja') {
        g.fillStyle = `hsl(${120 + r() * 22} ${30 + r() * 12}% ${20 * luz * o + 3}%)`
        for (let k = -3; k <= 3; k++) {
          g.save()
          g.rotate(k * 0.24)
          g.fillRect(0, -1.1, 25, 2.2)
          g.restore()
        }
      } else {
        g.fillStyle = `hsl(${78 + r() * 26} ${40 + r() * 16}% ${28 * luz * o + 3}%)`
        g.beginPath()
        g.ellipse(0, 0, 12.5, 7, 0, 0, 7)
        g.fill()
        g.strokeStyle = 'rgb(255 255 200 / 0.16)'
        g.beginPath()
        g.moveTo(-11, 0)
        g.lineTo(11, 0)
        g.stroke()
      }
      g.restore()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Una bocanada suave (humo, espuma, polvo) o una llama. */
export function bocanada(tipo) {
  const r = azar(tipo === 'llama' ? 71 : 72)
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.283
    const d = r() * (tipo === 'llama' ? 18 : 30)
    const x = 64 + Math.cos(a) * d
    const y = tipo === 'llama' ? 112 - i * 3.6 + r() * 8 : 64 + Math.sin(a) * d
    const t = tipo === 'llama' ? 30 * (1 - i / 34) : 16 + r() * 18
    const q = g.createRadialGradient(x, y, 0, x, y, t)
    const v = 200 + ((r() * 55) | 0)
    q.addColorStop(0, `rgb(${v} ${v} ${v} / ${tipo === 'llama' ? 0.3 : 0.2})`)
    q.addColorStop(1, `rgb(${v} ${v} ${v} / 0)`)
    g.fillStyle = q
    g.fillRect(x - t, y - t, 2 * t, 2 * t)
  }
  const t = new THREE.CanvasTexture(c)
  return t
}
