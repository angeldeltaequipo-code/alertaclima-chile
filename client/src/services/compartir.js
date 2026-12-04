// «Comparte el clima con ZUMI»: arma una tarjeta vertical (formato historia, 1080×1920) con ZUMI en
// su escena, la temperatura, el cielo y lo que dice ZUMI, lista para X, WhatsApp, Instagram o TikTok.
// Todo se dibuja en el teléfono; si el teléfono no puede compartir imágenes, la descarga.
import { POSTER } from './zumiVideos'

const cargar = (src) =>
  new Promise((ok, mal) => {
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => ok(i)
    i.onerror = mal
    i.src = src
  })

function envolver(g, texto, x, y, ancho, alto) {
  const palabras = String(texto).split(/\s+/)
  let linea = ''
  let n = 0
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p
    if (g.measureText(prueba).width > ancho && linea) {
      g.fillText(linea, x, y + n * alto)
      linea = p
      n += 1
      if (n >= 4) return
    } else linea = prueba
  }
  if (linea) g.fillText(linea, x, y + n * alto)
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]
const FUENTE = (peso, px) => `${peso} ${px}px Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`

function pildora(g, x, y, texto, { fondo = 'rgba(255,255,255,.14)', color = '#fff', px = 40, peso = 600 } = {}) {
  g.font = FUENTE(peso, px)
  const w = g.measureText(texto).width + px * 1.1
  const h = px * 1.75
  g.fillStyle = fondo
  g.beginPath()
  g.roundRect(x, y, w, h, h / 2)
  g.fill()
  g.fillStyle = color
  g.textBaseline = 'middle'
  g.fillText(texto, x + px * 0.55, y + h / 2 + px * 0.04)
  g.textBaseline = 'alphabetic'
  return w
}

/**
 * La tarjeta del día (1080×1920, formato historia): ZUMI en su escena, la fecha, la temperatura grande,
 * el cielo, máx/mín, lluvia o alerta si hay, y su frase en un globo. Abajo, cómo conseguir la app.
 */
