// Correos con Resend (https://resend.com). Inactivo hasta que exista RESEND_API_KEY. CORREO_DESDE es opcional
// (una dirección de un dominio verificado en Resend).
//
// Privacidad: al crear la cuenta el correo de la persona se usa una vez, para la bienvenida, y no se guarda.
// Solo se guarda (cifrado) si ella pide los consejos y lo confirma: ver correos.js.
const APP = 'https://zumichile.com/app/'
export const SITIO = 'https://zumichile.com'

// La dirección de prueba de Resend (…@resend.dev) solo entrega al dueño de la cuenta: con ella, o sin
// CORREO_DESDE, se envía desde el dominio propio, que ya está verificado en Resend.
const PROPIO = 'ZUMI <hola@zumichile.com>'
export const remitente = () => {
  const d = process.env.CORREO_DESDE?.trim()
  return !d || /@resend\.dev>?$/i.test(d) ? PROPIO : d
}
// hola@zumichile.com no recibe correo: las respuestas van al contacto público de ZUMI (el de la política de privacidad).
const responderA = () => process.env.CORREO_RESPUESTA?.trim() || 'angeldeltaequipo@gmail.com'

export const correosActivos = () => Boolean(process.env.RESEND_API_KEY)

export const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
export const pila = (nombre) => String(nombre ?? '').trim().split(' ')[0] || 'Vecino'

const boton = ({ texto, url }, suave) =>
  `<a href="${escapar(url)}" style="display:inline-block;background:${suave ? '#ffffff' : '#a63f14'};color:${suave ? '#a63f14' : '#ffffff'};border:2px solid #a63f14;font-weight:bold;font-size:17px;text-decoration:none;padding:13px 26px;border-radius:999px">${escapar(texto)}</a>`

