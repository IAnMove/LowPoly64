# Personajes por piezas

El botón **Personajes por piezas** de la barra lateral abre la ventana. También se abre con `/?studio=characters`.

Sirve para personas, animales, criaturas y objetos con cara, de cuerpo entero. El personaje entra en la escena como un objeto más: se mueve, se guarda, se deshace, se duplica y se exporta en GLB con sus animaciones.

## Crear uno

- **Con una frase.** Con un modelo conectado, el botón **Crear** le manda la frase. Sin modelo, **Copiar instrucciones** las lleva a cualquier otro y su respuesta se pega en **Pegar o ver la ficha**.
- **A mano.** Elige un ejemplo y cámbialo.

Se puede cambiar cuántas cabezas (1 a 7), ojos por cabeza (0 a 12), brazos (0 a 8) y piernas (0 a 12) tiene, además de los tamaños, las piezas, los colores y el estilo: dibujo animado, espuma, cripta o cute.

Para cambiar uno que ya está en la escena, selecciónalo y abre la ventana. El botón pasa a ser **Cambiar en la escena** y conserva su sitio.

## La ficha

El modelo elige piezas y proporciones por su nombre, sin coordenadas del cuerpo. Lo que no está en las listas lo modela como pieza libre, con formas sencillas. También puede modelar así la cabeza o el cuerpo entero, por ejemplo una tetera.

La lectura admite sinónimos, plurales, erratas y texto alrededor. La ventana avisa de las palabras que no conoce.

`altura` es lo que mide en la escena, en metros, de 0,2 a 6. Sin ella, la altura sale de las proporciones.

## Cómo funciona

1. `guide.js` tiene las instrucciones para el modelo y `plan.js` los cambios que hace la ventana.
2. `engine/leer.js` entiende la ficha. `engine/armar.js` busca dónde toca cada pieza y calcula las medidas. `engine/criatura.js` crea el personaje vivo, con muelles.
3. `bake/` graba ese personaje actuando 16 animaciones y lo convierte en un GLB corriente, con esqueleto y texturas.
4. `scene.js` lo pone en la escena y `saved.js` lo guarda con su ficha.

Otros módulos usan solo `api.js`: `characterPrompt`, `readCharacter`, `addCharacter` y `CHARACTER_STYLES`.

`engine/` y `bake/` conservan los nombres en español del taller donde nacieron.

## Límites

- Añadir uno a la escena tarda unos segundos, porque se graban sus animaciones.
- Cada personaje ocupa varios megas en la escena guardada.
- La luz del editor es más plana que la de la ventana, y las telas se ven más sencillas.
- La voz es un balbuceo.
