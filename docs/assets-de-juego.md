# Assets de juego en Retrovisor

Retrovisor puede reconstruir el mismo plano con varios niveles de geometría, pintura e iluminación. La silueta, las proporciones, las uniones y el movimiento siguen en el plano. El acabado se calcula en tu equipo. Puedes cambiarlo sin volver a llamar al modelo.

## Probarlo en dos minutos

Desde el repositorio, instala las dependencias con `npm ci` y arranca `npm run dev`. Con el servidor en el puerto 5176, abre una de estas pruebas en una pestaña vacía.

| Prueba | Qué mirar |
| --- | --- |
| [Dron de rescate K7](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=kestrel) | Los dos rotores, el metal, los relieves del capó y el reflejo del objetivo. |
| [Aguja de mareas](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=mareas) | La repetición de las marcas, los perfiles de las alas y la aguja móvil. |
| [Lucerna](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=lucerna) | Nueve instrucciones de piezas, incluida una curva que forma las ocho varillas de la jaula. |
| [Zorro cartero](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=fox&finish=ps3) | Un personaje montado por piezas. Compara la gorra, la ropa y la bolsa. |
| [Reina exiliada](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps3) | Un retrato editable. Mira los ojos, las curvas del pelo y el brillo de la corona. |
| [Abadía](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=abbey&finish=ps3) | Cómo se comportan la luz y los materiales en un escenario. |

El dron, la brújula y el farol son ejemplos escritos a mano para el taller. El zorro, la reina y la abadía utilizan respuestas guardadas de DeepSeek Flash. Las seis pruebas funcionan sin clave. La generación de propuestas nuevas usa el proveedor que elijas y puede tener coste.

En **AI → Mi clave → Objeto**, elige una prueba **Taller** y pulsa **Probar · 0 tokens**. Al abrir **Usar otro chat sin clave**, el panel de envío queda desactivado hasta que cierres el modo local o se construya la respuesta. Con el resultado a la vista, cambia **Acabado** o abre el taller para editar el programa. Si ya hay trabajo en la escena, abre la prueba desde el selector y revisa la vista previa antes de añadirla.

### Visor comparativo sin conexión

Ejecuta `npm run demo:assets` con Chromium de Playwright instalado o con `PLAYWRIGHT_EXECUTABLE_PATH` apuntando a un navegador compatible. Se generan cuatro archivos principales en `artifacts/asset-lab/`.

- `Retrovisor-Assets.html` incluye el visor 3D con los modelos y texturas incrustados. Arrastra para girar, acerca con la rueda o dos dedos y pulsa **Comparar** para mover la divisoria. El botón de luz permite comprobar cómo cambia la superficie. Puedes guardar el GLB y el texto de la receta elegida.
- `Retrovisor-Assets.zip` incluye los doce GLB del dron, la brújula, el farol y el zorro, sus programas de taller, las recetas JSON y los ajustes aplicados a la respuesta original de Flash.
- `Retrovisor-LOD.zip` incluye los cuatro objetos con acabado PS3 para tres distancias de cámara. Los dos paquetes de modelos se pueden usar de forma independiente.
- `Retrovisor-Godot.zip` es un proyecto de Godot 4 con selector de objetos, animación y cambio automático de distancia. Para generar el ZIP basta con las dependencias de Retrovisor.

El comando comprueba las doce descargas del visor contra los archivos del ZIP y ensaya la presentación de escritorio y móvil. El HTML se puede abrir directamente en un navegador con WebGL 2.

## Elegir el acabado

| Acabado | Qué cambia | Cuándo usarlo |
| --- | --- | --- |
| PSX | Paleta corta, sombreado pintado y píxel marcado. | Objetos pequeños y una dirección artística de los noventa. |
| PS2 | Pintura más densa con filtro lineal sobre la geometría original. | Probar proporciones con pocos triángulos. |
| PS2+ · Ilustrado | Siluetas más redondeadas, transición suave entre caras, sombras pintadas y metal contenido. | Fantasía, personajes de aventura y piezas con mucho color. |
| PS3 · Materiales PBR | Más subdivisiones en las curvas, metal y rugosidad diferenciados, mapas de normales en superficies con relieve y materiales emisivos. | Objetos que se inspeccionan de cerca o bajo luces cambiantes. |