/** La plantilla de todos los correos: foto de ZUMI, título, puntos, botón y pie. Devuelve { asunto, html, texto }. */
export function armarCorreo({ asunto, resumen = '', foto = 'mezclilla-dia', titulo, saludo, intro, puntos = [], nota, boton: b, extra, pie = [], baja }) {
  const filas = puntos
    .map(([t, d]) => `<tr><td style="padding:0 0 14px;font-size:16px;line-height:1.5;color:#3b3029"><b style="color:#14202c">${escapar(t)}</b><br>${escapar(d)}</td></tr>`)
    .join('')
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(asunto)}</title></head>
<body style="margin:0;background:#fff6ea;font-family:Arial,Helvetica,sans-serif;color:#14202c">
<div style="display:none;max-height:0;overflow:hidden">${escapar(resumen)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6ea"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #eadfd1;border-radius:20px;overflow:hidden">
<tr><td><img src="${SITIO}/correo/${foto}.jpg" width="560" alt="ZUMI, el panda rojo" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:26px 26px 0"><h1 style="margin:0;font-size:26px;line-height:1.2;color:#14202c">${escapar(titulo)}</h1>
<p style="margin:12px 0 0;font-size:17px;line-height:1.5;color:#3b3029">${saludo ? `${escapar(saludo)} ` : ''}${escapar(intro)}</p></td></tr>
${filas ? `<tr><td style="padding:20px 26px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table></td></tr>` : ''}
${nota ? `<tr><td style="padding:4px 26px 0"><p style="margin:0;padding:12px 14px;background:#fff6ea;border-radius:12px;font-size:15px;line-height:1.5;color:#3b3029">${escapar(nota)}</p></td></tr>` : ''}
${b ? `<tr><td style="padding:22px 26px 0" align="center">${boton(b)}</td></tr>` : ''}
${extra ? `<tr><td style="padding:26px 26px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e4f3fb;border-radius:14px"><tr><td align="center" style="padding:18px"><p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#14202c"><b>${escapar(extra.titulo)}</b><br>${escapar(extra.texto)}</p>${boton(extra.boton, true)}</td></tr></table></td></tr>` : ''}
<tr><td style="padding:26px;font-size:13px;line-height:1.6;color:#5b6670;text-align:center">${pie.map(escapar).join('<br>')}${baja ? `<br><a href="${escapar(baja)}" style="color:#5b6670">Dejar de recibir estos correos</a>` : ''}<br><a href="${SITIO}/privacidad.html" style="color:#5b6670">Privacidad</a></td></tr>
</table></td></tr></table></body></html>`
  const texto = [
    titulo, '', `${saludo ? `${saludo} ` : ''}${intro}`, '',
    ...puntos.map(([t, d]) => `- ${t}: ${d}`),
    ...(nota ? ['', nota] : []),
    ...(b ? ['', `${b.texto}: ${b.url}`] : []),
    ...(extra ? ['', `${extra.titulo} ${extra.texto}`, `${extra.boton.texto}: ${extra.boton.url}`] : []),
    '', ...pie,
    ...(baja ? [`Dejar de recibir estos correos: ${baja}`] : []),
    `Privacidad: ${SITIO}/privacidad.html`,
  ].join('\n')
  return { asunto, html, texto }
}

const EMERGENCIAS = 'Emergencias: 131 SAMU · 132 Bomberos · 133 Carabineros.'

/** Bienvenida. Con `alta` (enlace para pedir los consejos) ofrece la serie; sin él, solo saluda. */
export function correoBienvenida(nombre, { alta } = {}) {
  const n = pila(nombre)
  return armarCorreo({
    asunto: `¡Bienvenido a ZUMI, ${n}!`,
    resumen: 'Tu cuenta está lista. Tres cosas para empezar.',
    titulo: `¡Hola, ${n}!`,
    intro: 'Soy ZUMI. Ya tienes tu cuenta: puedes conversar con tus vecinos, reportar lo que pasa en tu calle y recibir avisos de alertas. Tres cosas para empezar:',
    puntos: [
      ['1. Activa las notificaciones', 'Así te aviso de las alertas de tu comuna.'],
      ['2. Agrega tus contactos de emergencia', 'Están en el botón rojo SOS.'],
      ['3. Tócame y pregúntame', 'Te cuento el clima en voz alta.'],
    ],
    boton: { texto: 'Abrir ZUMI', url: APP },
    extra: alta && {
      titulo: '¿Te mando consejos?',
      texto: 'Cinco correos cortos para dejar todo preparado y después uno al mes. Te sales cuando quieras.',
      boton: { texto: 'Sí, quiero los consejos', url: alta },
    },
    pie: [EMERGENCIAS, alta ? 'No guardamos tu correo. Si no pides los consejos, no te escribiremos más por aquí.' : 'No guardamos tu correo.'],
  })
}

/** Para quien pide los consejos desde Ajustes: confirma que el correo es suyo. */
export function correoConfirmar(nombre, { alta }) {
  return armarCorreo({
    asunto: 'Confirma que quieres los consejos de ZUMI',
    resumen: 'Un toque y quedas en la lista.',
    titulo: 'Falta un toque',
    saludo: `Hola, ${pila(nombre)}.`,
    intro: 'Pediste recibir mis consejos en este correo: cinco cortos para dejar todo preparado y después uno al mes.',
    boton: { texto: 'Sí, quiero los consejos', url: alta },
    pie: ['Si no fuiste tú, ignora este mensaje: no te escribiremos más.'],
  })
}

/** Un consejo de la serie o del mes. */
export const correoConsejo = (nombre, c, { baja }) =>
  armarCorreo({
    boton: { texto: 'Abrir ZUMI', url: APP },
    nota: 'Más recomendaciones oficiales en senapred.cl.',
    ...c,
    saludo: `Hola, ${pila(nombre)}.`,
    baja,
    pie: ['Este correo no es una alerta: las alertas te llegan por la app.', EMERGENCIAS, 'Lo recibes porque pediste los consejos de ZUMI.'],
  })

/** Envía un correo. Nunca lanza: un correo que falla no debe impedir que la persona entre. */
export async function enviarCorreo({ para, asunto, html, texto, baja, unico }, { fetchFn = fetch } = {}) {
  if (!correosActivos() || !para) return { enviado: false }
  try {
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        ...(unico ? { 'Idempotency-Key': unico } : {}), // si se repite el intento, Resend no lo manda dos veces
      },
      body: JSON.stringify({
        from: remitente(), to: [para], reply_to: responderA(), subject: asunto, html, text: texto,
        ...(baja ? { headers: { 'List-Unsubscribe': `<${baja}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    })
    if (!r.ok) console.error('Resend respondió', r.status)
    return { enviado: r.ok, estado: r.status }
  } catch (e) {
    console.error('Correo falló:', e.message)
    return { enviado: false }
  }
}