export async function tarjetaClima({
  escena = 'sala',
  comuna,
  temperatura,
  texto,
  max,
  min,
  frase,
  lluvia = null,
  alerta = null,
  fecha = new Date(),
}) {
  const W = 1080
  const H = 1920
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  try {
    await document.fonts?.load?.('800 64px Inter')
  } catch {
    /* sin la fuente, usa la del sistema */
  }
  const fondo = await cargar(POSTER(escena))
  // la escena cubre todo, ZUMI un poco más arriba del centro
  const k = Math.max(W / fondo.width, H / fondo.height)
  const fw = fondo.width * k
  const fh = fondo.height * k
  g.drawImage(fondo, (W - fw) / 2, (H - fh) * 0.3, fw, fh)

  // velos arriba y abajo para que el texto se lea sobre cualquier escena
  let v = g.createLinearGradient(0, 0, 0, 720)
  v.addColorStop(0, 'rgba(8,6,4,.86)')
  v.addColorStop(0.55, 'rgba(8,6,4,.45)')
  v.addColorStop(1, 'rgba(8,6,4,0)')
  g.fillStyle = v
  g.fillRect(0, 0, W, 720)
  v = g.createLinearGradient(0, H - 820, 0, H)
  v.addColorStop(0, 'rgba(8,6,4,0)')
  v.addColorStop(0.4, 'rgba(8,6,4,.86)')
  v.addColorStop(1, 'rgba(8,6,4,.97)')
  g.fillStyle = v
  g.fillRect(0, H - 820, W, 820)

  // cabecera: fecha y comuna
  const d = fecha
  const fechaTxt = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`
  g.fillStyle = 'rgba(255,255,255,.78)'
  g.font = FUENTE(600, 40)
  g.fillText(fechaTxt.charAt(0).toUpperCase() + fechaTxt.slice(1), 72, 128)
  g.fillStyle = '#fff'
  g.font = FUENTE(800, 72)
  g.fillText(comuna ?? 'Chile', 72, 216)

  // temperatura grande y cielo
  const t = Number.isFinite(temperatura) ? `${Math.round(temperatura)}°` : '—'
  g.font = FUENTE(900, 280)
  g.fillText(t, 56, 470)
  const anchoT = g.measureText(t).width
  g.fillStyle = 'rgba(255,255,255,.92)'
  g.font = FUENTE(700, 52)
  envolver(g, texto ?? '', 56 + anchoT + 28, 360, W - (56 + anchoT + 28) - 60, 62)

  // píldoras: máx/mín, lluvia, alerta
  let x = 72
  const y = 530
  if (max != null && min != null) x += pildora(g, x, y, `↑ ${Math.round(max)}°  ↓ ${Math.round(min)}°`) + 18
  if (lluvia != null && lluvia >= 20)
    x += pildora(g, x, y, `☔ ${Math.round(lluvia)} % de lluvia`, { fondo: 'rgba(90,160,255,.28)' }) + 18
  if (alerta) pildora(g, 72, y + 92, `⚠ ${alerta}`, { fondo: 'rgba(255,196,0,.9)', color: '#1c1208', peso: 800 })

  // globo con lo que dice ZUMI
  if (frase) {
    const alto = 330
    const yG = H - 700
    g.fillStyle = 'rgba(255,255,255,.97)'
    g.beginPath()
    g.roundRect(60, yG, W - 120, alto, 52)
    g.fill()
    // piquito del globo hacia ZUMI
    g.beginPath()
    g.moveTo(W / 2 - 34, yG + 2)
    g.lineTo(W / 2, yG - 40)
    g.lineTo(W / 2 + 34, yG + 2)
    g.fill()
    g.fillStyle = '#c8501f'
    g.font = FUENTE(800, 34)
    g.fillText('ZUMI', 112, yG + 74)
    g.fillStyle = '#1c1208'
    g.font = FUENTE(600, 50)
    envolver(g, frase, 112, yG + 150, W - 224, 66)
  }

  // pie: cómo tenerlo
  g.fillStyle = '#fff'
  g.font = FUENTE(900, 60)
  g.fillText('Pregúntale a ZUMI', 72, H - 200)
  g.fillStyle = 'rgba(255,255,255,.78)'
  g.font = FUENTE(600, 40)
  g.fillText('Gratis en zumichile.com', 72, H - 128)

  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.9))
}

export const URL_APP = 'https://zumichile.com/app/'
const URL_TARJETA = 'https://zumichile.com/app/?de=tarjeta'

/** Comparte la tarjeta (con imagen si el teléfono puede); si no, la descarga. */
export async function compartirClima(datos) {
  const blob = await tarjetaClima(datos)
  const archivo = new File([blob], `zumi-${(datos.comuna ?? 'clima').toLowerCase().replace(/\s+/g, '-')}.jpg`, { type: 'image/jpeg' })
  const texto = `${datos.comuna}: ${Math.round(datos.temperatura)}° y ${String(datos.texto ?? '').toLowerCase()}.${datos.alerta ? ` Ojo: ${datos.alerta}.` : ''} ${datos.frase ? `ZUMI dice: «${datos.frase}» ` : ''}`
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], text: `${texto}${URL_TARJETA}`, title: 'El clima con ZUMI' })
      return 'compartido'
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = archivo.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'descargado'
}

/** Publicar en X (con texto y enlace; la imagen se adjunta a mano si se descargó). */
export const enlaceX = (datos) =>
  `https://x.com/intent/post?text=${encodeURIComponent(`${datos.comuna}: ${Math.round(datos.temperatura)}° y ${String(datos.texto ?? '').toLowerCase()} 🌦️ El clima de Chile con ZUMI 🐼`)}&url=${encodeURIComponent(URL_APP)}`
