# Fundir y animar, mover con relaciones y jugar una escena

Todo lo de esta página funciona en local. Ninguna acción llama a un modelo.

## Fundir y animar

Abre **Objetos con IA** y pulsa **Fundir y animar**. El editor une las piezas en una sola malla con piel, pinta un atlas y crea un esqueleto con once movimientos: reposo, caminar, correr, saltar, saludar, atacar, recibir un golpe, caer, hablar, celebrar y bailar. A la izquierda queda el montaje de piezas y a la derecha el resultado, con la misma cámara.

| Formato | Triángulos | Textura |
|---|---|---|
| PSX | 900 | 256 px, 5 bits por canal |
| PS2 | hasta 2800 | 512 px |
| PS3 | hasta 9000 | 1024 px, con relieve, brillo y metal |

Los extremos redondos de brazos y piernas se convierten en manos, puños, zapatos o patas. Una mano que sujeta una vara se cierra sobre ella. Los ojos y la boca se dibujan sobre la piel con párpado, iris y brillo, y el personaje parpadea y mueve los labios. Cada color se pinta según su material: tela con pliegues y costuras, pelo, cuero, metal, madera, piedra o piel. Todo se decide por la forma, el color y el material de las piezas, nunca por su nombre.

Los movimientos se calculan para cada esqueleto. El pie apoyado se queda quieto en el suelo y las rodillas doblan hacia delante. Antes de un golpe o de un salto el cuerpo coge impulso, y después se asienta. La capa, el pelo largo, la cola y los tentáculos llegan un poco más tarde que el cuerpo. Un arma sigue a la mano que la lleva. Cada clip que avanza guarda en `extras.speed` cuántos metros por segundo anda, para que el juego mueva al personaje a esa velocidad y los pies no patinen.

El resultado se descarga como GLB o entra en la escena con sus animaciones. La receta de piezas sigue siendo el original editable. Las máquinas y los objetos duros quedan mejor con el montaje normal.

### Crear un personaje

Describe el personaje en una frase, como «un tigre karateka». Hay dos formas de pedirlo:

- **Crear con** seguido del nombre de tu modelo envía la frase al servidor de tu perfil local, el de `.retrovisor/.env`, y construye la respuesta. Solo aparece con `npm run dev` y un perfil válido. La clave se queda en Node.
- **Copiar prompt** copia las instrucciones con tu frase para pegarlas en cualquier otro modelo.

Las instrucciones piden el nombre y las frases en el idioma del editor.

Un personaje se puede pedir por su esqueleto: una línea por masa, extremidad o rasgo. El programa construye el cuerpo, las articulaciones y la piel.

```text
name Zorro cartero
trunk #1F5563 38x32x26 belly #E8D9B5
head #C8552C 34x40x34 snout 10x15 #E8D9B5
legs #274A57 24x11 foot #3B2418
arms #1F5563 30x9 down hand #C8552C
tail #C8552C 46x13 up tip #F4F0E4
+ gorra #1F5563 Y @headTop+0-7+0,36,32 @headTop+0+3+0,30,26
say ¡Correo urgente! Traigo una carta para ti.
```

La ropa y el pelo también caben en una línea y se ajustan solos al cuerpo:

```text
hair #B5432E 26 long
beard #2A1C18 18
collar #E8DEC8 5
belt #3A2418 6 buckle #D9B24A
skirt #A8324A 24x52
hat #1F5563 20x46 brim band #D9B24A
eyewear #26202C glasses
wings #6A4A9E:leather 46x34 up bat
cape #A8324A 60x44
pads #D9B24A:metal 16
horns #2A2430 14x2 antenna tip #D9B24A
marks #7E2338 stripes
shell #3F6B3A 30 round rim #D9B24A
eyes #FFFFFF 9 pupil #3F7FD0 angry
```

`hair` admite `short`, `long`, `spiky`, `bun`, `ponytail`, `pigtails` o `mane`, que en un cuerpo de cuatro patas baja por el cuello. `hat` admite `cap`, `brim`, `cone`, `tall`, `chef`, `crown`, `hood` o `helmet`, y lo que cuelgue de `@headTop` se apoya encima. `eyewear` admite `glasses`, `goggles`, `monocle`, `visor`, `patch`, `mask` o `mouthmask`: el visor y el parche tapan ojos, `mask` pinta un antifaz alrededor de los ojos y `mouthmask` tapa la boca. `wings` admite `feather`, `bat` o `bug`; sin esa palabra, el cuero y la piel dan alas de murciélago y lo demás da plumas. `pincer` al final de `arms` cambia las manos por pinzas. `horns` admite `curl`, `single`, `antenna` o `antlers`, y `tip` da color a la punta de una antena. `marks` pinta un dibujo sobre el color del cuerpo: `stripes`, `spots`, `patches`, `mosaic` o `checks`. En un animal sigue el pelaje, aunque lleve ropa de otro color, y en una persona estampa la ropa; `clothes` lo lleva a la ropa de un animal. `shell` pone un caparazón `round` o una concha `spiral`, y `rim` es el color del borde. `tail` admite `up`, `down`, `curl` o `fin`, que añade una aleta; con `float`, una cola `down` o `fin` cuelga de las caderas en lugar de las piernas. `ears` admite `point`, `round`, `long` o `down`; en una cara humana salen a los lados de la cabeza. `eyes` admite `calm`, `wide`, `sleepy`, `angry`, `happy` o `sad`. `mouth` admite `smile`, `open` o `frown`. Un color puede llevar su material, como `#9AA4AF:metal`. Cada línea `say` es una frase que el personaje dirá en la escena jugable, y viaja dentro del GLB.

