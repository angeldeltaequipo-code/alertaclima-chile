// Programa de aliados en el panel: crear almacenes y vendedores, ver cuántos escanean su QR, cuántas
// cuentas trajeron, cuántas pagan y la comisión del mes; imprimir el afiche con SU QR.
import { useEffect, useState } from 'react'
import { cambiarAliado, crearAliado, listarAliados } from '../../services/admin'

const clp = (n) => `$${Math.round(n ?? 0).toLocaleString('es-CL')}`
const enlace = (codigo) => `https://zumichile.com/z/?a=${encodeURIComponent(codigo)}`
const TIPOS = [
  ['almacen', 'Almacén'],
  ['vendedor', 'Vendedor'],
  ['oficina', 'Oficina'],
  ['otro', 'Otro'],
]
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** Afiche carta para imprimir, con el QR propio del aliado (se abre en otra pestaña y se imprime). */
async function imprimirAfiche(a) {
  const QR = await import('qrcode')
  const qr = await QR.toDataURL(enlace(a.codigo), { errorCorrectionLevel: 'M', margin: 1, width: 900 })
  // la imagen de ZUMI va incrustada: la pestaña del afiche no depende de la red al imprimir
  const zumi = await fetch(new URL(`${import.meta.env.BASE_URL}zumi/poses/ok.webp`, location.href))
    .then((r) => r.blob())
    .then((b) => new Promise((ok) => Object.assign(new FileReader(), { onload: (e) => ok(e.target.result) }).readAsDataURL(b)))
    .catch(() => '')
  const w = window.open('', '_blank')
  if (!w) return
  w.document.write(`<!doctype html><html lang="es-CL"><head><meta charset="utf-8"><title>Afiche ZUMI · ${esc(a.nombre)}</title>
<style>
@page{size:letter;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#3b0a0a}
.hoja{width:8.5in;height:11in;display:flex;flex-direction:column;overflow:hidden}
.arriba{background:#FDE047;padding:.6in .6in 0;position:relative;height:4.2in}
.arriba p{margin:0;font-size:18pt;font-weight:700}
.arriba h1{margin:.12in 0 0;font-size:46pt;line-height:.98;font-weight:900;letter-spacing:-1px;max-width:4.6in}
.arriba img{position:absolute;right:.45in;bottom:0;height:3.9in}
.medio{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.12in;text-align:center;padding:0 .6in}
.medio .qr{width:3.6in;height:3.6in}
.medio .t{font-size:30pt;font-weight:900;margin:0}
.medio .s{font-size:15pt;margin:0}
.abajo{background:#3b0a0a;color:#fff;padding:.3in .6in;font-size:15pt;display:flex;justify-content:space-between;align-items:center}
.abajo b{font-size:19pt}
.codigo{font-family:ui-monospace,Menlo,monospace;letter-spacing:1px}
.nota{font-size:9.5pt;color:#f3d6d6;margin-top:4px}
</style></head><body><div class="hoja">
<div class="arriba"><p>ZUMI · la app chilena gratis</p><h1>Te cuida cuando más importa.</h1>${zumi ? `<img src="${zumi}" alt="">` : ''}</div>
<div class="medio"><p class="t">Escanéalo y tenla gratis</p><img class="qr" src="${qr}" alt="Código QR de ZUMI"><p class="s">Alertas oficiales, temblores, SOS con alarma de auxilio y tu familia en el mapa.</p></div>
<div class="abajo"><div><b>${esc(a.nombre)}</b><div>Aliado ZUMI · código <span class="codigo">${esc(a.codigo)}</span></div><div class="nota">ZUMI no predice sismos: avisa cuando las fuentes oficiales publican. El SOS no reemplaza al 131, 132 ni 133.</div></div><div>zumichile.com</div></div>
</div><script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`)
  w.document.close()
}

