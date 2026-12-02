// El mundo en simple: capitales, países y algunos récords. Datos estables, que no cambian de un día para otro.
const M = { tema: 'mundo' }

const CAPITALES = [
  ['Argentina', 'Buenos Aires'], ['Perú', 'Lima'], ['Bolivia', 'Sucre, aunque el gobierno funciona en La Paz'], ['Brasil', 'Brasilia'], ['Uruguay', 'Montevideo'],
  ['Paraguay', 'Asunción'], ['Colombia', 'Bogotá'], ['Venezuela', 'Caracas'], ['Ecuador', 'Quito'], ['México', 'Ciudad de México'],
  ['Cuba', 'La Habana'], ['Estados Unidos', 'Washington D. C.'], ['Canadá', 'Ottawa'], ['España', 'Madrid'], ['Francia', 'París'],
  ['Italia', 'Roma'], ['Alemania', 'Berlín'], ['Reino Unido', 'Londres'], ['Portugal', 'Lisboa'], ['Japón', 'Tokio'],
  ['China', 'Pekín'], ['India', 'Nueva Delhi'], ['Australia', 'Canberra'], ['Nueva Zelanda', 'Wellington'], ['Rusia', 'Moscú'],
  ['Egipto', 'El Cairo'], ['Sudáfrica', 'Pretoria es la sede del gobierno; tiene tres capitales'], ['Nepal', 'Katmandú'], ['Corea del Sur', 'Seúl'], ['Grecia', 'Atenas'],
  ['Costa Rica', 'San José'], ['Panamá', 'Ciudad de Panamá'], ['Haití', 'Puerto Príncipe'], ['República Dominicana', 'Santo Domingo'], ['Suecia', 'Estocolmo'],
]

const capitales = CAPITALES.map(([p, c]) => [`capital de ${p}|cual es la capital de ${p}|${p} capital`, `La capital de ${p} es ${c}.`, { ...M, estricta: true }])

export default [
  ...capitales,
  ['cuantos paises hay en el mundo|numero de paises', 'Hay unos 195 países en el mundo: 193 son miembros de las Naciones Unidas, más dos observadores.', M],
  ['cuantos continentes hay|continentes del mundo', 'Normalmente se cuentan seis o siete continentes: América, Europa, Asia, África, Oceanía y la Antártica. Algunos separan América del Norte y del Sur.', M],
  ['cual es el pais mas grande del mundo|pais mas grande', 'El país más grande del mundo es Rusia, y el más poblado es la India, que superó a China en 2023.', M],
  ['cual es el pais mas pequeño del mundo|pais mas chico', 'El país más pequeño del mundo es la Ciudad del Vaticano, dentro de Roma.', M],
  ['cuantas personas hay en el mundo|poblacion mundial', 'En el mundo hay más de 8.000 millones de personas.', M],
  ['cual es el oceano mas grande|oceano pacifico tamaño', 'El océano más grande es el Pacífico, el que baña las costas de Chile. Cubre casi un tercio de la superficie de la Tierra.', M],
  ['desierto mas extenso del planeta|que tan grande es el sahara|sahara', 'El desierto cálido más grande es el Sahara, en África. Si se cuentan los desiertos fríos, el más grande es la Antártica.', M],
  ['cual es el lago mas grande del mundo|mar caspio', 'El lago más grande del mundo es el mar Caspio, entre Europa y Asia. El Titicaca, entre Perú y Bolivia, es el lago navegable más alto.', M],
  ['que es el titicaca|lago titicaca', 'El Titicaca está entre Perú y Bolivia, a unos 3.800 metros de altura. Es uno de los lagos navegables más altos del mundo.', M],
  ['que es machu picchu|donde esta machu picchu', 'Machu Picchu es una ciudad inca en las montañas de Perú, cerca del Cusco. Es una de las maravillas del mundo moderno.', M],
  ['cuales son las siete maravillas|maravillas del mundo moderno', 'Las siete maravillas del mundo moderno son la Gran Muralla China, Petra, el Cristo Redentor, Machu Picchu, Chichén Itzá, el Coliseo y el Taj Mahal.', M],
  ['donde estan las cataratas del iguazu|cataratas del iguazu', 'Las cataratas del Iguazú están en la frontera entre Argentina y Brasil. Son de las más impresionantes del mundo.', M],
  ['que es la patagonia argentina|patagonia de chile y argentina', 'La Patagonia es la región del extremo sur de Sudamérica, compartida por Chile y Argentina: estepas, montañas, glaciares y mucho viento.', M],
  ['que idioma se habla en brasil|idioma de brasil', 'En Brasil se habla portugués.', M],
  ['cuantas personas hablan español|idioma español en el mundo', 'Más de 500 millones de personas hablan español en el mundo; es la segunda lengua materna más hablada.', M],
  ['que moneda usa argentina|peso argentino', 'Argentina usa el peso argentino, distinto del peso chileno.', M],
  ['que moneda usa europa|euro', 'Muchos países de Europa usan el euro, como España, Francia, Alemania e Italia.', M],
  ['donde viven los osos polares|osos polares', 'Los osos polares viven en el Ártico, en el norte del planeta. En la Antártica, al sur, no hay osos: hay pingüinos.', M],
  ['donde viven los pandas gigantes|panda gigante', 'Los pandas gigantes viven en los bosques de bambú de las montañas de China. ¡Son mis tocayos más famosos!', M],
  ['animal mas grande del mundo|ballena azul tamaño', 'El animal más grande que ha existido es la ballena azul: puede medir unos 30 metros. Se ve en el sur de Chile.', M],
  ['animal mas rapido del mundo|halcon peregrino|guepardo', 'El animal terrestre más rápido es el guepardo, que pasa los 100 kilómetros por hora. El más rápido de todos es el halcón peregrino, al lanzarse en picada.', M],
  ['cual es el ave mas grande|avestruz', 'El ave más grande es el avestruz, que no vuela. Entre las que vuelan, el cóndor andino está entre las más grandes.', M],
  ['quien invento el telefono|invento del telefono', 'El teléfono se le atribuye a Alexander Graham Bell, en 1876, aunque otros inventores trabajaron en ideas parecidas.', M],
  ['quien invento la ampolleta|thomas edison', 'Thomas Edison hizo práctica la ampolleta eléctrica en 1879, sobre el trabajo de otros inventores.', M],
  ['cuando llego el hombre a la luna|primer hombre en la luna', 'El primer ser humano en pisar la Luna fue Neil Armstrong, el 20 de julio de 1969, con la misión Apolo 11.', M],
  ['quien fue einstein|albert einstein', 'Albert Einstein fue un físico famoso por la teoría de la relatividad. Ganó el Premio Nobel de Física en 1921.', M],
  ['quien pinto la mona lisa|mona lisa', 'La Mona Lisa la pintó Leonardo da Vinci a comienzos del siglo dieciséis. Está en el Museo del Louvre, en París.', M],
  ['quien escribio el quijote|don quijote', 'Don Quijote de la Mancha lo escribió Miguel de Cervantes; la primera parte se publicó en 1605.', M],
  ['cuantos dias tiene un año|año bisiesto', 'Un año tiene 365 días, y cada cuatro años, el bisiesto, tiene 366: se agrega el 29 de febrero.', M],
  ['cuantas horas tiene un dia|por que el dia tiene 24 horas', 'Un día tiene 24 horas, lo que tarda la Tierra en dar una vuelta sobre sí misma.', M],
  ['que hora es en españa|hora en europa', 'En España suele ser entre cuatro y seis horas más que en Chile continental, según la época del año.', M],
]
