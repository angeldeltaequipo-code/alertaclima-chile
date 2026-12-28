# Respuestas para pedir acceso a producción (Google Play)

Para el formulario que Play Console abre al cumplirse los 14 días de prueba cerrada (28 de diciembre de 2026).
Todo lo que dice aquí pasó de verdad. Si algo cambia antes de enviar, se corrige la respuesta, no se adorna.

## Parte 1 · Sobre la prueba cerrada

**1. ¿Cómo reclutaste a los usuarios de la prueba cerrada?**

Usamos un proveedor pagado de pruebas (Testers Community), que aportó 12 testers con dispositivos y versiones de Android distintos durante 14 días seguidos. Además la probamos nosotros a diario en Linares, Chile, en uso real: clima, alertas y rutas en auto.

**2. ¿Qué tan fácil fue reclutar testers?**

Fácil.

**3. Describe la participación de los testers durante la prueba.**

Play Console registró a los 12 testers participando los 14 días sin interrupciones. Según el informe del proveedor, probaron la app en distintos dispositivos y versiones de Android, revisando funciones, usabilidad y estabilidad. Al cierre recibimos ese informe escrito con sus observaciones.

**4. Resume los comentarios que recibiste y cómo los recopilaste.**

Los recopilamos con el informe escrito del proveedor y con nuestros propios registros de errores del servidor. No hubo cierres inesperados. Los testers reportaron un error al entrar con Google, pidieron un recorrido inicial más guiado y comentaron el rendimiento general. También sugirieron inglés por defecto, que descartamos porque la app es para Chile.

## Parte 2 · Sobre la app

**5. ¿A quién está dirigida la app?**

A personas y familias que viven en Chile y quieren saber, en palabras simples, qué pasa con el clima y las emergencias de su comuna: lluvia, calor, sismos, tsunami, incendios forestales y volcanes. Está pensada también para quien cuida a otros: padres, hijos de adultos mayores y vecinos.

**6. ¿Qué valor entrega a los usuarios?**

Reúne en un solo lugar las alertas oficiales de SENAPRED, los sismos y el pronóstico por comuna, y los explica con un personaje, ZUMI, que dice qué pasa y qué hacer. Suma un mapa en vivo, el clima del camino antes de viajar, la ubicación de la familia y un botón SOS con los números de emergencia. No predice sismos ni reemplaza a los organismos oficiales: los acerca.

**7. ¿Cuántas instalaciones esperas el primer año?**

1.000 – 10.000.

## Parte 3 · Preparación para producción

**8. ¿Qué cambiaste en la app a partir de lo aprendido en la prueba?**

Corregimos el inicio de sesión con Google: la base de datos se había quedado sin cuota y el servidor se suspendía; pasamos el servidor a un plan pagado siempre encendido y la base a un proyecto nuevo. La entrada ahora reintenta sola si el servidor tarda y permite mirar la app sin cuenta. Mejoramos la navegación (recalcula la ruta al desviarse y lo avisa por voz) y la ficha de la tienda.

**9. ¿Cómo decidiste que la app está lista para producción?**

Pasaron 14 días de prueba con 12 testers sin cierres inesperados. El único error reportado, el inicio de sesión con Google, quedó corregido. Una revisión automática comprueba cada día el servidor, las alertas, los sismos, las cuentas y la voz, y hoy pasa completa. Las pruebas automáticas del cliente y del servidor también pasan.

**10. ¿Qué hiciste distinto esta vez?**

(Solo si Google lo pregunta: aparece cuando ya se pidió acceso antes.) Es la primera vez que pedimos acceso a producción para esta app.

---

Antes de enviar, revisar tres cosas:

- La respuesta 9 dice que el inicio de sesión quedó corregido: hay que entrar una vez con una cuenta de Google real y comprobarlo.
- La respuesta 8 habla de mejoras que están en el código pero no en la versión que tienen los testers en Play (subida el 17 de diciembre). Para que sea cierta al publicar, hay que subir la versión nueva firmada.
- La respuesta 7 es una estimación prudente; se puede cambiar por la que Angel prefiera.