Los nombres identifican direcciones artísticas. El resultado es un modelo estilizado para visualizar y exportar en glTF 2.0. No se genera un ejecutable de consola. En personajes humanos y escenarios los acabados modernos utilizan la estructura corporal de PS2 y añaden detalle a la cara, el pelo, la ropa y los materiales. El plano canónico conserva `era: "ps2"` y usa `world.art: "ps2plus"` o `"ps3"`.

## Pedir más con pocas palabras

Prueba en **Objeto** con «Una radio de montaña PS3 de plástico crema, asa de goma, dial rojo, altavoz de rejilla y una luz verde». En **Personaje** prueba «Exploradora de salinas PS2+, abrigo turquesa, trenza alta y un broche de latón». Para un objeto, pide al modelo primero la silueta y después dos o tres materiales distinguibles. Usa una pieza para cada elemento que deba moverse o alterar el contorno. Reserva la pintura para costuras, ranuras y dibujos.

En el taller puedes pegar este programa y construir sin proveedor.

```text
finish(ps3)
bulb=profile(1.34,1.9,1.34,.27,.68,.94,1,.87,.41,.29) | paint(#14A9AC) | material(glass) | detail(scales,6,#9CFAE6)
heart=band(bulb,.38,.425) | paint(#6DFADE) | material(light)
foot=profile(1.32,.56,1.32,.93,1,.65,.56,.77,.94) | at(0,-.96,0) | paint(#BA7738) | material(metal) | detail(flute,20)
leaf=curve(.063,0,-.72,.54,.11,-.29,.686,0,.1,.699,-.13,.53,.534,0,.689,.37) | radial(8,y,bulb) | paint(#E8B959) | material(metal)
cap=profile(.92,.44,.92,1,.94,.79,.53,.64) | at(0,.82,0) | paint(#CE9144) | material(metal) | detail(flute,12)
loop=ring(.56,.118) | at(0,1.304,0) | paint(#E9AA51) | material(metal)
seal=ring(.465,.084) | at(0,-.14,.696) | paint(#E6BE61) | material(metal)
eye=sphere(.397,.397,.209) | at(0,-.14,.69) | paint(#D24634) | material(glass)
spark=sphere(.181,.181,.1) | front(eye) | inset() | paint(#FFA630) | material(light)
```

- Cambia la primera línea por `finish(ps2plus)` o `finish(ps2)` y compara la misma silueta.
- Cambia `radial(8,y,bulb)` por `radial(5,y,bulb)` para ver cómo una sola curva construye la jaula.
- Prueba `detail(inlay,4,#FFCC66)` en el cristal. Los motivos disponibles son `panel`, `vents`, `grip`, `wrap`, `flute`, `inlay`, `scales` y `circuit`. Admiten de 1 a 24 repeticiones y un color opcional. Una ranura pintada no perfora el objeto.
- Con `material(metal)`, `material(leather)` o `material(light)` el compilador decide cómo debe reaccionar la superficie. El cristal se trata como una superficie brillante opaca. Para ver la respuesta de los metales en un motor, usa luces y un entorno de reflexión.

## Llevarlo a otro programa

**GLB editable** conserva cada pieza en su propio nodo. **GLB para juego** está disponible en objetos de taller con PS2+ o PS3. Empaqueta el color y los datos de materiales en texturas compartidas. Agrupa el cuerpo fijo y mantiene separados los conjuntos que se mueven. Así, el K7 pasa de 103 piezas a tres mallas con un material, manteniendo sus dos rotores y sus 16 904 triángulos. Reducir las mallas no garantiza un archivo más pequeño. El atlas puede ocupar más que las texturas individuales.

Guarda también el programa o el JSON si quieres volver a modificar las relaciones y los motivos. El exportador normal de la escena mantiene los materiales de los personajes y decorados. La agrupación para juego se aplica al objeto de taller individual. Las colisiones y el esqueleto deformable se preparan en el motor o la herramienta de animación.

### Elegir la distancia de cámara

El selector junto a **GLB para juego** se aplica al archivo descargado. Puedes repetir la descarga a otra resolución sin cambiar la receta, la vista del editor ni el acabado. Las medidas corresponden al dron K7 con acabado PS3.

| Distancia | Atlas de color máximo | Triángulos | Tamaño del GLB |
| --- | ---: | ---: | ---: |
| Cerca (LOD 0) | 2048 × 2048 | 16 904 | 4,47 MB |
| Media (LOD 1) | 1024 × 1024 | 8 720 | 1,70 MB |
| Lejos (LOD 2) | 512 × 512 | 3 800 | 0,55 MB |

