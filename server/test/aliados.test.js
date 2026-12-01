import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asignarAliado, codigoDesde, crearAliado, listarAliados, normalizarCodigo, registrarVisita } from '../services/aliados.js'

test('códigos legibles: del nombre y la comuna, sin tildes ni palabras de relleno', () => {
  assert.equal(codigoDesde('Almacén Doña Rosa', 'Linares', () => 0.19), 'ROSA-LIN-27')
  assert.equal(codigoDesde('Pedro', 'Ñuñoa', () => 0), 'PEDRO-NUN-10')
  assert.equal(normalizarCodigo(' rosa-lin 27 '), 'ROSA-LIN27')
  assert.equal(normalizarCodigo('<script>'), 'SCRIPT')
})

test('crear aliado: valida y reintenta si el código ya existe', async () => {
  let n = 0
  const db = { query: async (sql, p) => ({ rows: ++n === 1 ? [] : [{ id: 3, codigo: p[0], nombre: p[1], tipo: p[2], comuna: p[3], contacto: p[4], comision: '0.200', activo: true, creado_en: new Date() }] }) }
  const a = await crearAliado(db, { nombre: 'Almacén Doña Rosa', comuna: 'Linares', contacto: '+56 9 1234 5678' })
  assert.match(a.codigo, /^ROSA-LIN-\d\d$/)
  assert.equal(a.comision, 0.2)
  assert.equal(n, 2)
  await assert.rejects(crearAliado(db, { nombre: 'X' }), /nombre/)
  await assert.rejects(crearAliado(db, { nombre: 'Rosa', comision: 0.9 }), /comisión/)
  await assert.rejects(crearAliado(db, { nombre: 'Rosa', tipo: 'banco' }), /Tipo/)
})

test('asignar: solo si la persona aún no tiene aliado (el primero que la trajo gana)', async () => {
  const q = []
  const db = { query: async (sql, p) => (q.push({ sql, p }), { rows: [{ codigo: 'ROSA-LIN-27', nombre: 'Almacén Doña Rosa' }] }) }
  assert.deepEqual(await asignarAliado(db, 7, 'rosa-lin-27'), { codigo: 'ROSA-LIN-27', nombre: 'Almacén Doña Rosa' })
  assert.match(q[0].sql, /aliado_id IS NULL/)
  assert.deepEqual(q[0].p, [7, 'ROSA-LIN-27'])
  assert.equal(await asignarAliado(db, null, 'X'), null)
})

test('visitas: cuenta el escaneo y no guarda quién escaneó', async () => {
  const q = []
  const db = { query: async (sql, p) => (q.push({ sql, p }), /INSERT/.test(sql) ? { rows: [{ aliado_id: 3 }] } : { rows: [{ nombre: 'Rosa' }] }) }
  assert.equal(await registrarVisita(db, 'ROSA-LIN-27'), 'Rosa')
  assert.deepEqual(q[0].p, ['ROSA-LIN-27'])
})

test('comisión del mes: 20 % de lo que pagan sus clientes (las anuales cuentan su monto / 12)', async () => {
  const db = { query: async () => ({ rows: [{ id: 3, codigo: 'ROSA-LIN-27', nombre: 'Rosa', tipo: 'almacen', comuna: 'Linares', contacto: null, comision: '0.200', activo: true, creado_en: new Date(), escaneos30: 40, cuentas: 12, pagando: 3, mensual: '9980.0' }] }) }
  const [a] = await listarAliados(db)
  assert.equal(a.ventasMesClp, 9980)
  assert.equal(a.comisionMesClp, 1996)
  assert.equal(a.cuentas, 12)
})