Medidas en centímetros. `stance` admite `two`, `four`, `none` o `float`. Con `float` el cuerpo flota y los trazos que cuelgan de la cadera se mueven como tentáculos. Una línea que empieza por `+` es un trazo libre, y puede colgarse de `@handL`, `@handR`, `@head`, `@headTop`, `@face`, `@chest`, `@back`, `@hip` o `@tailTip`. El nombre no cambia la geometría.

#### Planes de modelos pequeños

Un modelo pequeño suele escribir el plan casi bien. El estudio lee el texto con tolerancia y te enseña lo que ha cambiado en **Arreglado al leer**:

- Quita saludos, listas, numeración, bloques de código y objetos JSON.
- Traduce colores por su nombre en español o inglés, tonos de tres cifras, `cm` y sinónimos como `body`, `apron` o `scarf`.
- Completa el tronco o la cabeza cuando faltan, y alarga un cuerpo de cuatro patas más ancho que largo.
- Acerca al cuerpo o a la mano los adornos que quedan flotando sin tocar nada.
- Añade los brazos que faltan cuando el personaje sostiene algo, y quita un rasgo con medida cero.
- Afina una barra más ancha que el puño que la sujeta.
- Adelanta el brazo que sostiene algo en vertical, para que no atraviese el hombro.
- Descarta hasta ocho trazos libres imposibles y conserva el resto del personaje.

Un plan correcto pasa sin cambios.

### Pintar con un modelo de imagen

Descarga las vistas de frente y espalda, píntalas sin mover la silueta y cárgalas. El color se proyecta sobre el atlas. Lo que ninguna de las dos vistas muestra conserva su pintura anterior.

### Traer un modelo de otra IA

**Elegir GLB** reduce una malla ajena al presupuesto de PSX, PS2 o PS3 y conserva sus colores. No le añade esqueleto.

## Edición Retro del catálogo

En **Plantillas**, la edición **Retro** es la que se abre por defecto. Sustituye 55 personajes, animales y monstruos de bloques por figuras de una sola piel, con cara dibujada y los once movimientos. Los botones **PSX**, **PS2** y **PS3** eligen el acabado de la siguiente que pulses. La primera vez tarda unos segundos, porque se construye en tu equipo. La segunda copia es inmediata. **Workshop** y **Studio** siguen ahí con los modelos anteriores.

Cada figura es un plan de texto en `src/data/figures/`, igual que los que escribe un modelo. El resto del catálogo no cambia de forma. Los moldes, los personajes de prueba y los personajes con esqueleto de bloques estrenan los movimientos nuevos.

Varios personajes animados se mueven a la vez. El que tiene la línea de tiempo es el que está seleccionado, y los demás siguen con el movimiento en bucle que tenían. Para parar uno, selecciónalo y pulsa detener. En las escenas de la pestaña AI, las personas respiran y miran alrededor sin soltar lo que sujetan. Ese movimiento solo existe en el visor. Las capturas, las exportaciones y las escenas guardadas usan la pose original.

## Mover una pieza con lo que lleva encima

En el panel **Editar el plano**, elige una pieza y usa **Mover en la escena**. Los objetos apoyados, las sillas y los comensales sentados la siguen, también si la mesa o la estantería son un conjunto que el modelo montó con cajas. Las relaciones se leen de las coordenadas del plano. No hay campos nuevos en el JSON. Un personaje de pie junto a un mostrador no se mueve con él.

## Filtro de borradores

Los tres bocetos se miden en local: partes sueltas, detalles ocultos, colores y proporción. **Más sólido** aparece solo si uno saca al menos cinco puntos al siguiente. Mide la construcción, no el gusto.

## Escena jugable

**Escena jugable · HTML** exporta lo que hay en el editor a un archivo que se abre sin conexión. Cada cámara guarda una imagen y su profundidad, y solo los personajes se dibujan en vivo, como en los juegos de cámara fija de PSX. El editor:

1. calcula dónde se puede caminar a partir de los triángulos;
2. elige hasta tres cámaras que muestran suelo nuevo;
3. usa el último personaje fundido como protagonista, o un zorro de ejemplo;
4. coloca como vecinos a los otros personajes que hayas fundido en esta visita, hasta tres. Si no hay, añade dos de ejemplo.

Al acercarte a un vecino, te mira y te saluda. Con E se abre el diálogo, con su retrato y sus frases `say`. Las lámparas y los fuegos oscilan, los personajes proyectan sombra y todos los sonidos se generan en el propio archivo.

Flechas o WASD para moverse y Mayús para correr. E habla o saluda, Espacio salta, F ataca, R celebra, C cambia de cámara y M quita el sonido. Si el sistema pide menos movimiento, las luces no oscilan. En el móvil hay un mando táctil. Las animaciones de la escena quedan congeladas en la imagen.

## Desde Node

```js
import { figure, retroMesh, skinGLB } from 'lowpoly64-editor/object-api';

const built = figure({ figure: ['trunk #1F5563 38x32x26', 'legs #274A57 24x11'] });
const { glb } = skinGLB(built.design, { look: 'ps2', joints: built.joints });
```

`figure(input, { repair: true })` aplica la misma lectura tolerante. Devuelve además `figure`, las líneas ya limpias, y `repairs`, la lista de cambios. Sin esa opción un plan incorrecto devuelve sus errores.
