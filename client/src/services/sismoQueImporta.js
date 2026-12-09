/**
 * De la lista de sismos (el CSN publica hasta los 2,5), el que la persona quiere saber: el que se sintió en
 * su comuna, o un sismo percibido o de 4 o más en el último día, o el más fuerte del día, o el último.
 */
export function sismoQueImporta(sismos, comuna) {
  const l = sismos ?? []
  if (!l.length) return null
  const dia = l.filter((x) => Date.now() - new Date(x.hora).getTime() < 24 * 3600e3)
  return (
    (comuna?.cut && dia.find((x) => x.intensidades?.comunas?.[comuna.cut])) ||
    dia.find((x) => x.percibido || x.intensidades || x.magnitud >= 4) ||
    dia.reduce((a, b) => (b.magnitud > (a?.magnitud ?? 0) ? b : a), null) ||
    l[0]
  )
}
