import { useEffect, useState } from 'react'
import { estadoConsejos, pedirConsejos, quitarConsejos } from '../services/cuenta'
import { mensajeAmable } from '../services/errores'

/** Ajustes → Tu cuenta: recibir (o dejar de recibir) los consejos de ZUMI por correo. */
export default function ConsejosCorreo() {
  const [estado, setEstado] = useState(null)
  const [correo, setCorreo] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let vivo = true
    estadoConsejos()
      .then((e) => vivo && setEstado(e))
      .catch(() => {})
    return () => {
      vivo = false
    }
  }, [])

  if (!estado?.disponible) return null

  const hacer = async (fn) => {
    setOcupado(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(mensajeAmable(e, 'No se pudo'))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="rounded-xl bg-superficie-2 p-3">
      <p className="text-[17px] font-bold">Consejos de ZUMI por correo</p>
      {estado.activo ? (
        <>
          <p className="mt-1 text-[15px]">Activados{estado.correo ? ` en ${estado.correo}` : ''}.</p>
          <button
            type="button"
            disabled={ocupado}
            onClick={() =>
              hacer(async () => {
                await quitarConsejos()
                setEstado({ ...estado, activo: false, correo: null })
              })
            }
            className="mt-1 min-h-11 text-[15px] font-bold underline disabled:opacity-60"
          >
            Dejar de recibirlos y borrar mi correo
          </button>
        </>
      ) : enviado ? (
        <p role="status" className="mt-1 text-[15px]">Te mandé un correo. Ábrelo y toca «Sí, quiero los consejos». Si no lo ves, revisa Spam.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            hacer(async () => {
              await pedirConsejos(correo.trim())
              setEnviado(true)
            })
          }}
        >
          <label htmlFor="correo-consejos" className="mt-1 block text-[15px]">
            Cinco correos cortos para dejar todo preparado y después uno al mes. ¿A qué correo?
          </label>
          <input
            id="correo-consejos"
            type="email"
            required
            autoComplete="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            placeholder="nombre@correo.cl"
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-borde bg-superficie px-3 text-[17px]"
          />
          <button type="submit" disabled={ocupado} className="mt-2 min-h-12 w-full rounded-xl bg-senal text-[16px] font-bold text-sobre-senal disabled:opacity-60">
            {ocupado ? 'Enviando…' : 'Quiero los consejos'}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[15px] font-bold text-peligro">
          {error}
        </p>
      )}
    </div>
  )
}
