import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { cifrar, confirmarAlta, darBienvenida, darDeBaja, descifrar, enlaceAlta, enlaceBaja, enviarConsejos, estadoConsejos, fichaBaja, leerBaja, pedirConsejos, planificar } from '../services/correos.js'
import { MESES, SERIE } from '../services/correos-contenido.js'
import { correoConsejo } from '../services/correo.js'

const DIA = 86400e3
const ficha = (url) => url.split('=').slice(1).join('=')
before(() => (process.env.RESEND_API_KEY = 're_prueba'))
after(() => delete process.env.RESEND_API_KEY)

test('contenido: 5 de serie y 12 meses, claves únicas y con foto publicada', () => {
  assert.equal(SERIE.length, 5)
  assert.deepEqual(MESES.map((m) => m.clave), Array.from({ length: 12 }, (_, i) => `mes-${String(i + 1).padStart(2, '0')}`))
  for (const c of [...SERIE, ...MESES]) {
    assert.ok(existsSync(new URL(`../../client/sitio/correo/${c.foto}.jpg`, import.meta.url)), `falta la foto ${c.foto}`)
    const m = correoConsejo('Ana <b>', c, { baja: enlaceBaja(7) })
    assert.match(m.html, /Dejar de recibir estos correos/)
    assert.match(m.texto, /#baja=7\./)
    assert.doesNotMatch(m.html, /undefined|<b>,/)
    assert.ok(c.asunto.length <= 60, c.asunto)
  }
})

test('el cifrado va y vuelve, no sirve para otro uso ni si se altera', () => {
  const s = cifrar('ana@correo.cl', 'guardado')
  assert.ok(!Buffer.from(s, 'base64url').toString('latin1').includes('ana@'))
  assert.equal(descifrar(s, 'guardado'), 'ana@correo.cl')
  assert.equal(descifrar(s, 'alta'), null)
  assert.equal(descifrar(s.slice(0, -4) + 'AAAA', 'guardado'), null)
  assert.equal(descifrar('x', 'guardado'), null)
})

test('la ficha de baja está firmada', () => {
  assert.equal(leerBaja(fichaBaja(12)), '12')
  assert.equal(leerBaja(fichaBaja(12).replace('12.', '13.')), null)
  assert.equal(leerBaja('12'), null)
  assert.equal(leerBaja(undefined), null)
})

test('calendario: serie en tres semanas y luego un correo al mes, según la época', () => {
  let ahora = new Date('2027-01-05T15:00:00Z')
  const claves = []
  for (let paso = 0; paso < 9; paso++) {
    const p = planificar({ usuarioId: '25', paso, ahora })
    claves.push(p.contenido.clave)
    assert.ok(p.proximo - ahora >= 3 * DIA)
    ahora = p.proximo
  }
  assert.deepEqual(claves, ['sos', 'familia', 'mochila', 'sismo', 'hablar', 'mes-02', 'mes-03', 'mes-04', 'mes-05'])
  const dic = planificar({ usuarioId: '3', paso: 9, ahora: new Date('2027-12-06T15:00:00Z') })
  assert.equal(dic.contenido.clave, 'mes-12')
  assert.equal(dic.proximo.toISOString().slice(0, 7), '2028-01')
})

test('pedir desde Ajustes: valida el correo y limita a tres al día', async () => {
  const db = { query: async () => ({ rows: [] }) }
  const enviados = []
  const enviar = async (m) => (enviados.push(m), { enviado: true })
  const u = { id: '900', nombre: 'Ana P.' }
  await assert.rejects(pedirConsejos(db, u, 'ana@', { enviar }), /incompleto/)
  for (let i = 0; i < 3; i++) await pedirConsejos(db, u, 'ana@correo.cl', { enviar })
  await assert.rejects(pedirConsejos(db, u, 'ana@correo.cl', { enviar }), /varios correos/)
  assert.equal(enviados.length, 3)
})

// Contra una base real (PRUEBA_DATABASE_URL): permiso, envíos, topes, bajas.
test('ciclo completo en Postgres', { skip: !process.env.PRUEBA_DATABASE_URL }, async () => {
  const { default: pg } = await import('pg')
  const db = new pg.Pool({ connectionString: process.env.PRUEBA_DATABASE_URL })
  try {
    await db.query('TRUNCATE usuarios, correos_conteo CASCADE')
    const { rows: [ana, beto] } = await db.query("INSERT INTO usuarios (google_sub, nombre) VALUES ('a', 'Ana P.'), ('b', 'Beto R.') RETURNING id, nombre")
    const salidas = []
    const enviar = async (m) => (salidas.push(m), { enviado: true, estado: 200 })

    await darBienvenida(db, ana, 'ana@correo.cl', { enviar })
    assert.equal((await db.query('SELECT 1 FROM correos_consejos')).rowCount, 0, 'la bienvenida no suscribe a nadie')
    const alta = ficha(salidas[0].html.match(/https:\/\/zumichile\.com\/correos\/#alta=[\w-]+/)[0])

    const t0 = Date.parse('2027-01-05T15:00:00Z')
    await confirmarAlta(db, alta, { ahora: t0 })
    await confirmarAlta(db, alta, { ahora: t0 + 5000 }) // tocar dos veces no reinicia
    assert.deepEqual(await estadoConsejos(db, ana.id), { disponible: true, activo: true, correo: 'a•••@correo.cl' })
    const { rows: [g] } = await db.query('SELECT correo_cifrado, proximo_en FROM correos_consejos')
    assert.ok(!g.correo_cifrado.includes('ana'))
    assert.equal(+g.proximo_en, t0 + DIA)
    await assert.rejects(confirmarAlta(db, alta, { ahora: Date.now() + 40 * DIA }), /venció/)
    await assert.rejects(confirmarAlta(db, ficha(enlaceAlta(999999, 'x@y.cl'))), /cuenta/)

    const op = { enviar, pausa: 0 }
    assert.equal((await enviarConsejos(db, { ...op, ahora: new Date(t0) })).enviados, 0, 'aún no toca')
    assert.equal((await enviarConsejos(db, { ...op, ahora: new Date('2027-01-07T06:00:00Z') })).enviados, 0, 'de madrugada no')
    const d1 = new Date(t0 + DIA + 60e3)
    assert.equal((await enviarConsejos(db, { ...op, ahora: d1 })).enviados, 1)
    assert.equal((await enviarConsejos(db, { ...op, ahora: d1 })).enviados, 0, 'no repite')
    assert.equal(salidas.at(-1).para, 'ana@correo.cl')
    assert.match(salidas.at(-1).asunto, /SOS/)
    assert.match(salidas.at(-1).baja, /api\/correos\/baja\?t=/)

    await confirmarAlta(db, ficha(enlaceAlta(beto.id, 'beto@correo.cl', t0)), { ahora: t0 })
    process.env.CORREOS_CONSEJOS_DIA = '1'
    assert.equal((await enviarConsejos(db, { ...op, ahora: d1 })).enviados, 0, 'respeta el tope del día')
    delete process.env.CORREOS_CONSEJOS_DIA
    await enviarConsejos(db, { pausa: 0, ahora: d1, enviar: async () => ({ enviado: false, estado: 429 }) })
    assert.equal((await db.query('SELECT fallos FROM correos_consejos WHERE usuario_id = $1', [beto.id])).rows[0].fallos, 0, 'sin cupo no cuenta como falla')
    let ahora = d1.getTime()
    for (let i = 0; i < 5; i++) await enviarConsejos(db, { pausa: 0, ahora: new Date((ahora += 6 * DIA)), enviar: async (m) => ({ enviado: m.para.startsWith('ana') }) })
    assert.equal((await estadoConsejos(db, beto.id)).activo, false, 'tras cinco fallas se borra')

    await darDeBaja(db, leerBaja(fichaBaja(ana.id)))
    assert.equal((await db.query('SELECT 1 FROM correos_consejos')).rowCount, 0)
    await confirmarAlta(db, ficha(enlaceAlta(ana.id, 'ana@correo.cl')))
    await db.query('DELETE FROM usuarios WHERE id = $1', [ana.id])
    assert.equal((await db.query('SELECT 1 FROM correos_consejos')).rowCount, 0, 'borrar la cuenta borra el correo')
  } finally {
    await db.end()
  }
})
