# Fundir y animar, mover con relaciones y jugar una escena

Todo lo de esta página funciona en local. Ninguna acción llama a un modelo.

## Fundir y animar

Abre **Objetos con IA** y pulsa **Fundir y animar**. El editor une las piezas en una sola malla con piel, pinta un atlas y crea un esqueleto con siete movimientos: reposo, caminar, correr, saltar, saludar, atacar y caer. A la izquierda queda el montaje de piezas y a la derecha el resultado, con la misma cámara.

| Formato | Triángulos | Textura |
|---|---|---|
| PSX | 900 | 256 px, 5 bits por canal |
| PS2 | hasta 2400 | 512 px |

El resultado se descarga como GLB o entra en la escena con sus animaciones. La receta de piezas sigue siendo el original editable. Las máquinas y los objetos duros quedan mejor con el montaje normal.

### Esqueleto primero

Un personaje se puede pedir por su esqueleto: una línea por masa, extremidad o rasgo. El programa construye el cuerpo, las articulaciones y la piel.

```text
name Zorro cartero
trunk #1F5563 38x32x26 belly #E8D9B5
head #C8552C 34x40x34 snout 10x15 #E8D9B5
legs #274A57 24x11 foot #3B2418
arms #1F5563 30x9 down hand #C8552C
tail #C8552C 46x13 up tip #F4F0E4
+ gorra #1F5563 Y @headTop+0-7+0,36,32 @headTop+0+3+0,30,26
```

Medidas en centímetros. `stance` admite `two`, `four` o `none`. Una línea que empieza por `+` es un trazo libre, y puede colgarse de `@handL`, `@handR`, `@head`, `@headTop`, `@face`, `@chest`, `@back`, `@hip` o `@tailTip`. El nombre no cambia la geometría. **Copiar prompt** copia las instrucciones para cualquier modelo.

### Pintar con un modelo de imagen

Descarga las vistas de frente y espalda, píntalas sin mover la silueta y cárgalas. El color se proyecta sobre el atlas. Lo que ninguna de las dos vistas muestra conserva su pintura anterior.

### Traer un modelo de otra IA

**Elegir GLB** reduce una malla ajena al presupuesto de PSX o PS2 y conserva sus colores. No le añade esqueleto.

## Mover una pieza con lo que lleva encima

En el panel **Editar el plano**, elige una pieza y usa **Mover en la escena**. Los objetos apoyados, las sillas y los comensales sentados la siguen, también si la mesa o la estantería son un conjunto que el modelo montó con cajas. Las relaciones se leen de las coordenadas del plano. No hay campos nuevos en el JSON. Un personaje de pie junto a un mostrador no se mueve con él.

## Filtro de borradores

Los tres bocetos se miden en local: partes sueltas, detalles ocultos, colores y proporción. **Más sólido** aparece solo si uno saca al menos cinco puntos al siguiente. Mide la construcción, no el gusto.

## Escena jugable

**Escena jugable · HTML** exporta lo que hay en el editor a un archivo que se abre sin conexión. Cada cámara guarda una imagen y su profundidad, y solo el personaje se dibuja en vivo, como en los juegos de cámara fija de PSX. El editor:

1. calcula dónde se puede caminar a partir de los triángulos;
2. elige hasta tres cámaras que muestran suelo nuevo;
3. usa el último personaje fundido, o un zorro de ejemplo.

Flechas o WASD para moverse, Mayús para correr, Espacio, E y F para saltar, saludar y atacar, y C para cambiar de cámara. En el móvil hay un mando táctil. Las animaciones de la escena quedan congeladas en la imagen.

## Desde Node

```js
import { figure, retroMesh, skinGLB } from 'lowpoly64-editor/object-api';

const built = figure({ figure: ['trunk #1F5563 38x32x26', 'legs #274A57 24x11'] });
const { glb } = skinGLB(built.design, { look: 'ps2', joints: built.joints });
```
