// Una sola frase de qué hacer, según la amenaza de la alerta oficial. Son las recomendaciones de siempre
// (Minsal, SENAPRED, CONAF), cortas para que quepan en la banda de arriba. El detalle oficial sigue en «Ver».
const FRASES = [
  [/calor|temperatura.*alta|ola de calor/i, 'Toma agua y evita el sol de 11 a 17 h'],
  [/incendio|forestal/i, 'No hagas fuego y ten lista tu mochila'],
  [/frío|frio|helada|baja temperatura/i, 'Abrígate y ventila si usas estufa'],
  [/nieve|nevazón|nevazon/i, 'Evita viajar a la cordillera si no es necesario'],
  [/viento/i, 'Asegura techos y objetos sueltos'],
  [/lluvia|precipitaci|sistema frontal|temporal/i, 'Limpia canaletas y evita cruzar esteros'],
  [/tormenta|eléctrica|electrica/i, 'Quédate bajo techo y lejos de árboles'],
  [/remoci|aluvi|desliz|crecida|desborde|río|rio/i, 'Aléjate de quebradas, ríos y laderas'],
  [/marejada|oleaje/i, 'No te acerques al borde costero'],
  [/tsunami/i, 'Sube a zona segura, sobre 30 metros'],
  [/volc[aá]n|erupci/i, 'Sigue las rutas de evacuación indicadas'],
  [/sismo|terremoto/i, 'Revisa tu casa y ten tu mochila a mano'],
  [/sequía|sequia|déficit hídrico|deficit hidrico/i, 'Cuida el agua: riega de noche'],
  [/contamina|calidad del aire|episodio crítico|preemergencia/i, 'Evita el ejercicio al aire libre'],
]

/** Frase corta de qué hacer ante esa amenaza, o null si no hay una clara. */
export function queHacer(amenaza) {
  const t = String(amenaza ?? '')
  for (const [re, frase] of FRASES) if (re.test(t)) return frase
  return null
}
