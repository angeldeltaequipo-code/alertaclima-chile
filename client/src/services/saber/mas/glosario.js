// Palabras que se escuchan en las noticias de emergencia, seguridad al aire libre y preguntas de niños.
const G = { tema: 'emergencias' }
const N = { tema: 'naturaleza' }

export default [
  // ---- Glosario de emergencias ----
  ['que significa damnificado|que es un damnificado', 'Un damnificado es una persona que perdió su casa o sus bienes en una emergencia y necesita ayuda para recuperarse.', G],
  ['que significa evacuacion preventiva|evacuacion preventiva', 'Una evacuación preventiva es salir de una zona antes de que llegue el peligro, por si acaso. Si te la piden, hazlo: es mejor salir de más que quedarse.', G],
  ['que es una zona de catastrofe|estado de catastrofe|que significa zona de catastrofe', 'Una zona de catástrofe la declara el Gobierno cuando una emergencia supera la capacidad normal de respuesta: así se pueden usar más recursos y ayuda.', G],
  ['que es el toque de queda|toque de queda en emergencias', 'El toque de queda es una prohibición de circular en ciertos horarios, que se puede decretar en estados de excepción. Si hay uno, respeta los horarios que indiquen las autoridades.', G],
  ['que es la remocion en masa|remocion en masa', 'Remoción en masa es el término técnico para deslizamientos, derrumbes y aluviones: tierra, piedras o barro que se mueven ladera abajo.', G],
  ['que es la intensidad mercalli|escala de mercalli|que es la escala de mercalli', 'La escala de Mercalli mide la intensidad, es decir, cuánto se sintió un sismo en cada lugar y qué daños hizo, del uno al doce. La magnitud, en cambio, es la energía liberada.', G],
  ['que es la magnitud richter|escala de richter|que es la escala richter', 'Hoy los sismos grandes se miden con la magnitud de momento, que reemplazó a la escala de Richter. Cada punto más es unas 32 veces más energía.', G],
  ['que es un sismo superficial|profundidad de un sismo|sismo profundo', 'Un sismo superficial ocurre a menos de 70 kilómetros de profundidad y se siente más fuerte cerca del epicentro; uno profundo se siente más suave pero en una zona más amplia.', G],
  ['que es el hipocentro|hipocentro y epicentro', 'El hipocentro es el punto bajo tierra donde empieza el sismo; el epicentro es el punto de la superficie justo encima.', G],
  ['que es un sismografo|como se miden los sismos', 'Un sismógrafo es el instrumento que registra el movimiento del suelo. Con muchos de ellos se calcula dónde fue un sismo y su magnitud.', G],
  ['que es una falla geologica|falla de san ramon|que son las fallas', 'Una falla es una fractura en la corteza terrestre donde los bloques de roca se mueven. En Santiago, la falla de San Ramón corre al pie de la cordillera.', G],
  ['que es un enjambre sismico|muchos temblores seguidos', 'Un enjambre sísmico es una serie de muchos sismos en una zona en poco tiempo, sin uno principal claro. Los especialistas los vigilan de cerca.', G],
  ['que es la alerta tecnica volcanica|semaforo volcanico|alerta verde amarilla naranja roja volcan', 'SERNAGEOMIN informa la actividad de cada volcán con colores: verde, normal; amarillo, cambios; naranja, posible erupción en días o semanas; y rojo, erupción en curso o inminente.', G],
  ['que es un piroclasto|flujo piroclastico', 'Un flujo piroclástico es una avalancha de gas caliente, ceniza y rocas que baja muy rápido por las laderas de un volcán en erupción. Es lo más peligroso: por eso se evacúa antes.', G],
  ['que es una inundacion repentina|crecida repentina', 'Una crecida repentina sube en minutos después de lluvias muy intensas, sobre todo en quebradas. Si llueve fuerte, aléjate de los cauces aunque estén secos.', G],
  ['que es un temporal de viento y lluvia|frontal intenso', 'Un temporal es un sistema frontal fuerte, con lluvia abundante y viento intenso, que puede botar árboles, cortar la luz y anegar calles.', G],
  ['que es la emergencia agricola|sequia agricola', 'La emergencia agrícola la decreta el Gobierno cuando un evento, como la sequía o las heladas, afecta mucho a los agricultores, para darles apoyo.', G],
  ['que es un evento climatico extremo|clima extremo', 'Un evento climático extremo es algo muy fuera de lo normal: una ola de calor récord, lluvias muy intensas o una sequía prolongada. Con el cambio climático se están volviendo más frecuentes.', G],
  ['que es un plan de evacuacion|plan de evacuacion comunal', 'Un plan de evacuación dice por dónde salir y a dónde ir en una emergencia. Las comunas costeras tienen el suyo para tsunami, con rutas y zonas seguras señalizadas.', G],
  ['que significan las señaleticas verdes|señales de evacuacion|letreros de tsunami', 'Los letreros de evacuación por tsunami indican con flechas la ruta hacia la zona segura. Síguelos caminando, siempre hacia arriba y lejos del mar.', G],

  // ---- Al aire libre ----
  ['consejos para hacer trekking|subir un cerro seguro|que llevar al cerro', 'Para ir al cerro: avisa a alguien tu ruta y hora de regreso, lleva agua, comida, abrigo, linterna y el teléfono cargado. Revisa el clima antes y vuelve si se pone feo.', N],
  ['mal de altura|apunamiento|soroche', 'El mal de altura da dolor de cabeza, náuseas y cansancio sobre los 2.500 metros. Sube despacio, toma agua y no hagas esfuerzos el primer día. Si empeora, baja de altura.', N],
  ['consejos para esquiar|seguridad en la nieve|centro de esqui', 'En la nieve: usa casco, protector solar y lentes, respeta las pistas cerradas y no te salgas de ellas por riesgo de avalanchas.', N],
  ['que es una avalancha|alud de nieve', 'Una avalancha es una masa de nieve que se desliza por una ladera. Respeta los cierres y las advertencias de los centros de esquí y de los guías de montaña.', N],
  ['acampar seguro|consejos para acampar|camping seguro', 'Para acampar: hazlo en lugares autorizados, lejos de ríos que puedan crecer y de árboles secos. Haz fuego solo donde se permite y apágalo bien.', N],
  ['bañarse en un rio|es peligroso bañarse en el rio|nadar en el rio', 'Los ríos pueden tener corrientes fuertes y agua muy fría aunque se vean tranquilos. Báñate solo en lugares habilitados y nunca después de comer mucho o tomar alcohol.', N],
  ['andar en bicicleta seguro|ciclovia|casco para bicicleta', 'En bicicleta: usa casco, luces y ropa visible, respeta las señales y ve por la ciclovía o por la derecha de la calzada.', N],
  ['pescar seguro|pesca recreativa|licencia de pesca', 'Para pescar en ríos y lagos necesitas licencia de pesca recreativa de Sernapesca. Usa chaleco salvavidas si vas en bote.', N],
  ['kayak seguro|salir en bote|chaleco salvavidas', 'Si sales en kayak o bote, usa siempre chaleco salvavidas, revisa el viento y avisa a alguien. El agua en Chile es muy fría: una caída puede causar hipotermia rápido.', N],
  ['ir a la playa con niños|cuidar a los niños en la playa', 'En la playa con niños: no les quites la vista de encima, ni un segundo, báñense donde hay salvavidas, usen bloqueador y gorro, y acuerden un punto de encuentro por si se pierden.', N],

  // ---- Preguntas de niños ----
  ['por que el cielo es negro de noche|por que hay noche|por que se hace de noche', 'Se hace de noche porque la Tierra gira, y nuestro lado queda mirando hacia el otro lado del Sol. ¡Mientras aquí es de noche, en Japón es de día!', N],
  ['por que la luna cambia de forma|por que la luna esta chiquita', 'La Luna no cambia de forma: lo que cambia es la parte iluminada por el Sol que vemos desde la Tierra, según dónde está en su vuelta alrededor nuestro.', N],
  ['las estrellas se mueven|por que titilan las estrellas', 'Las estrellas titilan porque su luz pasa por el aire que se mueve en nuestra atmósfera. Y parecen moverse en la noche porque la Tierra gira.', N],
  ['donde se va la lluvia|a donde va el agua de la lluvia|ciclo del agua', 'El agua de la lluvia va a los ríos, al mar o se mete en la tierra. Con el sol se evapora, sube, forma nubes y vuelve a llover: es el ciclo del agua.', N],
  ['por que los pajaros vuelan|como vuelan los pajaros', 'Los pájaros vuelan porque tienen alas con plumas y huesos muy livianos. Al mover las alas empujan el aire hacia abajo y eso los levanta.', N],
  ['por que los perros mueven la cola|que significa que el perro mueva la cola', 'Los perros mueven la cola para comunicarse: muchas veces es alegría, pero también puede ser nervio. Hay que mirar todo su cuerpo para entenderlos.', N],
  ['por que los gatos ronronean|ronroneo', 'Los gatos ronronean cuando están tranquilos y felices, pero también para calmarse cuando están nerviosos o adoloridos. ¡Es como su canción!', N],
  ['por que las hojas se caen en otoño|por que las hojas cambian de color', 'En otoño, con menos luz y más frío, muchos árboles dejan de producir el verde de sus hojas, que se ponen amarillas y rojas, y se caen para ahorrar energía en invierno.', N],
  ['de donde vienen los bebes de los pinguinos|como nacen los pinguinos', 'Los pingüinos ponen huevos y el papá y la mamá se turnan para darles calor hasta que nacen los polluelos, que al principio tienen plumas como un peluche.', N],
  ['por que el mar tiene olas|como se forman las olas', 'Las olas las forma sobre todo el viento, que empuja el agua de la superficie. Mientras más fuerte y largo sopla, más grandes son.', N],
  ['por que los dinosaurios se extinguieron|que paso con los dinosaurios', 'Hace unos 66 millones de años cayó un asteroide gigante en lo que hoy es México. Cambió el clima del planeta y la mayoría de los dinosaurios se extinguió. ¡Las aves son sus descendientes!', N],
  ['por que hay que dormir siesta|los niños necesitan siesta', 'Los niños chicos necesitan siesta porque su cuerpo y su cerebro crecen y aprenden muchísimo: el descanso les ayuda.', N],
  ['por que tengo que comer verduras|para que sirven las verduras', 'Las verduras tienen vitaminas y minerales que te ayudan a crecer fuerte, a defenderte de enfermedades y a tener energía para jugar.', N],
  ['quiero ser astronauta|como ser astronauta', '¡Qué buen sueño! Los astronautas estudian ciencias, hacen mucho ejercicio y entrenan años. Chile tiene los mejores cielos para mirar estrellas: puedes empezar mirando la Luna con unos binoculares.', N],
  ['quiero ser bombero|como ser bombero', 'Los bomberos en Chile son voluntarios: desde los 18 años puedes postular a un cuerpo de bomberos. Algunos cuerpos tienen brigadas juveniles para aprender desde antes.', N],
  ['que hago si me pierdo|me perdi y soy niño|si me pierdo en el mall', 'Si te pierdes: quédate quieto donde estás, busca a un guardia, a un carabinero o a una mamá con niños, y diles tu nombre y el teléfono de tus papás. Nunca te vayas con un desconocido.', N],
  ['cual es el animal mas lindo|cual es el mejor animal', '¡Los pandas rojos, claro! Bueno, puede que no sea muy objetivo... ¿Cuál es tu favorito?', N],
]
