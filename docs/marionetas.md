# Marionetas

El botón **Marionetas** de la barra lateral abre un teatrillo con marionetas de mano de espuma, fieltro, pelo y plumas. Hablan con una voz inventada, siguen el puntero con la mirada y mueven los brazos con varillas.

También se abre con una dirección: `/?studio=puppets&puppet=borrasca`.

## Qué se puede hacer

- Elegir una de las 31 que ya vienen: 6 hechas a mano y 25 nacidas de una frase.
- Crear otra con una frase. Con `npm run dev` y un perfil local en `.retrovisor/.env`, el botón **Crear con** pregunta a ese modelo. En cualquier otro sitio, **Copiar prompt** lleva la frase y las instrucciones a otro modelo, y su respuesta se pega en el cuadro.
- Hacer que hable, verla por detrás, abrirle la boca y cambiar el largo del pelo y el color.
- Guardar una imagen, o un vídeo con voz que dura lo que dura su frase.

Las marionetas creadas se guardan en el navegador, hasta 40. Al llegar a ese número, la más antigua deja sitio.

## La ficha

El modelo no escribe geometría. Escribe una ficha JSON corta: forma y tela de la cabeza, boca, ojos, y solo lo que la idea pida de nariz, pelo, cuerpo, brazos, prendas y hasta 14 piezas sueltas. `guide.js` tiene las instrucciones y `cards.json` 25 ejemplos.

`card.js` decide las medidas, las uniones y los límites. Admite texto alrededor, comas de más, colores por su nombre y respuestas cortadas.

## Cómo funciona

1. `mesh.js` describe las formas con funciones de distancia y las convierte en malla. La boca es una tajada que se le corta a la cabeza.
2. `fabric.js` pone la tela. El fieltro son capas de la misma malla con una textura 3D de fibras. El pelo y las plumas son tiras plantadas en la superficie. La piel se dobla alrededor de la bisagra de la boca.
3. `puppet.js` junta cabeza, cuerpo, ojos, lengua y brazos, y los mueve con muelles. Cada sílaba abre la boca, levanta la cabeza y da un bote.
4. `voice.js` convierte la frase en sílabas y las canta con dos osciladores. `set.js` es el decorado y `stage.js` la cámara y el reparto.
5. `own.js` guarda las fichas propias y `panel.js` es la ventana.

## Límites

- En la escena y en el GLB las telas se convierten en capas y texturas corrientes, y se ven algo más sencillas. **Voz y GLB** abre esa opción, explicada en [Personajes por piezas](personajes-por-piezas.md#voz-y-exportar).
- Un modelo que ya existe no se convierte en marioneta. La marioneta nace así desde su ficha.
- La voz es un balbuceo. No pronuncia palabras.
- Se le dan peor las cosas que quedan detrás del cuerpo, como colas y caparazones, y los objetos cuya forma no se parece a una cabeza.
- El teatrillo completo dibuja unos 2,8 millones de triángulos. Un equipo lento recibe menos capas de tela y menos resolución.
