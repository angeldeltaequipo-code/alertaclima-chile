import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { crearApp, origenesPermitidos } from './app.js'
import { pool } from './db/pool.js'
import { limpiarVencidos } from './services/reportes.js'
import { leerSesion, usuarioPorId } from './services/cuentas.js'
import { precalentar, usarBaseDeVoz } from './services/voz/index.js'
import { alActualizar, iniciarSenapred } from './services/senapred.js'
import { avisarSenapred } from './services/avisos-senapred.js'
import { revisarHeladas } from './services/heladas.js'
import { enviarConsejos } from './services/correos.js'
import { enviarBuenosDias } from './services/buenos-dias.js'
import { avisarSismos } from './services/avisos-sismos.js'
import { precalentarVoz } from './services/voz/precalentar.js'
import { metricasPg } from './services/metricas.js'

const PUERTO = Number(process.env.PORT ?? 3000)

let io
const emitir = (evento, reporte) => io?.to(`comuna:${reporte.comuna_cut}`).emit(evento, reporte)

// Cambios en alertas oficiales: se avisa a cada comuna afectada para que la app vuelva a consultar.
const avisarComunas = (cuts) => {
  for (const cut of cuts) io?.to(`comuna:${cut}`).emit('alerta:cambio', { comuna: cut })
}

// Chat: una sala por comuna (`chat:CUT`), solo para personas con sesión.
const emitirChat = (cut, evento, datos) => io?.to(`chat:${cut}`).emit(evento, datos)

const app = crearApp({ emitir, avisarComunas, emitirChat })
const http = createServer(app)

// Tiempo real: una sala por comuna (CUT). Cada cliente sigue una sola comuna a la vez.
// Mensajes del socket chicos (aquí nunca viajan archivos) y con límite de ritmo por conexión:
// un cliente que inunda de eventos se desconecta.
io = new Server(http, { cors: { origin: origenesPermitidos() }, maxHttpBufferSize: 4e3 })
io.on('connection', (socket) => {
  let eventos = 0
  const ritmo = setInterval(() => (eventos = 0), 10000)
  socket.on('disconnect', () => clearInterval(ritmo))
  socket.use((_, siguiente) => (++eventos > 30 ? socket.disconnect(true) : siguiente()))
  socket.on('seguir-comuna', (cut) => {
    if (typeof cut !== 'string' || !/^\d{5}$/.test(cut)) return
    for (const sala of socket.rooms) if (sala.startsWith('comuna:')) socket.leave(sala)
    socket.join(`comuna:${cut}`)
  })
  // Entrar al chat de una comuna: exige una sesión válida.
  socket.on('chat:unirse', async ({ cut, sesion } = {}, responder) => {
    const fin = typeof responder === 'function' ? responder : () => {}
    if (typeof cut !== 'string' || !/^\d{5}$/.test(cut)) return fin({ ok: false })
    const id = leerSesion(sesion)
    const u = id && (await usuarioPorId(pool, id).catch(() => null))
    if (!u || u.bloqueado) return fin({ ok: false })
    for (const sala of socket.rooms) if (sala.startsWith('chat:')) socket.leave(sala)
    await socket.join(`chat:${cut}`)
    const n = io.sockets.adapter.rooms.get(`chat:${cut}`)?.size ?? 1
    io.to(`chat:${cut}`).emit('chat:presentes', { n })
    fin({ ok: true, presentes: n })
  })
  socket.on('chat:salir', () => {
    for (const sala of socket.rooms) if (sala.startsWith('chat:')) socket.leave(sala)
  })
})

let vigiaSismos = null
// Limpieza periódica de reportes muy antiguos.
const limpieza = setInterval(
  () => limpiarVencidos(pool).catch((e) => console.error('Limpieza falló:', e.message)),
  6 * 60 * 60 * 1000,
)

http.listen(PUERTO, () => {
  console.log(`AlertaClima API escuchando en el puerto ${PUERTO}`)
  usarBaseDeVoz(pool) // los audios de ZUMI se guardan en la base (se generan una sola vez)
  if (process.env.NODE_ENV !== 'test') {
    // alertas oficiales de SENAPRED cada 3 minutos; las nuevas se notifican solas al teléfono
    alActualizar((alertas) =>
      avisarSenapred(pool, alertas).then((r) => r.length && console.log('Avisos SENAPRED enviados:', JSON.stringify(r))),
    )
    iniciarSenapred()
    // sismos fuertes (5 o más) cerca de las comunas de cada persona: se revisan cada 2 minutos
    const revisarSismos = () =>
      avisarSismos(pool)
        .then((r) => r.length && console.log('Avisos de sismo enviados:', JSON.stringify(r)))
        .catch((e) => console.error('Avisos de sismo fallaron:', e.message))
    setTimeout(revisarSismos, 20_000)
    // los eventos de comportamiento detallados se guardan 180 días
    setInterval(() => metricasPg(pool).podar().catch((e) => console.error('Podar eventos:', e.message)), 24 * 3600_000).unref?.()
    // voz de las respuestas de la memoria, lista de antemano (en segundo plano, de a una)
    setTimeout(() => precalentarVoz().catch((e) => console.error('Precalentar voz:', e.message)), 90_000)
    vigiaSismos = setInterval(revisarSismos, 2 * 60_000)
    // buenos días: a las 7 de la mañana (hora de Chile), una vez por teléfono
    setInterval(() => enviarBuenosDias(pool).then((r) => r.enviados && console.log('Buenos días:', JSON.stringify(r))).catch((e) => console.error('Buenos días:', e.message)), 10 * 60_000).unref?.()
    // consejos de ZUMI por correo, solo a quienes los pidieron (entre las 10 y las 20 h)
    setInterval(() => enviarConsejos(pool).then((r) => (r.enviados || r.fallidos) && console.log('Consejos por correo:', JSON.stringify(r))).catch((e) => console.error('Consejos por correo:', e.message)), 15 * 60_000).unref?.()
    // heladas: a las 20–21 h mira la mínima de la noche; a las 2–4 h confirma con la temperatura real
    setInterval(() => revisarHeladas(pool).then((r) => r.avisos && console.log('Avisos de helada:', JSON.stringify(r))).catch((e) => console.error('Heladas:', e.message)), 30 * 60_000).unref?.()
  }
  precalentar() // voz de ZUMI lista para la primera frase
})

const cerrar = () => {
  clearInterval(limpieza)
  clearInterval(vigiaSismos)
  io.close()
  http.close(() => pool.end().finally(() => process.exit(0)))
}
process.on('SIGTERM', cerrar)
process.on('SIGINT', cerrar)
