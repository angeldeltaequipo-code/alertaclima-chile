// Los gestos que ZUMI puede hacer en cada escena: los usa el motor de emociones (zumiEmocion.js).
export const VIDEOS = {
  sala: ['reposo', 'saludo', 'saludo2', 'celebrar', 'senalar', 'pensar', 'curioso', 'verano', 'invierno', 'habla', 'habla2', 'habla3', 'habla4', 'cueca'],
  noche: ['reposo', 'saludo', 'habla', 'habla2'],
  lluvia: ['reposo', 'saludo'],
  alerta: ['reposo', 'calma'],
  estudio: ['reposo'],
}
// La foto de ZUMI de cada escena (vestido): fondo de la tarjeta para compartir el clima.
const FOTOS = { sala: 'mezclilla-dia', noche: 'invierno', lluvia: 'impermeable' }
export const POSTER = (escena) => `${import.meta.env.BASE_URL}zumi/looks/${FOTOS[escena] ?? 'invierno'}.webp`
