// Los textos de los correos de ZUMI. Consejos de seguridad: según las recomendaciones de SENAPRED, CONAF y MINSAL.
// Cada correo: clave, asunto, resumen (lo que se lee en la bandeja), foto, título, intro, puntos y botón.
const APP = 'https://zumichile.com/app/'
const abrir = (texto = 'Abrir ZUMI') => ({ texto, url: APP })

/** Después de aceptar: cinco correos. `espera` = días desde el anterior (o desde que aceptó). */
export const SERIE = [
  {
    clave: 'sos', espera: 1, foto: 'lector-dia',
    asunto: 'Deja listo tu botón SOS en un minuto',
    resumen: 'Agrega a quién avisar, antes de necesitarlo.',
    titulo: 'Tu botón SOS, listo en un minuto',
    intro: 'En una emergencia cuesta pensar. Por eso conviene dejar el SOS preparado hoy, con calma.',
    puntos: [
      ['Ábrelo', 'Es el botón rojo SOS, arriba en la pantalla.'],
      ['Agrega a tus contactos', 'Elige a dos o tres personas que siempre contesten.'],
      ['Conoce qué hace', 'Prepara un mensaje con tu ubicación y tú decides enviarlo por SMS o WhatsApp.'],
    ],
    nota: 'El SOS no llama a los servicios de emergencia. Si hay peligro, llama al 131, 132 o 133.',
    boton: abrir('Preparar mi SOS'),
  },
  {
    clave: 'familia', espera: 3, foto: 'mezclilla-dia',
    asunto: 'Que tu familia te encuentre, y tú a ellos',
    resumen: 'Cómo armar tu grupo en «Mi familia».',
    titulo: 'Tu familia en un mapa',
    intro: 'Después de un temblor, lo primero es saber si los tuyos están bien. Con «Mi familia» lo ves en el mapa.',
    puntos: [
      ['Crea tu familia', 'Entra a «Mi familia» y crea el grupo.'],
      ['Invita a los tuyos', 'Mándales el enlace de invitación.'],
      ['Cada uno decide', 'Nadie comparte su ubicación sin activarlo, y se puede apagar cuando quieras. Viaja cifrada.'],
    ],
    nota: 'Acuerden también un punto de encuentro: los teléfonos pueden fallar.',
    boton: abrir('Crear mi familia'),
  },
  {
    clave: 'mochila', espera: 4, foto: 'campamento',
    asunto: 'La mochila de emergencia, paso a paso',
    resumen: 'Qué guardar para que tu casa aguante 72 horas.',
    titulo: 'Tu mochila de emergencia',
    intro: 'La idea es que tu familia pueda arreglárselas sola al menos 72 horas. Casi todo ya está en tu casa.',
    puntos: [
      ['Agua', 'Dos litros por persona al día, mejor en botellas chicas.'],
      ['Comida', 'Que no se eche a perder ni haya que cocinar. Suma un abrelatas.'],
      ['Luz y radio', 'Linterna y radio a pilas o dínamo, con pilas de repuesto.'],
      ['Salud', 'Botiquín y los medicamentos que toma cada uno.'],
      ['Papeles y efectivo', 'Copias de documentos, llaves y algo de dinero en billetes chicos.'],
      ['Lo especial de tu casa', 'Pañales, lentes, ayudas técnicas y comida para las mascotas.'],
    ],
    nota: 'Déjala cerca de la salida y que todos sepan dónde está. Según las recomendaciones de SENAPRED.',
    boton: abrir(),
  },
  {
    clave: 'sismo', espera: 7, foto: 'casual-dia',
    asunto: 'Qué hacer antes, durante y después de un temblor',
    resumen: 'Tres momentos, pocas cosas que recordar.',
    titulo: 'Si tiembla fuerte',
    intro: 'Nadie puede saber cuándo va a temblar. Lo que sí puedes es saber qué hacer.',
    puntos: [
      ['Antes', 'Elige con tu familia el lugar de protección de cada pieza. Aprende a cortar la luz, el agua y el gas.'],
      ['Durante', 'Protégete y afírmate debajo o al lado de algo firme, lejos de ventanas. Si tu casa es de adobe o autoconstrucción, sal de inmediato.'],
      ['En la costa', 'Si el sismo te hizo difícil mantenerte en pie, no esperes el aviso: ve a una zona segura, a 30 metros sobre el nivel del mar.'],
      ['Después', 'Ilumina solo con linterna, nunca con velas ni fósforos: puede haber una fuga de gas. Vienen réplicas.'],
    ],
    nota: 'Según las recomendaciones de SENAPRED.',
    boton: abrir('Ver los últimos sismos'),
  },
  {
    clave: 'hablar', espera: 7, foto: 'deportivo-dia',
    asunto: 'Cinco cosas que puedes preguntarme',
    resumen: 'Tócame y háblame, como a cualquiera.',
    titulo: 'Háblame, para eso estoy',
    intro: 'Toca mi cara en la app y pregúntame con tus palabras. Por ejemplo:',
    puntos: [
      ['El tiempo', '«¿Va a llover mañana en la tarde?»'],
      ['Las alertas', '«¿Hay alguna alerta en mi comuna?»'],
      ['Los temblores', '«¿Dónde fue el último temblor?»'],
      ['El camino', '«Llévame a Talca» y te guío por voz.'],
      ['Una duda', '«¿Qué echo en la mochila de emergencia?»'],
    ],
    nota: 'En Ajustes puedes activar «Buenos días de ZUMI»: cada mañana te cuento el clima de tu comuna.',
    boton: abrir('Hablar con ZUMI'),
  },
]

