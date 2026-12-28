// Las ciudades del juego «ZUMI: Ciudad Segura». El plano de calles es el mismo en todas (así las misiones y los
// choques se programan una vez), pero cada una tiene su paisaje, sus casas, sus árboles, su hito y sus riesgos.
// Son versiones de juego, inspiradas en la ciudad real: no son un mapa ni sirven para evacuar de verdad.
//
// `montes`: cadenas de cerros del horizonte, de la más lejana a la más cercana. azimut 0 = este, 90 = sur,
// 180 = oeste, 270 = norte; `ancho` en grados (360 = todo alrededor); `alto` en grados sobre el horizonte.
// `agua`: lo que hay al oeste (mar, río). `ola`: cómo se ve lo que avanza en la misión de evacuación.

export const CIUDADES = {
  linares: {
    nombre: 'Linares', zona: 'Región del Maule', pide: 0,
    lema: 'La plaza, la catedral y los álamos',
    acento: '#ff8a3c',
    casas: { baja: 'estuco', alta: 'depto', techo: 'teja', pisosCentro: [2, 4], pisosBarrio: [1, 2], aguas: 0.75 },
    colores: [0xf3e2c4, 0xe9c49a, 0xf6efe2, 0xd99f7c, 0xc9d3c0, 0xefd7a5, 0xe3b7a0],
    suelo: { pasto: 0x7f9a4e, tierra: 0x9a8456 },
    arbol: 'platano', arbolBorde: 'alamo',
    agua: { tipo: 'rio', color: 0x4f7f7c, orilla: 0xa79a80 },
    ola: { color: 0x7a6247, nombre: 'rio' },
    montes: [
      { azimut: 0, ancho: 190, alto: 11, frec: 3.2, color: [0.36, 0.42, 0.55], nieve: 0.62 },
      { azimut: 0, ancho: 360, alto: 3.6, frec: 5, color: [0.27, 0.36, 0.3], nieve: 0 },
    ],
    hito: 'catedral', postes: true, calor: 34,
  },
  valparaiso: {
    nombre: 'Valparaíso', zona: 'Región de Valparaíso', pide: 2,
    lema: 'Cerros de colores frente al mar',
    acento: '#19b7c9',
    casas: { baja: 'calamina', alta: 'estuco', techo: 'zinc', pisosCentro: [3, 5], pisosBarrio: [2, 3], aguas: 0.6 },
    colores: [0xf2b632, 0x3fa7c4, 0xe4572e, 0x7fc46b, 0xf28ca0, 0x8c6bc2, 0xf4ede0, 0x2f8f83, 0xe98b3a],
    suelo: { pasto: 0x7c9455, tierra: 0xa08557 },
    arbol: 'palmera', arbolBorde: 'pino',
    agua: { tipo: 'mar', color: 0x17607f, orilla: 0xd8c497 },
    ola: { color: 0x2b7891, nombre: 'mar' },
    montes: [
      { azimut: 0, ancho: 250, alto: 9.5, frec: 4.2, color: [0.42, 0.44, 0.36], nieve: 0, casitas: 1 },
    ],
    hito: 'reloj', postes: true, ascensor: true, calor: 29,
  },
  santiago: {
    nombre: 'Santiago', zona: 'Región Metropolitana', pide: 5,
    lema: 'Torres de vidrio bajo la cordillera',
    acento: '#5b8cff',
    casas: { baja: 'depto', alta: 'vidrio', techo: 'plano', pisosCentro: [9, 19], pisosBarrio: [4, 9], aguas: 0 },
    colores: [0xe9e6df, 0xcfd3d6, 0xd9c7ae, 0xb9c4cc, 0xe5d9c6, 0xc6b7a6],
    suelo: { pasto: 0x82994f, tierra: 0x9b8a62 },
    arbol: 'platano', arbolBorde: 'platano',
    agua: { tipo: 'rio', color: 0x8a7455, orilla: 0x9d9789 },
    ola: { color: 0x6f573d, nombre: 'rio' },
    montes: [
      { azimut: 5, ancho: 230, alto: 19, frec: 3.4, color: [0.4, 0.42, 0.52], nieve: 0.5 },
      { azimut: 0, ancho: 200, alto: 7.5, frec: 4.6, color: [0.42, 0.38, 0.3], nieve: 0 },
      { azimut: 180, ancho: 170, alto: 4.5, frec: 4, color: [0.42, 0.42, 0.42], nieve: 0 },
    ],
    hito: 'torre', postes: false, calor: 35,
  },
  pucon: {
    nombre: 'Pucón', zona: 'Región de La Araucanía', pide: 8,
    lema: 'Casas de madera a los pies del volcán',
    acento: '#3fae6a',
    casas: { baja: 'madera', alta: 'madera', techo: 'tejuela', pisosCentro: [2, 3], pisosBarrio: [1, 2], aguas: 1 },
    colores: [0xb98a5a, 0xa06c42, 0xc7a67a, 0x8a5f3f, 0xd4c2a0, 0x7f6b52],
    suelo: { pasto: 0x5f8f43, tierra: 0x7d6a48 },
    arbol: 'pino', arbolBorde: 'araucaria',
    agua: { tipo: 'rio', color: 0x3c7f8c, orilla: 0x6f6a63 },
    ola: { color: 0x4b4540, nombre: 'lahar' },
    montes: [
      { azimut: 0, ancho: 360, alto: 6, frec: 4.4, color: [0.17, 0.3, 0.22], nieve: 0 },
    ],
    volcan: { azimut: 246, ancho: 33, alto: 23 },
    hito: 'refugio', postes: true, calor: 27,
  },
  antofagasta: {
    nombre: 'Antofagasta', zona: 'Región de Antofagasta', pide: 12,
    lema: 'El desierto que llega hasta el mar',
    acento: '#f0a63a',
    casas: { baja: 'norte', alta: 'depto', techo: 'plano', pisosCentro: [5, 11], pisosBarrio: [1, 3], aguas: 0 },
    colores: [0xe6cfa6, 0xd9a878, 0xf1e6d2, 0xc98f6a, 0xa9c3c9, 0xe8bf8c, 0xdcd3c4],
    suelo: { pasto: 0xc4a274, tierra: 0xb98f63 },
    arbol: 'palmera', arbolBorde: null,
    agua: { tipo: 'mar', color: 0x146a90, orilla: 0xe0c79a },
    ola: { color: 0x2a7f9c, nombre: 'mar' },
    montes: [
      { azimut: 0, ancho: 220, alto: 12, frec: 3.8, color: [0.56, 0.43, 0.31], nieve: 0 },
    ],
    hito: 'reloj', portada: true, postes: true, calor: 31,
  },
}
export const ORDEN_CIUDADES = ['linares', 'valparaiso', 'santiago', 'pucon', 'antofagasta']
export const ciudadDe = (id) => ({ id: CIUDADES[id] ? id : 'linares', ...(CIUDADES[id] ?? CIUDADES.linares) })

