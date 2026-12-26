# Personajes por piezas

El botón **Personajes por piezas** de la barra lateral abre la ventana. También se abre con `/?studio=characters`.

Sirve para personas, animales, criaturas y objetos con cara, de cuerpo entero. El personaje entra en la escena como un objeto más: se mueve, se guarda, se deshace, se duplica y se exporta en GLB con sus animaciones.

## Crear uno

- **Con una frase.** Con un modelo conectado, el botón **Crear** le manda la frase. Sin modelo, **Copiar instrucciones** las lleva a cualquier otro y su respuesta se pega en **Pegar o ver la ficha**.
- **A mano.** Elige un ejemplo y cámbialo.

Se puede cambiar cuántas cabezas (1 a 7), ojos por cabeza (0 a 12), brazos (0 a 8) y piernas (0 a 12) tiene, además de los tamaños, las piezas, los colores y el estilo: dibujo animado, espuma, cripta o cute.

Para cambiar uno que ya está en la escena, selecciónalo y abre la ventana. El botón pasa a ser **Cambiar en la escena** y conserva su sitio.

## Marionetas

En **Estilo**, la fila **Marionetas** tiene cuatro looks con motor propio: espuma, cripta, ocaso y cute. No se montan por piezas, así que en lugar de contadores tienen un reparto:

- **Ya hechas.** Las 31 de espuma, las 6 de la cripta, las 26 del ocaso (6 a mano y 20 de DeepSeek) y las 8 cute, con el mismo aspecto que en sus páginas.
- **Cruzar** mezcla la que se ve con otra, e **Inventar otra al azar** hace una nueva. Las de espuma no tienen estas dos opciones.
- **Crear** le pide al modelo una marioneta nueva en ese look. El número de cabezas o de brazos se dice en la frase.

Los mismos estilos salen en **Pide lo que quieras**.

## Voz y exportar

Sirve para cualquier personaje, por piezas o marioneta. También se llega desde **Voz y GLB** en Marionetas y desde **Ponerle voz y exportar** después de pedir un personaje.

Retrovisor no crea voces: el audio lo traes tú, grabado o hecho con otro programa.

1. Añade uno o varios audios, hasta 12 de 3 minutos. ▶ los prueba con la boca sincronizada.
2. **Descargar GLB** da un archivo con esqueleto, texturas, las animaciones de siempre y una más por audio, con su nombre. **Para vídeo** lleva todo el pelo y texturas grandes; **Ligero** pesa menos.
3. En hocuspocus, sube el GLB en 3D Video, elige la animación con el nombre del audio y pon ese audio en la banda sonora, empezando en el mismo segundo.

**Añadir a la escena** también lleva esas animaciones. La escena guarda el movimiento de la boca, no el sonido.

En el GLB descargado, las marionetas miden 1,7 m. En la escena miden 1 m.

## La ficha

El modelo elige piezas y proporciones por su nombre, sin coordenadas del cuerpo. Lo que no está en las listas lo modela como pieza libre, con formas sencillas. También puede modelar así la cabeza o el cuerpo entero, por ejemplo una tetera.

La lectura admite sinónimos, plurales, erratas y texto alrededor. La ventana avisa de las palabras que no conoce.

`altura` es lo que mide en la escena, en metros, de 0,2 a 6. Sin ella, la altura sale de las proporciones.

### Lo que usa

- `brazos.lleva` es lo que tiene en las manos. `manos: 2` lo agarra con las dos, `sujeta` dice cómo (levanta, apunta, hombro o muestra) y `hace` qué hace con ello (golpea, toca, bebe, remueve, barre, agita, lee u ofrece). Esa acción se graba como una animación más, `Use`.
- `monta` es lo que lleva debajo: escoba, silla, taburete, alfombra, tabla o nube, o una pieza libre con su `asiento`, su `manillar` y su `estribo`. El programa lo sienta, dobla las piernas y pone las manos en el manillar.
- `cuerpo.postura: "sentado"` lo sienta en el suelo. `tumbado` lo echa a dormir y `corriendo` lo pone al galope. `a cuatro patas` con dos piernas es un tiranosaurio o un avestruz.
- `cuerpo.largo` es lo que mide un cuerpo a cuatro patas del pecho a la cola: 1 un gato, 2 un perro salchicha.
- `piernas.pie` y `brazos.mano` admiten dos valores, derecha e izquierda. `palo` es una pata de palo.
- Una pieza libre con `"en":"delante"` se pone en el suelo, delante, a la altura de las manos: una batería, un piano, un caldero, un yunque. Si el personaje va montado, es un pasajero o una carga y va detrás de él.
- `lleva` puede ser una lista con una cosa por mano, para quien tiene más de dos.
- `asa` es el punto por donde la mano agarra una pieza libre.

En `engine/agarre.js` están las cuentas de manos, asientos y acciones. No hay un molde por objeto: salen de la forma de cada pieza.

## Cómo funciona

1. `guide.js` tiene las instrucciones para el modelo y `plan.js` los cambios que hace la ventana.
2. `engine/leer.js` entiende la ficha. `engine/armar.js` busca dónde toca cada pieza y calcula las medidas. `engine/criatura.js` crea el personaje vivo, con muelles.
3. `bake/` graba ese personaje actuando 16 animaciones, 17 si lleva algo, y lo convierte en un GLB corriente, con esqueleto y texturas.
4. `scene.js` lo pone en la escena y `saved.js` lo guarda con su ficha.

Otros módulos usan solo `api.js`: `CHARACTER_STYLES`, `openStyle` (que da `prompt`, `read` y `create` de cada estilo), `addCharacter` y `bakeCharacter`.

`puppets.js` abre los looks de marioneta: `gothic/` es la cripta y el ocaso, `cute/` las cute y `foam.js` adapta las de `src/modules/puppets/`. `voices.js` convierte un audio en la apertura de la boca, 30 valores por segundo.

`engine/` y `bake/` conservan los nombres en español del taller donde nacieron.

## Límites

- Añadir uno a la escena tarda unos segundos, porque se graban sus animaciones.
- Cada personaje ocupa varios megas en la escena guardada.
- La luz del editor es más plana que la de la ventana, y las telas se ven más sencillas.
- Sin un audio propio, la voz es un balbuceo.
- hocuspocus no mueve la mandíbula con sus propias voces: hace falta la animación hecha aquí.
