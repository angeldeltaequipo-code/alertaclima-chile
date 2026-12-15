// Viajes de ZUMI: lugares históricos y naturales de Chile que ZUMI visita en el mapa 3D.
// Cada lugar trae dónde está, cómo se mira (zoom, rumbo e inclinación de la cámara), un dato verdadero
// que ZUMI cuenta y una pregunta para jugar. Si hay video real de ZUMI ahí, se muestra; si no, ZUMI
// narra desde su burbuja mientras la cámara sobrevuela el lugar.
//
// El «pasaporte» guarda en el teléfono los sellos de los lugares donde acertaste la pregunta.

const BASE = import.meta.env.BASE_URL ?? './'
const V = `${BASE}zumi/viajes/`

export const LUGARES = [
  {
    id: 'rapanui',
    nombre: 'Rapa Nui',
    sub: 'Ahu Tongariki · Región de Valparaíso',
    lat: -27.1257,
    lng: -109.2768,
    zoom: 16.2,
    rumbo: 200,
    video: `${V}rapanui`,
    poster: `${V}rapanui.jpg`,
    dato: 'Ahu Tongariki es la plataforma ceremonial más grande de la isla: tiene 15 moai en fila. Un tsunami los derribó en 1960 y fueron levantados de nuevo en los años noventa.',
    pregunta: '¿Cuántos moai hay en Ahu Tongariki?',
    opciones: ['15', '7', '30'],
    correcta: 0,
  },
  {
    id: 'atacama',
    nombre: 'San Pedro de Atacama',
    sub: 'Región de Antofagasta',
    lat: -22.911,
    lng: -68.2003,
    zoom: 15.6,
    rumbo: 60,
    video: `${V}atacama`,
    poster: `${V}atacama.jpg`,
    dato: 'Su iglesia de adobe es Monumento Nacional y su techo está hecho con madera de cactus cardón. El desierto de Atacama es el desierto no polar más seco del mundo.',
    pregunta: '¿Con qué está hecho el techo de la iglesia de San Pedro?',
    opciones: ['Tejas de greda', 'Madera de cactus', 'Planchas de zinc'],
    correcta: 1,
  },
  {
    id: 'laserena',
    nombre: 'La Serena',
    sub: 'Playa y Faro Monumental · Región de Coquimbo',
    lat: -29.9077,
    lng: -71.2744,
    zoom: 15.4,
    rumbo: 20,
    video: `${V}laserena`,
    poster: `${V}laserena.jpg`,
    dato: 'Fundada en 1544, La Serena es la segunda ciudad más antigua de Chile. Su Faro Monumental mira al Pacífico desde la Avenida del Mar, y en la costa del Norte Chico el ceviche de pescado fresco es un clásico.',
    pregunta: '¿Cuál es la segunda ciudad más antigua de Chile?',
    opciones: ['Concepción', 'La Serena', 'Valparaíso'],
    correcta: 1,
  },
  {
    id: 'valparaiso',
    nombre: 'Valparaíso',
    sub: 'Cerros y ascensores · Región de Valparaíso',
    lat: -33.0429,
    lng: -71.6264,
    zoom: 15.4,
    rumbo: 330,
    video: `${V}valparaiso`,
    poster: `${V}valparaiso.jpg`,
    dato: 'Su barrio histórico es Patrimonio de la Humanidad desde 2003. Sus ascensores suben los cerros desde fines del siglo diecinueve y algunos siguen funcionando.',
    pregunta: '¿Desde qué año el barrio histórico de Valparaíso es Patrimonio de la Humanidad?',
    opciones: ['1985', '2015', '2003'],
    correcta: 2,
  },
  {
    id: 'santiago',
    nombre: 'Plaza de Armas de Santiago',
    sub: 'Región Metropolitana',
    lat: -33.4378,
    lng: -70.6505,
    zoom: 16.4,
    rumbo: 20,
    video: `${V}santiago`,
    poster: `${V}santiago.jpg`,
    dato: 'Pedro de Valdivia fundó Santiago en 1541 y trazó la ciudad desde esta plaza. Aquí está la Catedral Metropolitana, y con días despejados se ve la cordillera de los Andes.',
    pregunta: '¿En qué año se fundó Santiago?',
    opciones: ['1541', '1810', '1600'],
    correcta: 0,
  },
  {
    id: 'humberstone',
    nombre: 'Humberstone',
    sub: 'Oficina salitrera · Región de Tarapacá',
    lat: -20.2058,
    lng: -69.7953,
    zoom: 16,
    rumbo: 120,
    video: `${V}humberstone`,
    poster: `${V}humberstone.jpg`,
    dato: 'Fue un pueblo minero donde se trabajaba el salitre. Junto a la oficina Santa Laura es Patrimonio de la Humanidad desde 2005 y hoy se recorre como un museo al aire libre.',
    pregunta: '¿Qué se trabajaba en Humberstone?',
    opciones: ['Cobre', 'Salitre', 'Oro'],
    correcta: 1,
  },
  {
    id: 'chiloe',
    nombre: 'Castro, Chiloé',
    sub: 'Palafitos e iglesias · Región de Los Lagos',
    lat: -42.4822,
    lng: -73.7623,
    zoom: 15.6,
    rumbo: 250,
    video: `${V}chiloe`,
    poster: `${V}chiloe.jpg`,
    dato: 'La iglesia San Francisco de Castro es una de las 16 iglesias de madera de Chiloé que son Patrimonio de la Humanidad desde el año 2000. Los palafitos son casas sobre pilotes a orilla del mar.',
    pregunta: '¿Cuántas iglesias de Chiloé son Patrimonio de la Humanidad?',
    opciones: ['4', '16', '50'],
    correcta: 1,
  },
  {
    id: 'paine',
    nombre: 'Torres del Paine',
    sub: 'Región de Magallanes',
    lat: -50.9423,
    lng: -73.0,
    zoom: 11.6,
    rumbo: 270,
    dato: 'Sus torres de granito superan los dos mil metros de altura. El parque es Reserva de la Biosfera de la UNESCO desde 1978 y allí viven pumas, guanacos y cóndores.',
    pregunta: '¿Qué animal NO vive en Torres del Paine?',
    opciones: ['Guanaco', 'Puma', 'Pingüino emperador'],
    correcta: 2,
  },
  {
    id: 'niebla',
    nombre: 'Fuerte de Niebla',
    sub: 'Valdivia · Región de Los Ríos',
    lat: -39.8706,
    lng: -73.4008,
    zoom: 16,
    rumbo: 300,
    dato: 'Los españoles construyeron este fuerte en el siglo diecisiete para proteger la entrada a Valdivia por el río. Era parte de uno de los sistemas de fuertes más grandes de América.',
    pregunta: '¿Qué protegía el Fuerte de Niebla?',
    opciones: ['La entrada a Valdivia', 'Una mina de oro', 'El volcán Osorno'],
    correcta: 0,
  },
  {
    id: 'moneda',
    nombre: 'Palacio de La Moneda',
    sub: 'Santiago · Región Metropolitana',
    lat: -33.4429,
    lng: -70.6539,
    zoom: 16.4,
    rumbo: 0,
    dato: 'Se llama La Moneda porque fue construido para fabricar monedas. Se terminó en 1805 y hoy es donde trabaja el Presidente de Chile.',
    pregunta: '¿Por qué se llama La Moneda?',
    opciones: ['Ahí se fabricaban monedas', 'Por un banco que había al lado', 'Por su forma redonda'],
    correcta: 0,
  },
  {
    id: 'sancristobal',
    nombre: 'Cerro San Cristóbal',
    sub: 'Santiago · Región Metropolitana',
    lat: -33.4255,
    lng: -70.6331,
    zoom: 15,
    rumbo: 0,
    dato: 'En su cumbre hay una gran estatua de la Virgen que mira a todo Santiago, y desde 1925 se puede subir en funicular.',
    pregunta: '¿En qué se puede subir al cerro San Cristóbal?',
    opciones: ['En barco', 'En funicular', 'En tren subterráneo'],
    correcta: 1,
  },
  {
    id: 'grantorre',
    nombre: 'Gran Torre Santiago',
    sub: 'Providencia · Región Metropolitana',
    lat: -33.4173,
    lng: -70.6067,
    zoom: 15.6,
    rumbo: 0,
    dato: 'Mide unos 300 metros y es el edificio más alto de Sudamérica. Desde su mirador se ve toda la ciudad con la cordillera de fondo.',
    pregunta: '¿Cuánto mide más o menos la Gran Torre Santiago?',
    opciones: ['100 metros', '300 metros', '1.000 metros'],
    correcta: 1,
  },
  {
    id: 'relojflores',
    nombre: 'Reloj de Flores',
    sub: 'Viña del Mar · Región de Valparaíso',
    lat: -33.0204,
    lng: -71.5522,
    zoom: 17,
    rumbo: 0,
    dato: 'Este reloj hecho de flores se instaló en 1962, el año en que Chile organizó el Mundial de fútbol.',
    pregunta: '¿Para qué evento se instaló el Reloj de Flores?',
    opciones: ['El Mundial de fútbol de 1962', 'Los Juegos Olímpicos', 'El primer Festival de Viña'],
    correcta: 0,
  },
  {
    id: 'portada',
    nombre: 'La Portada',
    sub: 'Antofagasta · Región de Antofagasta',
    lat: -23.50639,
    lng: -70.42694,
    zoom: 16,
    rumbo: 0,
    dato: 'Es un arco natural de roca en medio del mar, de unos 43 metros de alto, y es Monumento Natural desde 1990.',
    pregunta: '¿Qué es La Portada de Antofagasta?',
    opciones: ['Un arco de roca en el mar', 'La puerta de un fuerte', 'Un puente antiguo'],
    correcta: 0,
  },
  {
    id: 'morroarica',
    nombre: 'Morro de Arica',
    sub: 'Arica · Región de Arica y Parinacota',
    lat: -18.4806,
    lng: -70.3245,
    zoom: 15.4,
    rumbo: 0,
    dato: 'Es un cerro de unos 139 metros de alto junto al mar, y en su cima hay un museo histórico. Arica es conocida como la ciudad de la eterna primavera.',
    pregunta: '¿Cómo le dicen a Arica?',
    opciones: ['La ciudad de los vientos', 'La ciudad de la eterna primavera', 'La perla del sur'],
    correcta: 1,
  },
  {
    id: 'valleluna',
    nombre: 'Valle de la Luna',
    sub: 'San Pedro de Atacama · Región de Antofagasta',
    lat: -22.9237,
    lng: -68.2723,
    zoom: 13.4,
    rumbo: 0,
    dato: 'Se llama así porque sus rocas, dunas y cerros de sal parecen la superficie de la Luna. Es parte de la Reserva Nacional Los Flamencos.',
    pregunta: '¿Por qué se llama Valle de la Luna?',
    opciones: [
      'Porque solo se visita de noche',
      'Porque parece la superficie de la Luna',
      'Porque ahí cayó un meteorito',
    ],
    correcta: 1,
  },
  {
    id: 'tatio',
    nombre: 'Géiseres del Tatio',
    sub: 'Región de Antofagasta',
    lat: -22.3333,
    lng: -68.0167,
    zoom: 14,
    rumbo: 0,
    dato: 'Están a más de cuatro mil metros de altura y son uno de los campos de géiseres más grandes del mundo. Se visitan al amanecer, cuando el vapor se ve mejor.',
    pregunta: '¿A qué hora del día conviene visitar los géiseres?',
    opciones: ['Al amanecer', 'A mediodía', 'A medianoche'],
    correcta: 0,
  },
  {
    id: 'osorno',
    nombre: 'Volcán Osorno',
    sub: 'Lago Llanquihue · Región de Los Lagos',
    lat: -41.1035,
    lng: -72.4932,
    zoom: 11.2,
    rumbo: 0,
    dato: 'Por su forma de cono perfecto lo llaman el Fuji de Sudamérica. A sus pies está el lago Llanquihue, el segundo lago más grande de Chile.',
    pregunta: '¿Cómo le dicen al volcán Osorno?',
    opciones: ['El gigante del norte', 'El Fuji de Sudamérica', 'El monte blanco chileno'],
    correcta: 1,
  },
  {
    id: 'villarrica',
    nombre: 'Volcán Villarrica',
    sub: 'Pucón · Región de La Araucanía',
    lat: -39.4204,
    lng: -71.9392,
    zoom: 11.2,
    rumbo: 0,
    dato: 'Es uno de los volcanes más activos de Sudamérica. A veces, desde su cráter, se puede ver un lago de lava ardiente.',
    pregunta: '¿Qué se puede ver a veces en el cráter del Villarrica?',
    opciones: ['Un bosque', 'Un lago de lava', 'Nieve azul'],
    correcta: 1,
  },
  {
    id: 'colbun',
    nombre: 'Lago Colbún',
    sub: 'Cerca de Linares · Región del Maule',
    lat: -35.68,
    lng: -71.35,
    zoom: 11.6,
    rumbo: 0,
    dato: 'Es un lago hecho por las personas: se formó en los años ochenta al construir una represa en el río Maule, y es uno de los lagos artificiales más grandes de Chile.',
    pregunta: '¿Cómo se formó el lago Colbún?',
    opciones: ['Con una represa', 'Por un volcán', 'Por un glaciar'],
    correcta: 0,
  },
]
// Cómo sobrevuela la cámara cada lugar en el modo documental 3D: distancia (r) y altura (h) en metros,
// y la altura aproximada del suelo (alt); el suelo exacto se mide en la maqueta al llegar.
export const ORBITAS = {
  rapanui: { r: 450, h: 202, alt: 15 },
  atacama: { r: 500, h: 225, alt: 2440 },
  laserena: { r: 600, h: 270, alt: 10 },
  valparaiso: { r: 800, h: 360, alt: 60 },
  santiago: { r: 420, h: 189, alt: 570 },
  humberstone: { r: 500, h: 225, alt: 1060 },
  castro: { r: 500, h: 225, alt: 20 },
  paine: { r: 5200, h: 2340, alt: 1500 },
  niebla: { r: 400, h: 180, alt: 30 },
  moneda: { r: 420, h: 189, alt: 570 },
  sancristobal: { r: 950, h: 428, alt: 860 },
  grantorre: { r: 900, h: 405, alt: 580 },
  relojflores: { r: 300, h: 135, alt: 10 },
  portada: { r: 650, h: 290, alt: 20 },
  morroarica: { r: 900, h: 405, alt: 100 },
  valleluna: { r: 2600, h: 1170, alt: 2500 },
  tatio: { r: 1500, h: 675, alt: 4300 },
  osorno: { r: 9000, h: 4050, alt: 2600 },
  villarrica: { r: 9000, h: 4050, alt: 2800 },
  colbun: { r: 9000, h: 4050, alt: 430 },
}

