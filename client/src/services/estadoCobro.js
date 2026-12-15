// ¿Se puede pagar un plan hoy? Lo decide el servidor (configPlanes). ZUMI lo consulta antes de hablar de
// precios: mientras el cobro esté apagado no ofrece algo que nadie puede comprar.
let activo = false
export const fijarCobro = (v) => {
  activo = Boolean(v)
}
export const cobroVigente = () => activo
