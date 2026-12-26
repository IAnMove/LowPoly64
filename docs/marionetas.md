# Marionetas

El botón **Marionetas** de la barra lateral abre un teatrillo con marionetas de mano de espuma, fieltro, pelo y plumas. Hablan con una voz inventada, siguen el puntero con la mirada y mueven los brazos con varillas.

También se abre con una dirección: `/?studio=puppets&puppet=borrasca`.

## Qué se puede hacer

- Elegir una de las 31 que ya vienen: 6 hechas a mano y 25 nacidas de una frase.
- Crear otra con una frase. **Crear** pregunta al modelo de [la configuración común](pedir-lo-que-quieras.md#la-clave). Sin clave, **Copiar instrucciones**, dentro de **Pegar o editar una ficha**, lleva la frase a otro chat y su respuesta se pega en ese cuadro.
- Hacer que hable, verla por detrás, abrirle la boca y cambiar el largo del pelo y el color.
- Guardar una imagen, o un vídeo con voz que dura lo que dura su frase.

Las marionetas creadas se guardan en el navegador, hasta 40. Al llegar a ese número, la más antigua deja sitio.

## El patrón

El modelo no escribe geometría de triángulos. Escribe un patrón de costura en JSON: primero `plan`, con las cosas visibles que hacen reconocible la idea y dónde irá cada una, y después cabeza o cabezas, cuerpo, ropa, brazos con su postura y lo que sujetan, piernas, cola, alas y piezas libres. Una pieza libre es lo que no está en ninguna lista (una cornamenta, una guitarra, una maceta) y se hace con formas blandas: bola, miembro, camino, caja, cono, anillo, cúpula y recorte de fieltro.

Las instrucciones están en `tailor/guide.js`. **Crear** deja que el modelo piense antes de contestar, si sabe hacerlo; suele tardar menos de un minuto. Cuando tarda demasiado o se queda sin sitio, se pide la respuesta rápida.

El taller, en `src/modules/puppets/tailor/`, no tiene marionetas hechas:

- `read.js` entiende el patrón y mantiene cada medida dentro de lo que se puede coser.
- `figure.js` hace el cuerpo de cualquier complexión y lo une todo. `head.js` hace las cabezas, el pelo y los gorros.
- `clothes.js` corta cada prenda sobre el cuerpo que encuentra, así que la misma chaqueta vale para un palo y para un barril.
- `cloth.js` pone las telas y asienta las piezas: lo que flota baja hasta tocar y lo que se ha quedado dentro sale.
- `shapes.js` tiene las formas, los estampados y los recortes.

### La misma frase, otra marioneta

Pedir dos veces lo mismo daba dos veces la misma marioneta. Ahora `src/modules/characters/takes.js` hace antes una pregunta corta: el modelo imagina ocho versiones distintas de la idea, y una al azar se añade a la petición. No se repite ninguna hasta que se han usado todas. Lo que dice la frase es ley en todas: el sexo, los objetos y las señas que la hacen reconocible. Si la pregunta corta falla o la frase es muy larga, se construye tal como se ha pedido.

Las fichas anteriores, las de `cards.json` y las hechas a mano siguen con `card.js` y `puppet.js`, y no cambian. Se distinguen porque un patrón trae `plan`, `clothes`, `pieces`, `legs` o `heads`.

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
- El modelo decide las formas libres, y a veces una pieza pequeña no se reconoce. Pedir otra vez la misma frase da un patrón distinto.
- El teatrillo completo dibuja unos 2,8 millones de triángulos. Un equipo lento recibe menos capas de tela y menos resolución.
