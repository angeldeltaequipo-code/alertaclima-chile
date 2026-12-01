// Lo que el dictado del teléfono suele escribir mal o como se habla en Chile, llevado a la forma
// que ZUMI entiende: «va a llober» → «va a llover», «mijo ta en Santiago» → «mi hijo está en Santiago».
const CAMBIOS = [
  [/\b(sumi|zumy|zoomi|zoomy|summy|soumi|zumí)\b/gi, 'zumi'],
  [/\b(llober|lloveer|yover|yober|jover)\b/gi, 'llover'],
  [/\b(llobiendo|yoviendo)\b/gi, 'lloviendo'],
  [/\b(tenblor|tenblo)\b/gi, (m) => (m.toLowerCase() === 'tenblo' ? 'tembló' : 'temblor')],
  [/\bseismo\b/gi, 'sismo'],
  [/\bmijo\b/gi, 'mi hijo'],
  [/\bmija\b/gi, 'mi hija'],
  [/\b(aonde|onde)\b/gi, 'dónde'],
  [/\btoy\b/gi, 'estoy'],
  [/\btai\b/gi, 'estás'],
  // «ta helado», «mi hijo ta en Santiago», «¿ta lloviendo?»
  [/(^|[\s¿,])ta\b(?= (helado|heladito|frio|frío|caluroso|lloviendo|nublado|feo|bueno|en |temblando|despejado|corriendo))/gi, '$1está'],
  [/\bpa(?= (la|el|los|las|mi|tu|su|que|qué|santiago|viña|alla|allá|aca|acá)\b)/gi, 'para'],
]

export function corregirDictado(texto) {
  let t = String(texto ?? '')
  for (const [re, por] of CAMBIOS) t = t.replace(re, por)
  return t.replace(/\s{2,}/g, ' ').trim()
}