/**
 * Los textos de la misión de evacuación (lo que baja o sube desde el oeste) según el riesgo real de cada lugar:
 * en la costa, tsunami; en el valle, la crecida del río; junto al volcán, un lahar.
 */
const EVACUAR = {
  mar: {
    corto: 'Tsunami', titulo: 'Alerta de tsunami', sub: 'Sube al cerro: la zona de evacuación',
    decir: '¡Alerta de tsunami! No esperes a ver el mar. Sube ya a la zona alta, al cerro del noreste. ¡En bici llegas antes!',
    logro: '¡A salvo en zona alta! Ante un tsunami: sube al menos 30 metros y no bajes hasta que avisen.',
    fallo: 'El agua te alcanzó. No esperes a verla: evacúa apenas suene la alerta. ¡Otra vez!',
    leccion: 'Si un sismo fuerte te cuesta mantenerte de pie en la costa, evacúa de inmediato sin esperar la alerta.',
  },
  rio: {
    corto: 'Crecida del río', titulo: '¡Se desborda el río!', sub: 'Sube al cerro: la zona alta',
    decir: '¡El río se está desbordando! Aléjate de la orilla y sube ya a la zona alta, al cerro del noreste. ¡En bici llegas antes!',
    logro: '¡A salvo en zona alta! Si crece un río: aléjate de la orilla y nunca cruces agua que corre, ni a pie ni en auto.',
    fallo: 'La crecida te alcanzó. El agua que corre tiene mucha fuerza: sube apenas te avisen. ¡Otra vez!',
    leccion: 'Agua que corre a la altura de las rodillas puede botar a una persona. Nunca la cruces.',
  },
  lahar: {
    corto: 'Lahar del volcán', titulo: 'Volcán en alerta roja', sub: 'Sal del valle del río y sube al cerro',
    decir: '¡Alerta roja por el volcán! Puede bajar un lahar: barro, agua y rocas por el valle del río. Sube ya al cerro del noreste.',
    logro: '¡A salvo en zona alta! Con un volcán en alerta: aléjate de ríos y quebradas, porque por ahí bajan los lahares.',
    fallo: 'El lahar te alcanzó. Baja muy rápido por los ríos: aléjate apenas den la alerta. ¡Otra vez!',
    leccion: 'Los lahares bajan por ríos y quebradas. Conoce las vías de evacuación antes de una emergencia.',
  },
}
export const evacuacionDe = (ciudad) => EVACUAR[ciudad.ola.nombre]