export const lugarPorId = (id) => LUGARES.find((l) => l.id === id) ?? null
export const NARRADOR = { habla: `${V}narrador-habla`, reposo: `${V}narrador-reposo`, avatar: `${V}avatar.png` }

const CLAVE = 'ac:zumi:pasaporte'
export function leerPasaporte() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? '{}')
    return p && typeof p === 'object' ? p : {}
  } catch {
    return {}
  }
}
export function sellar(id) {
  const p = leerPasaporte()
  if (p[id]) return p
  p[id] = Date.now()
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p))
  } catch {
    /* sin almacenamiento */
  }
  window.dispatchEvent(new CustomEvent('ac:pasaporte'))
  return p
}

/** El clima de ahora en el lugar (Open-Meteo, sin clave). */
export async function climaEn(lugar, { signal } = {}) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lugar.lat}&longitude=${lugar.lng}&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=auto`
  const r = await fetch(u, { signal })
  if (!r.ok) throw new Error('sin clima')
  const d = await r.json()
  return {
    temp: d.current?.temperature_2m,
    codigo: d.current?.weather_code,
    viento: d.current?.wind_speed_10m,
    dia: d.current?.is_day === 1,
    hora: d.current?.time,
  }
}

/** Pide a la app abrir el mapa y viajar (desde cualquier pantalla). */
export const viajar = (id = null) => window.dispatchEvent(new CustomEvent('ac:viajar', { detail: id }))