export default function Aliados({ clave }) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState(null)
  const [nuevo, setNuevo] = useState({ nombre: '', tipo: 'almacen', comuna: 'Linares', contacto: '' })
  const [msg, setMsg] = useState(null)
  const cargar = () =>
    listarAliados(clave)
      .then((r) => setLista(r.aliados))
      .catch((e) => setError(e.message))
  useEffect(() => {
    cargar()
  }, [clave]) // eslint-disable-line react-hooks/exhaustive-deps

  const crear = async (e) => {
    e.preventDefault()
    setMsg(null)
    try {
      const { aliado } = await crearAliado(clave, nuevo)
      setMsg(`Listo: ${aliado.nombre}, código ${aliado.codigo}. Imprime su afiche.`)
      setNuevo({ ...nuevo, nombre: '', contacto: '' })
      cargar()
    } catch (err) {
      setMsg(err.message)
    }
  }
  const alternar = async (a) => {
    await cambiarAliado(clave, a.id, { activo: !a.activo }).catch((err) => setMsg(err.message))
    cargar()
  }

  if (error) return <p className="text-peligro">Aliados: {error}</p>
  const total = (lista ?? []).reduce((s, a) => s + a.comisionMesClp, 0)
  return (
    <section>
      <h2 className="mb-1 text-[20px] font-bold">Aliados (almacenes y vendedores)</h2>
      <p className="mb-3 text-[15px] text-texto-2">
        Cada aliado tiene su QR. Quien entra por él y crea su cuenta queda asignado a ese aliado para siempre, y el aliado gana su comisión de lo que esa persona pague.
      </p>

      <form onSubmit={crear} className="mb-4 grid gap-2 rounded-2xl border-2 border-borde p-3 sm:grid-cols-2">
        <label className="grid gap-1 text-[14px] font-bold">
          Nombre
          <input required value={nuevo.nombre} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="Almacén Doña Rosa" className="min-h-11 rounded-xl bg-superficie-2 px-3 font-normal" />
        </label>
        <label className="grid gap-1 text-[14px] font-bold">
          Tipo
          <select value={nuevo.tipo} onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value })} className="min-h-11 rounded-xl bg-superficie-2 px-3 font-normal">
            {TIPOS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[14px] font-bold">
          Comuna
          <input value={nuevo.comuna} onChange={(e) => setNuevo({ ...nuevo, comuna: e.target.value })} className="min-h-11 rounded-xl bg-superficie-2 px-3 font-normal" />
        </label>
        <label className="grid gap-1 text-[14px] font-bold">
          Contacto para pagarle (teléfono o correo)
          <input value={nuevo.contacto} onChange={(e) => setNuevo({ ...nuevo, contacto: e.target.value })} className="min-h-11 rounded-xl bg-superficie-2 px-3 font-normal" />
        </label>
        <button type="submit" className="min-h-12 rounded-xl bg-senal font-bold text-sobre-senal sm:col-span-2">
          Crear aliado y su código
        </button>
        {msg && (
          <p role="status" className="text-[15px] sm:col-span-2">
            {msg}
          </p>
        )}
      </form>

      {!lista ? (
        <p className="text-texto-2">Cargando aliados…</p>
      ) : !lista.length ? (
        <p className="text-texto-2">Aún no hay aliados. Crea el primero arriba.</p>
      ) : (
        <>
          <p className="mb-2 text-[15px]">
            Comisiones de este mes (estimadas por los planes pagados vigentes): <strong>{clp(total)}</strong>
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead>
                <tr className="text-texto-2">
                  <th className="py-1 pr-3">Aliado</th>
                  <th className="py-1 pr-3">Código</th>
                  <th className="py-1 pr-3 text-right">Escaneos 30 d</th>
                  <th className="py-1 pr-3 text-right">Cuentas</th>
                  <th className="py-1 pr-3 text-right">Pagando</th>
                  <th className="py-1 pr-3 text-right">Comisión del mes</th>
                  <th className="py-1" />
                </tr>
              </thead>
              <tbody>
                {lista.map((a) => (
                  <tr key={a.id} className={`border-t border-borde ${a.activo ? '' : 'opacity-50'}`}>
                    <td className="py-2 pr-3">
                      <strong>{a.nombre}</strong>
                      <span className="block text-texto-2">
                        {a.comuna ?? ''} {a.contacto ? `· ${a.contacto}` : ''} · {Math.round(a.comision * 100)} %
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono">{a.codigo}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{a.escaneos30}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{a.cuentas}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{a.pagando}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{clp(a.comisionMesClp)}</td>
                    <td className="py-2 whitespace-nowrap">
                      <button type="button" onClick={() => imprimirAfiche(a)} className="min-h-10 rounded-lg bg-superficie-2 px-2 font-bold">
                        Afiche
                      </button>{' '}
                      <button type="button" onClick={() => navigator.clipboard?.writeText(enlace(a.codigo)).then(() => setMsg(`Enlace de ${a.nombre} copiado`))} className="min-h-10 rounded-lg px-2 underline">
                        Enlace
                      </button>{' '}
                      <button type="button" onClick={() => alternar(a)} className="min-h-10 rounded-lg px-2 underline">
                        {a.activo ? 'Pausar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