Cada nivel conserva el mismo origen, los nombres de las piezas y las pistas de movimiento. Se reducen las curvas a partir de los perfiles de la receta y se reutiliza la pintura del modelo completo. Las piezas planas, las formas ya sencillas y algunos montajes que necesitan una superficie precisa pueden conservar su geometría. Es normal que ambos niveles reducidos de PS2+ tengan el mismo número de triángulos. Los archivos son independientes. Importa los tres con la misma transformación y configura en el motor las distancias de cambio.

El taller avisa a partir de 12 000 triángulos en PS2+ y 24 000 en PS3. Si una receta excede el límite de 32 768, intenta bajar la resolución de las curvas sin eliminar piezas. Si sigue excediéndolo, reduce repeticiones, sustituye detalles geométricos por motivos o divide la construcción. Estos valores son objetivos de trabajo de Retrovisor.

## Probar en Godot 4

**Con un diseño tuyo**, elige PS2+ o PS3 en el taller o en el resultado de **AI → Objeto**. En el selector de distancia elige **Godot 4 · ZIP** y pulsa **ZIP para Godot**. Descomprime la carpeta dentro de tu proyecto, espera la importación y arrastra el archivo `.tscn` al nivel. Puedes mover la carpeta entera. Incluye los tres GLB, la receta `retrovisor.json` y un controlador fijo de Retrovisor. El texto generado por el modelo se trata como datos.

**Con los ejemplos**, descomprime `Retrovisor-Godot.zip`, importa `project.godot` y pulsa **F5**. Las teclas **1** a **4** cambian de objeto. Arrastra para girar y mueve la rueda para acercarte o alejarte. **Auto** cambia de malla según la distancia a la cámara. Usa **Cerca**, **Media** o **Lejos** para inspeccionar cada nivel en el mismo encuadre. El dron y la brújula conservan el instante de la animación al cambiar de malla.

Para incorporar los modelos a un proyecto existente, copia la carpeta `retrovisor` a la raíz del proyecto y arrastra uno de sus archivos `.tscn` al nivel. El modelo cercano es visible en el editor. Ajusta `Middle Distance`, `Far Distance` e `Hysteresis` en el inspector. El ejemplo mantiene las tres variantes en memoria y muestra una cada vez.

Si prefieres montar los GLB manualmente, crea un `Node3D` con [el script de distancia](../scripts/game-demo/godot/game_asset.gd). Añade el GLB de cerca como hijo llamado `LOD0` con la transformación original. Asigna los otros dos archivos a `Middle Model` y `Far Model`. Las colisiones van en el padre para mantenerlas al cambiar de malla.

Se ha probado con Godot 4.7.1. Si tienes `godot` en el PATH, puedes verificar el proyecto desde la carpeta descomprimida con `godot --headless --import` seguido de `godot --headless --script check.gd`. La prueba revisa las mallas, los mapas de materiales, los pivotes, el movimiento y las transiciones.

## Automatizarlo en Node

En la raíz del proyecto con las dependencias instaladas, guarda este ejemplo como un archivo `.mjs`. En el [kit portátil](object-api.md) cambia la importación a `./object-api.mjs`.

```js
import { writeFileSync } from 'node:fs';
import { edit, exportGLB } from './object-api.js';

const radio = {
  name: 'Senda',
  program: [
    'finish(ps2plus)',
    'body=bevel(2,1.3,.55) | paint(#F4CF90) | material(paint)',
    'grille=bevel(.86,.95,.07) | front(body,-.45,0) | paint(#335363) | material(metal) | detail(vents,7)',
    'dial=sphere(.42,.42,.18) | front(body,.52,.33) | paint(#CC4229) | material(paint)',
    'pilot=box(.43,.05,.04) | front(body,.52,-.4) | paint(#D5FF98) | material(light)',
  ].join('\n'),
};
const result = edit(radio, { finish: 'ps3' });
if (!result.ok) throw Error(JSON.stringify(result.issues));
const out = exportGLB(result.design, { game: true, lod: 1 });
if (!out.ok) throw Error(JSON.stringify(out.issues));
writeFileSync('senda.glb', out.glb);
console.log(out.stats);
```

Consulta los [formatos de textura, pivotes y estadísticas de la API](object-api.md#glb-en-memoria) para automatizar las comprobaciones.
