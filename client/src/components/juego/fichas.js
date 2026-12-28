// Qué se aprende en cada misión: la ficha que se lee antes de empezar y la idea que queda al final.
import { MINIJUEGOS } from '../../services/ciudad3d'
import { evacuacionDe } from '../../services/juego/ciudades'

export const LIBRE = 5
const F = {
  0: { nombre: 'Arma tu mochila', icono: 'mochila', color: '#ffb52e', hacer: ['Sigue la flecha amarilla hasta cada luz', 'Junta las 5 cosas de la mochila'], leccion: 'Una mochila lista y a mano te ahorra buscar cosas cuando no hay tiempo.' },
  1: { nombre: 'Sismo', icono: 'sismo', color: '#ff7a3c', hacer: ['Ve por el medio de la calle, lejos de muros y cables', 'Llega a la plaza antes de que acabe el tiempo'], leccion: 'En un sismo, lo que más daña es lo que cae: aléjate de muros, vidrios y cables.' },
  2: { nombre: 'Vecinos', icono: 'gente', color: '#39d98a', hacer: ['Encuentra a 3 vecinos en el mapa', 'Llévalos al punto de encuentro de la plaza'], leccion: 'Acordar antes un punto de encuentro evita salir a buscarse en plena emergencia.' },
  4: { nombre: 'Incendio', icono: 'fuego', color: '#ff5a2a', hacer: ['Corre hacia la línea verde del mapa', 'Rodea las esquinas con humo: gasta tu aire'], leccion: 'El humo hace más daño que las llamas. Evacúa temprano, no cuando ya se ve el fuego.' },
  5: { nombre: 'Ciudad libre', icono: 'ciudad', color: '#5b8cff', hacer: ['Recorre la ciudad y junta las estrellas', 'Entra a los portales de la plaza'], leccion: '' },
  6: { nombre: MINIJUEGOS[6], icono: 'bici', color: '#00d6c4', hacer: ['Pasa por todos los aros amarillos, en orden', 'Cuidado con los autos en los cruces'], leccion: 'En bici: casco, luces de noche y mirar a ambos lados en cada cruce.' },
  7: { nombre: MINIJUEGOS[7], icono: 'huella', color: '#ffb300', hacer: ['Acércate caminando: si corres, se asustan', 'Lleva a cada mascota a la plaza'], leccion: 'Las mascotas también evacúan: ten su correa y su comida junto a tu mochila.' },
  8: { nombre: MINIJUEGOS[8], icono: 'temporal', color: '#4fa3ff', hacer: ['Avisa a las 5 casas marcadas', 'Rodea las calles con agua y los cables caídos'], leccion: 'Nunca cruces una calle inundada ni te acerques a un cable en el suelo.' },
  9: { nombre: MINIJUEGOS[9], icono: 'luz', color: '#ffe08a', hacer: ['Visita a 5 personas antes de que se acabe la batería', 'En cada casa recuperas un poco de carga'], leccion: 'Linterna, no velas. Y pregunta por quienes usan equipos médicos eléctricos.' },
  10: { nombre: MINIJUEGOS[10], icono: 'sol', color: '#ffa31a', hacer: ['Lleva agua a 5 personas', 'Descansa en la sombra verde o toma agua en las luces celestes'], leccion: 'Con calor extremo: agua antes de tener sed y sombra al mediodía.' },
  11: { nombre: 'Brigada', icono: 'cruz', color: '#ff5c74', hacer: ['Acércate a cada persona que pide ayuda', 'Elige qué hacer: sin apuro, no hay reloj'], leccion: 'Primero mira que el lugar sea seguro. Si es grave, llama al 131.' },
}
export const fichaDe = (n, ciudad) => {
  if (n !== 3) return F[n] ?? F[5]
  const e = evacuacionDe(ciudad)
  return { nombre: e.corto, icono: 'ola', color: '#2fb4e8', hacer: ['Sube al cerro verde del mapa por el camino más corto', 'Si puedes, toma la bici de la plaza: llegas antes'], leccion: e.leccion }
}