/** Después de la serie: un correo al mes, según la época del año en Chile (índice 0 = enero). */
export const MESES = [
  {
    clave: 'mes-01', foto: 'mezclilla-dia', asunto: 'Enero: cuida tu casa de los incendios forestales', resumen: 'Tres cosas que puedes hacer este fin de semana.',
    titulo: 'Verano sin incendios', intro: 'Con calor, viento y pasto seco, una chispa basta. Esto ayuda de verdad:',
    puntos: [['Despeja alrededor', 'Saca pasto seco, ramas y basura que puedan quemarse cerca de tu casa.'], ['Limpia el techo', 'Quita hojas y ramas del techo y las canaletas.'], ['Cuidado con el fuego', 'No botes colillas ni hagas fogatas en zonas con vegetación.'], ['Si ves humo', 'Llama al 130 (CONAF) o al 132 (Bomberos). Si te piden evacuar, sal de inmediato.']],
  },
  {
    clave: 'mes-02', foto: 'casual-dia', asunto: 'Febrero: si vas a la playa, mira esto primero', resumen: 'La vía de evacuación se busca antes, no después.',
    titulo: 'Playa con plan', intro: 'Al llegar a la costa, tómate dos minutos para esto:',
    puntos: [['Busca la vía de evacuación', 'Mira los letreros y el camino hacia la zona segura, a 30 metros sobre el nivel del mar.'], ['Reconoce la señal', 'Si un sismo te hace difícil mantenerte en pie, evacúa sin esperar aviso.'], ['No vuelvas antes', 'Un tsunami trae varias olas. Regresa solo cuando la autoridad lo diga.'], ['Con mucho calor', 'Agua seguido, sombra al mediodía, y nunca dejes a niños ni mascotas en el auto.']],
  },
  {
    clave: 'mes-03', foto: 'lector-dia', asunto: 'Marzo: el plan familiar de la vuelta a clases', resumen: 'Quién va a buscar a quién si algo pasa.',
    titulo: 'Vuelta a clases con plan', intro: 'Cada uno está en un lugar distinto durante el día. Acuerden hoy estas cosas:',
    puntos: [['Punto de encuentro', 'Uno cerca de la casa y otro por si no pueden llegar.'], ['Quién retira a los niños', 'Pregunta en el colegio cómo entregan a los alumnos en una emergencia.'], ['Un contacto fuera de la ciudad', 'A veces es más fácil comunicarse con alguien de otra región.'], ['Un papel en la mochila', 'Con los teléfonos importantes escritos: la batería se acaba.']],
  },
  {
    clave: 'mes-04', foto: 'invierno', asunto: 'Abril: prepara tu casa antes de la lluvia', resumen: 'Media hora ahora te ahorra una gotera después.',
    titulo: 'Antes de la primera lluvia', intro: 'Todavía hay días buenos para revisar la casa:',
    puntos: [['Techo y canaletas', 'Límpialos y repara las goteras. Hazlo acompañado y con día seco.'], ['Desagües', 'Saca hojas y basura de las rejillas de tu patio y tu vereda.'], ['Tu mochila', 'Cambia el agua, revisa las pilas y las fechas de la comida.'], ['Si vives cerca de un río o quebrada', 'Decide desde ya hacia dónde irías.']],
  },
  {
    clave: 'mes-05', foto: 'invierno', asunto: 'Mayo: la estufa y el gas que no se ve', resumen: 'El monóxido no tiene olor. Así lo evitas.',
    titulo: 'Calor sin peligro', intro: 'El monóxido de carbono no se ve ni se huele, y puede matar. Sale de estufas, braseros y calefones que queman mal.',
    puntos: [['Ventila todos los días', 'Aunque haga frío, deja entrar aire cuando uses la estufa.'], ['Nada de braseros adentro', 'Tampoco parrillas ni generadores dentro de la casa.'], ['Apaga antes de dormir', 'Y mantén la ropa lejos de la estufa.'], ['Dolor de cabeza, mareo o náuseas', 'Si les pasa a varios a la vez, salgan al aire libre y llamen al 131.']],
  },
  {
    clave: 'mes-06', foto: 'impermeable', asunto: 'Junio: lluvia fuerte, qué hacer y qué no', resumen: 'El agua que corre siempre gana.',
    titulo: 'Con lluvia fuerte', intro: 'Lo más peligroso no es mojarse: es el agua que corre.',
    puntos: [['No cruces', 'Ni a pie ni en auto por una calle inundada, un canal o un río crecido.'], ['Aléjate de quebradas y laderas', 'Con lluvia intensa puede bajar barro y piedras.'], ['Si entra agua a tu casa', 'Corta la luz solo si puedes hacerlo sin pisar agua.'], ['Mira las alertas', 'En ZUMI ves la alerta oficial de tu comuna y el radar de lluvia.']],
  },
  {
    clave: 'mes-07', foto: 'invierno', asunto: 'Julio: frío, heladas y los que más lo sienten', resumen: 'Un llamado a tus mayores vale mucho.',
    titulo: 'Los días más fríos', intro: 'El frío afecta más a guaguas, personas mayores y enfermos.',
    puntos: [['Llama a tus mayores', 'Pregunta si comieron, si están abrigados y si la estufa funciona bien.'], ['Cuidado al salir temprano', 'Puede haber escarcha en puentes y curvas con sombra. Maneja lento.'], ['Cubre las cañerías', 'Las que están a la intemperie pueden reventarse con la helada.'], ['¿Tienes plantas o cultivos?', 'Activa la alerta de heladas en ZUMI y te aviso antes.']],
  },
  {
    clave: 'mes-08', foto: 'lector-dia', asunto: 'Agosto: viento fuerte y cortes de luz', resumen: 'Qué amarrar, qué cargar y qué no tocar.',
    titulo: 'Que el viento no te pille', intro: 'Cuando anuncien viento, dedica diez minutos a esto:',
    puntos: [['Guarda o amarra', 'Maceteros, latas, juegos y todo lo que pueda volar.'], ['Carga el teléfono', 'Y deja la linterna a mano.'], ['No te acerques a cables caídos', 'Aunque parezcan apagados. Avisa a la compañía eléctrica o a Bomberos (132).'], ['Si se corta la luz', 'Desenchufa los aparatos delicados y usa linterna en vez de velas.']],
  },
  {
    clave: 'mes-09', foto: 'mezclilla-dia', asunto: 'Septiembre: un Dieciocho sin sustos', resumen: 'Volantines, asados y carretera.',
    titulo: 'Fiestas Patrias tranquilas', intro: 'Para celebrar y volver todos bien a la casa:',
    puntos: [['Volantín', 'Lejos de los cables y sin hilo curado, que es peligroso y está prohibido.'], ['Asado', 'Al aire libre, lejos del pasto seco, y apaga bien las brasas con agua.'], ['Carretera', 'Si tomaste, no manejes. Descansa cada dos horas.'], ['Antes de salir', 'Mira en ZUMI el clima del camino.']],
  },
  {
    clave: 'mes-10', foto: 'casual-dia', asunto: 'Octubre: practica tu plan en diez minutos', resumen: 'Hagan un simulacro en la casa.',
    titulo: 'Un simulacro en tu casa', intro: 'Un plan que se practica funciona. Háganlo este fin de semana, casi como un juego:',
    puntos: [['Digan «¡temblor!»', 'Y que cada uno vaya a su lugar de protección.'], ['Salgan al punto de encuentro', 'Con la mochila, por el camino que usarían de verdad.'], ['Midan el tiempo', 'Y conversen qué los demoró.'], ['Piensen en todos', 'Quién ayuda a los niños, a los mayores y a las mascotas.']],
  },
  {
    clave: 'mes-11', foto: 'deportivo-dia', asunto: 'Noviembre: limpia antes de que llegue el calor', resumen: 'Es el mejor momento para prevenir incendios.',
    titulo: 'Adelántate al verano', intro: 'Lo que limpies ahora no se quema en enero.',
    puntos: [['Corta el pasto', 'Alrededor de tu casa, antes de que se seque. Hazlo temprano, no con calor y viento.'], ['Mueve la leña', 'Guárdala lejos de las paredes.'], ['Accesos libres', 'Que un carro de Bomberos pueda entrar a tu calle.'], ['Dos salidas', 'Conoce más de un camino para evacuar tu sector.']],
  },
  {
    clave: 'mes-12', foto: 'elegante-dia', asunto: 'Diciembre: antes de salir de vacaciones', resumen: 'Tu casa segura y tu viaje tranquilo.',
    titulo: 'Vacaciones tranquilas', intro: 'Un repaso corto antes de cerrar la puerta:',
    puntos: [['Tu casa', 'Cierra el gas y el agua, y desenchufa lo que no uses.'], ['Tu destino', 'Agrega esa comuna en ZUMI para ver su clima y sus alertas.'], ['Tu auto', 'Agua, linterna y botiquín. Revisa los neumáticos.'], ['Luces de Navidad', 'Apágalas al dormir y al salir.']],
  },
]
