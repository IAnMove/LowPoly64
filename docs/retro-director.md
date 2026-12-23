# Personajes y escenas con DeepSeek Flash

Para montar dos personajes, probar los tres acabados y exportar un vídeo, sigue la [guía de rodaje retro](rodaje-retro.md). Incluye seis encargos de Flash que puedes abrir sin clave.

Para usar una [clave de DeepSeek en el navegador](agent-providers.md#deepseek-flash-con-tu-propia-clave), abre **AI** en la web o **AI → Mi clave** en desarrollo.

Abre la URL de `npm run agent:dev` y entra en **AI → OpenCode Go**. La sesión de OpenCode Go se utiliza al pulsar **Crear personaje** o **Crear escena**. Puedes cargar una demo, cambiar una opción o editar un plano local sin consumir cuota.

Abre **Ejemplos · 0 tokens** para ver el catálogo de pruebas agrupadas por tema. **Abrir plano JSON** acepta un archivo con `command` (`design_actor` o `compose_set`) y `args`. El límite es de 2 MB para el archivo con espacios y 1 MB para el comando. Retrovisor valida los datos antes de modificar el editor. Usa **LOAD** para abrir un proyecto completo.

En **Editar el plano → Ver y editar JSON → Descargar este plano** puedes guardar la entrada que aparece en el cuadro de texto. Si hay ajustes de montaje disponibles, **Montaje → Ver** acerca la cámara a una unión. **Ver sin ajustes** y **Ver con ajustes** permiten comparar la colocación desde el mismo ángulo. Las dos vistas usan los materiales y las prendas del motor actual. **Descargar plano ajustado** guarda el resultado del montaje en otro archivo y conserva el texto de partida.

## Dos encargos independientes

**Personaje** abre `?studio=ai&style=actor`. Prueba «Una viajera de pelo cobrizo y pecas, abrigo verde y bufanda de lana, caminando con una bolsa. Cuerpo entero, PS2». El modelo elige un rostro, proporciones, prendas, colores, gesto, accesorios y plano con `design_actor`. El editor monta la figura sobre secciones de geometría con UV y piezas articuladas mediante pivotes. Las poses son estáticas. Para animación y rigging sigue disponible el estudio de personajes.

**Escena libre** abre `?studio=ai&style=set`. Prueba «Un mercadillo de cintas de vídeo en la nieve. Dos vendedores en primer plano, abrigos de colores, radios, toldos, bloques de pisos y gente al fondo». Con `compose_set`, el modelo decide las posiciones, las curvas, la cámara, la luz y el reparto. Para pedir una sola pieza, indica «Solo un quiosco con letrero azul, sin suelo, visto en tres cuartos». Cada objeto se puede seleccionar por separado.

Guarda en JSON para seguir editando o exporta un GLB para otro programa. **Ctrl+Z** revierte la operación. El plano pequeño conserva lo que pidió Flash. Si se vuelve a aplicar, se reconstruye desde esos datos y los retoques manuales anteriores quedan en el historial.

## Ambientes, retratos y escenas de aventura

Abre **Ejemplos · 0 tokens → Mundos · Planos de Flash**. Cada ejemplo guarda la petición de la sesión, el plano que aceptó el editor, los tokens que comunicó el proveedor y la huella SHA-256 del GLB que se guardó aquel día. Al abrirlo, Retrovisor construye otra vez ese plano con la versión instalada. Las mejoras de montaje y materiales pueden cambiar la imagen. Puedes inspeccionar y cambiar cada parte sin volver a llamar al modelo.

Para crear una escena desde cero elige **Escena libre** y describe una acción, un lugar, una rareza y una referencia de luz o de consola. Por ejemplo, «Una boticaria con capa turquesa pesa una fruta de cristal en la tienda de una estación de montaña. Está nevando. Aventura de rol de PS1, dibujo de anime». Si quieres que el personaje y la fruta destaquen, añade «Las manos y la balanza se ven en primer plano». En un plano propio, `hero` puede indicar una pieza por su etiqueta única o por su posición en `items`, empezando en cero. Retrovisor proyecta la escena desde varias direcciones para buscar una vista despejada del sujeto y la primera persona. Omite `hero` y da las seis coordenadas de `camera` para fijar el encuadre.

### Cambiar de ambiente en el editor

1. En **Editar el plano → Ambiente** selecciona una de las quince combinaciones o ajusta el dibujo, la paleta, el horizonte, el clima, el astro y la niebla. Las combinaciones actualizan también **Luz**. La hora y la paleta pueden cambiarse por separado.
2. Pulsa **Aplicar en local**. Comprueba el efecto en la ropa y la cara desde las vistas de personaje. La vista aislada de una pieza usa su propia luz de inspección.
3. **Restaurar ambiente** recupera los ajustes iniciales. **Sin ambiente** elimina el campo `world`. Vuelve a aplicar los cambios. **SAVE** guarda el proyecto con el entorno. En el GLB se conservan la geometría, los mapas pintados, las luces y la cámara. El cielo panorámico, el clima, los halos y los efectos del visor necesitan Retrovisor y pueden verse distintos en otros visores.

| Campo de escena | Qué elige el modelo |
| --- | --- |
| `era` | `ps1` para texturas de píxel marcado, `ps2` para mapas más finos y `n64` para color filtrado |
| `world.theme` | `gothic`, `wisp`, `cinder` o `fable`. [Prueba los retratos y el reparto](ps2-portraits.md) |
| `world.art` | `psx` para trama y píxel marcado, `ps2` para superficies y caras pintadas, `cel` para anime, `ink` para tinta, `wash` para gouache o `noir` para novela negra. Omítelo para conservar el acabado habitual |
| `world.palette` | `gold`, `neon`, `meadow`, `copper`, `coast`, `moon`, `jade`, `rose` o `ash` |
| `world.horizon` | `clouds`, `peaks`, `city`, `pines`, `canyon`, `sea`, `plain`, `spires`, `foundry`, `karst` (acantilados), `terraces` (pueblo en una ladera) o `decks` (ciudad elevada) |
| `world.weather` | `clear`, `stars`, `rain`, `snow`, `dust`, `fireflies`, `petals`, `aurora` o `embers` |
| `world.orbit` | `rings` para un planeta con anillos, `moons` para dos lunas o `eclipse`. El valor `sun:"hidden"` oculta también estos astros |
| `world.reflect` | `false` desactiva el reflejo del entorno en el agua y en el pavimento mojado |
| `world.sun`, `world.haze` | `left`, `right` o `hidden` y densidad entre 0 y 1 |
| `light`, `seed` | Hora o luz de estudio y semilla reproducible de cielo y materiales |

Para probar un plano instalado, añade `?studio=ai&demo=flash-puerto&mood=hills&art=wash` a la URL local del editor. Otra combinación es `?studio=ai&demo=flash-mapa&mood=layers&art=ink`. Las claves disponibles están en [world-moods.js](../src/modules/retro/world-moods.js). **Restaurar ambiente** permite volver al color y a la hora del plano original. El parámetro opcional `hero` admite una etiqueta como `dragonFace` en la azotea o el índice de una pieza colocada.

Para acercarte a una pieza elige **Motivo para encuadrar con el personaje**, cambia **Cámara de escena** a **Detalle del motivo en la escena** y pulsa **Aplicar en local**. Se prueban hasta 48 vistas usando los vértices de las piezas y la profundidad de lo que las rodea. La cámara de detalle se usa para la inspección y no sobrescribe las coordenadas del plano. Mantén **Del plano** y elige **Mantener la cámara del plano** si deseas recuperar el encuadre inicial sin motivo.

Puedes llevarte el fondo a otra herramienta. Abre **Texturas aplicadas · PNG**, elige **Cielo 360°** y pulsa **Descargar PNG**. Obtendrás la imagen equirectangular de 2048 × 1024 de la escena actual, con el cielo en la parte superior. La imagen incluye los astros y el horizonte. Las mallas 3D, los reflejos, las partículas cercanas y la luz directa se gestionan por separado.

El horizonte es una pintura panorámica generada en el equipo. Para poder acercarse a una torre, pasar por un arco o tocar una barandilla se necesitan piezas en `items`. Usa `ground:"none"` para dejar ver el mar de nubes, o `ground:"water"` si quieres una superficie de agua. Los objetos con `glow` de 0 a 3 pueden emitir luz. El sistema agrupa emisores cercanos y limita las luces locales a ocho. `opacity` va de 0,05 a 1.

Los reflejos del agua y de los suelos expuestos a lluvia usan otra cámara de baja resolución. No añaden objetos seleccionables al proyecto. Desactiva **Reflejar la escena en el suelo** si el visor va lento. La cámara reflejada requiere una superficie plana y horizontal visible desde arriba. El brillo de los puntos de luz se controla aparte.

El gouache dibuja los rostros como en `cel` y la novela negra como en `ink`. Un personaje puede usar `faceArt:"atlas"`, `"cel"` o `"ink"` para cambiar solo el tratamiento del rostro. `features` permite mezclar ojos, nariz, boca, iris y marcas. Para variar la silueta prueba `frame:"slim"`, `cut:"braid"` o `"swept"`, `hairColor`, `ears:"pointed"`, `outfit:"tunic"`, `shoes:"boots"` y `gear:["circlet","cape","satchel"]`. Se puede mantener una cara realista en un mundo dibujado. Para patinar en la calle usa `shoes:"rollers"`, y en hielo `"blades"`.

### Formas para inventar objetos

El siguiente archivo es un ejemplo escrito a mano para ver cómo se combinan las piezas. Se abre con **Abrir plano JSON**.

```json
{
  "command": "compose_set",
  "args": {
    "era": "ps1", "seed": 37, "ground": "none", "light": "night",
    "world": {"art":"cel","palette":"jade","horizon":"peaks","weather":"aurora"},
    "camera": [2.4,2.1,5,0,1.3,0],
    "items": [
      {"kind":"crag","x":0,"y":0,"z":0,"size":[3,2,2.5],"trim":"#7d9978"},
      {"kind":"column","x":0,"z":0,"height":2.4,"radius":0.26},
      {"kind":"coil","x":0,"y":0.15,"z":0,"size":[1.1,2.1,1.1],"turns":2,"taper":0,"radius":0.075,"color":"#f5a233"},
      {"kind":"shard","x":0,"y":2.4,"z":0,"size":[0.48,0.8,0.48],"color":"#49e9ff","glow":0.8}
    ]
  }
}
```

| Forma o campo | Convención de montaje |
| --- | --- |
| `loft` | De 2 a 16 elipses `[z,radioX,radioY,centroY]` con Z creciente. Útil para siluetas de vehículos y criaturas. Los radios son positivos |
| `sweep` | De 2 a 16 estaciones `[x,y,z,radio]` para un tubo que cambia de radio al girar. Solo las puntas pueden llegar a radio cero |
| `coil` | Eje en XYZ y trayectoria a partir de +Z. `size` da ancho, ascenso y fondo de la trayectoria. `turns` admite de ⅛ a 4 vueltas y el signo invierte el giro. `radius` controla el grosor. `taper` vale 0 para un inicio en punta y 1 para grosor uniforme |
| `cloth` | Paño centrado. `size` da ancho, alto y vuelo. `cut` admite `square`, `triangle` o `fork` |
| `crag`, `shard`, `column` | En una roca suspendida Y es la cara superior. Las puntas y columnas crecen desde su base. En un cilindro Y sigue siendo el centro. Cilindros y columnas admiten `height` y `radius` en lugar de `size` |
| `roofShape` | Tejados a dos aguas, a cuatro aguas, en punta o en cúpula con `gable`, `hip`, `spire` o `dome` |
| `panel` en una caja maciza | Detalle sobre la cara +Z con `port`, `dial`, `vent`, `grid`, `console` o `arch`. Gira la caja con `yaw` |
| `trim` y `finish.pattern` | Segundo color para el vientre, borde, banda o vegetación, según la pieza. Usa `scale` para escamas, `brocade` para tela o `seal` para un sello |

En un mundo con montaje asistido el motor también busca cubiertas que no casan con su base, espacios pequeños entre pilares y pasamanos, plataformas bajo los pies y farolas que tapan letras. Las correcciones son geométricas y conservadoras. Usa `fit:false` en la pieza que quieras proteger o `snap:false` en la escena para mantener la colocación literal.

### Piezas del decorado

En **Editar el plano → Mostrar en el editor**, elige una pieza, una persona o un recorrido y pulsa **Aplicar en local**. Selecciona después **Escena completa** para volver al conjunto. Si una fila especifica una repetición, se abre un ejemplar. Si varias piezas llevan el mismo `group`, se abre el grupo con todas sus repeticiones. La vista individual se vuelve a construir a partir de la descripción y usa un encuadre propio. Las variantes aleatorias que el modelo dejó sin definir pueden cambiar. Para conservar una edición manual, guarda el proyecto antes de reconstruirlo.

Para objetos nuevos, Flash puede combinar cajas, cilindros y esferas. Estas tres primitivas se sitúan por su centro y por defecto descansan sobre el suelo. `pitch` es la pendiente en grados hacia +Z y `roll` hacia +X. Una pendiente negativa desciende. Una barra `beam` conecta el punto `x,y,z` con `end` en coordenadas del mundo. Su radio se indica en metros. Los objetos de catálogo se sitúan por su base. Las piezas agrupadas se pueden mover juntas o editar por separado.

### Guías, bordillos y carriles

Para una franja elevada, usa `{"kind":"strip","points":[[-2,-1],[0,0],[2,0]],"width":0.18,"height":0.12,"color":"#ACA28D"}` dentro de `paths`. El editor cierra los laterales y los extremos. Ancho y altura mínimos de 1 cm. Un recorrido `rail` sin vagones y con ancho de hasta 40 cm representa un solo carril de metal. Deja el ancho sin especificar para dibujar la vía completa.

En la demo del maquinista, Flash trazó cada carril por separado. Su primer envío, con carriles de 10 cm de altura, ya pasa la validación. El plano final aceptado en aquella sesión conserva la corrección que envió Flash a 20 cm. Elige **Colocación → Ajuste local** y pulsa **Aplicar en local**. Si dos ruedas concuerdan en altura sobre el mismo carril recto y la diferencia no supera 12 cm, el editor lo lleva a contacto sin mover la locomotora. **Literal de Flash** respeta la altura declarada.

## Qué hizo realmente Flash

Las diez pruebas iniciales empezaron con un editor vacío. Se ejecutó `opencode-go/deepseek-v4.1-flash` en la variante `low` por MCP. Solo se enviaron el encargo textual y las herramientas. Los ocho fotogramas de referencia sirvieron para el diseño del sistema. Hay seis texturas faciales de partida y una colección local de materiales. Retrovisor construye la geometría, compone los mapas nuevos y agrupa las piezas en el equipo.

| Demo local, puerto predeterminado | Llamadas de Flash | Salida | Razonamiento | Entrada | Lecturas de caché | Total comunicado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Vendedor](http://127.0.0.1:5176/?studio=ai&demo=flash-actor) | 1 | 406 | 89 | 1.681 | 4.736 | 6.912 |
| [Tobogán](http://127.0.0.1:5176/?studio=ai&demo=flash-slide) | 1 | 1.734 | 1.288 | 5.615 | 6.144 | 14.781 |
| [Tren y aldea](http://127.0.0.1:5176/?studio=ai&demo=flash-rail) | 1 | 1.532 | 1.788 | 5.672 | 5.888 | 14.880 |
| [Cafetería](http://127.0.0.1:5176/?studio=ai&demo=flash-cafe) | 1 | 2.156 | 2.774 | 7.297 | 5.888 | 18.115 |
| [DJ](http://127.0.0.1:5176/?studio=ai&demo=flash-dj) | 1 | 639 | 359 | 3.118 | 5.504 | 9.620 |
| [Carrusel](http://127.0.0.1:5176/?studio=ai&demo=flash-carrusel) | 3 | 4.857 | 3.919 | 13.741 | 32.640 | 55.157 |
| [Farolillos](http://127.0.0.1:5176/?studio=ai&demo=flash-faroles) | 2 | 4.936 | 12.908 | 22.754 | 28.928 | 69.526 |
| [Cartero goblin](http://127.0.0.1:5176/?studio=ai&demo=flash-cartero) | 1 | 2.056 | 5.774 | 7.106 | 15.104 | 30.040 |
| [Relojera](http://127.0.0.1:5176/?studio=ai&demo=flash-relojera) | 2 | 1.920 | 1.415 | 9.203 | 19.712 | 32.250 |
| [Maquinista animado](http://127.0.0.1:5176/?studio=ai&demo=flash-maquinista) | 2 | 5.366 | 26.310 | 39.600 | 46.720 | 117.996 |

Cada plano se aplicó una sola vez. Las cifras de la tabla incluyen dos reintentos de Flash en el carrusel por un perfil cerrado sobre el eje, y uno en los farolillos por especificar radio y diámetro a la vez. El editor ya acepta las dos convenciones. Las demos reproducen el último plano aceptado en cada ejecución y conservan el consumo observado completo.

En la prueba del cartero, Flash eligió rasgos y ropa sobre un cuerpo articulado y construyó la bicicleta, la cesta y el correo con 19 filas. El primer ensayo con el mismo texto había empleado 56 filas y 11.241 tokens de salida, incluidos dos reenvíos completos porque el editor rechazó el grosor del papel y del sello. Ahora admite detalles desde 1 mm. Son dos ejecuciones concretas con decisiones creativas distintas.

En la prueba del taller, Flash creó una pieza compuesta de 11 volúmenes para el robot. El primer envío usó 1.785 tokens de salida. La herramienta rechazó el valor de `frame` y Flash lo corrigió con un envío de 78 tokens. La frase de cierre añadió otros 57. Puedes ver las entradas aceptadas de todas las demos en [los planos](../src/data/psx/retro-plans.json). Los tiempos, los importes y los resultados de otras ejecuciones pueden variar.

En la prueba del maquinista, Flash agrupó el mango y el pomo, vinculó `rightHand` a `lever/grip` y eligió un giro de ±20° en 2,4 segundos. Tras el primer envío de 5.220 tokens, corrigió la altura de las dos vías en un mensaje de 90 tokens. Su resumen ocupó 56 más. Abre la demo y pulsa **Probar giro**. El centro de la palma sigue la superficie de la esfera de 15,5 cm de diámetro. En la exportación original, Blender 4.5 midió una desviación máxima de 0,039 mm en 289 muestras. La medida comprueba el anclaje geométrico y deja fuera el contacto individual de los dedos. La captura original tenía cuatro carriles y la sonrisa ocultaba el bigote. El editor actual reconoce los carriles individuales, conserva el vello al componer la sonrisa y curva los dedos alrededor de pomos esféricos. Son mejoras del montaje local posteriores a esa ejecución de Flash.

### Dos planos de Flash con el montaje actualizado

[Reparto](http://127.0.0.1:5176/?studio=ai&demo=flash-reparto) y [Cabina](http://127.0.0.1:5176/?studio=ai&demo=flash-cabina) corresponden a dos ejecuciones posteriores con los mismos encargos del cartero y el maquinista. Cambia el puerto si el editor arrancó en otro. Cada ejecución usó una llamada a `compose_set`. El consumo comunicado en aquellas sesiones fue de 32.732 y 75.825 tokens respectivamente. Volver a montar estos planos cuesta cero tokens.

- En **Reparto**, abre **Montaje**. El tubo del sillín salvó una separación de 4,43 cm, las cinco cartas quedaron en contacto con la mochila y un giro del torso de 35° llevó el centro de la mano al objetivo que quedaba a 4,01 cm. Esta distancia mide el error de alcance del anclaje. Los dedos ya podían rozar el manillar.
- En **Cabina**, pulsa **Probar giro**. Flash ya había indicado el pivote, el agarre y un ciclo de 3,4 segundos con recorrido de ±26°. El montaje actualizado cambia el vestuario, el acabado de los objetos, la mano de apoyo y el encuadre. En el GLB, la desviación máxima entre el centro de la palma y la superficie del pomo fue inferior a 0,02 mm en 409 muestras del ciclo en Blender. Esta comprobación cubre ese agarre concreto.

## Cómo comprobar quién diseñó cada pieza

En **Editar el plano → Ver y editar JSON** puedes leer los argumentos de la herramienta. El plano indica qué construyó Flash usando formas básicas y dónde prefirió un objeto del catálogo. Al abrir una demo, la edición local no modifica el original almacenado.

- **DJ**. Flash combinó una cara y una nariz de distintas bases. Indicó iris, pecas, delineador y colorete. También dibujó la estrella de la camiseta mediante un trazado vectorial. En **Personalizar personaje → Combinar rostros** se pueden cambiar los donantes de ojos, nariz y boca de forma independiente. **Texturas aplicadas → Descargar PNG** guarda un mapa de la malla actual.
- **Carrusel**. El modelo definió el biplano con quince piezas, entre ellas alas, hélice, cabina y soportes. Seis instancias comparten la definición `plane`. Para examinar el avión, elige **Pieza · plane** en **Mostrar en el editor** y pulsa **Aplicar en local**. Para ver los seis bajo el tejado, vuelve a **Escena completa** y cambia la cámara a **A la altura del sujeto**.
- **Farolillos**. El modelo dibujó el perfil de un farol, su asa y sus adornos. Lo colgó varias veces en el puesto y lo vinculó a la mano del personaje. Con **Ajuste local**, si una pieza colgante tiene una sola anilla pequeña cerca del origen, el editor centra el agarre en esa anilla. **Literal de Flash** conserva el desplazamiento del modelo.

### Vocabulario para inventar piezas

Las filas de `items` que comparten `def` forman una pieza en coordenadas locales. Puedes colocarla con `kind: "copy"` y `of` igual al nombre de la definición. El origen local sirve de pivote. Las copias admiten escala, giro, reflexión con `mirror` y un color para los componentes sin pintar. Las definiciones se pueden anidar hasta cinco niveles. El límite de 320 piezas expandidas incluye las instancias y sus accesorios.

| Operación | Parámetros |
| --- | --- |
| Tornear un perfil con `lathe` | `profile` contiene pares de radio y altura de abajo arriba. Para un recipiente abierto añade `wall` en metros al perfil exterior o dibuja el retorno interior desde el borde. |
| Extruir una silueta con `extrude` | `profile` contiene un polígono XY simple y `depth` indica el grosor en Z. |
| Curvar un tubo con `pipe` | Usa puntos XYZ en `profile` y elige `radius`. |
| Crear una anilla o un arco con `ring` | Elige `radius`, `thickness` y un ángulo `arc` en grados. `spokes` añade de 2 a 24 radios y un eje. El radio exterior es la suma de `radius` y `thickness`. |
| Repetir con `repeat` | `step` indica los incrementos XZ o XYZ. `around` reparte las piezas en torno a un centro XZ. `scatter` las dispersa. |
| Enganchar una pieza con `actors[].attach` | Hasta cuatro accesorios por personaje. Cada uno elige una definición con `of` y un anclaje con `slot`, entre `hand` (derecha), `other` (izquierda), `head`, `back`, `chest`, `waist`, `rightShoulder`, `leftShoulder` y `pack` (boca de la mochila). |
| Pintar con `finish` o `fabric` | La primera opción pinta la superficie principal de un objeto y la segunda pinta el torso. Combina patrón, tinta, desgaste, texto y un trazado relleno de 32 × 32 en `art`. |

El modelo comunica unos pocos parámetros por textura. La composición de caras reutiliza regiones de las seis bases, con transiciones suaves y corrección del tono. No hay un generador externo de imágenes conectado. Las facciones y las expresiones disponibles dependen de esas bases.

Consulta [los textos, argumentos originales y métricas](../src/data/psx/retro-plans.json). Los tokens son observaciones de una ejecución por encargo. El consumo facturado depende del proveedor. Para repetir una prueba de pago con otro texto, establece `RETROVISOR_MCP_PROFILE` en `actor` o `set` y ejecuta `npm run test:flash -- "Tu encargo"`. En la aplicación basta elegir el modo.

## Proporciones, apoyos y montaje

En **Personalizar personaje** puedes cambiar la expresión, el perfil de nariz, las orejas, los colmillos y el color libre de la piel. `headScale`, `legScale` y `armScale` controlan las proporciones. `lean` gira el torso desde la cadera. `stance.width` y `stance.stride` miden la separación lateral y longitudinal de los pies antes de escalar al personaje.

En **Escena libre**, una mano o un pie puede apuntar a coordenadas del mundo o a la etiqueta de una pieza colocada una sola vez. Este ejemplo combina una figura, una barandilla y un escalón.

```json
{
  "ground": "tile",
  "items": [
    {"kind":"beam","label":"pasamanos","x":-0.42,"y":1.02,"z":0.1,"end":[-0.42,1.02,0.65],"radius":0.026,"material":"rust"},
    {"kind":"box","label":"escalon","x":0.16,"z":0.21,"size":[0.31,0.14,0.34],"material":"timber"}
  ],
  "actors": [{
    "x":0,"z":0,"skinColor":"#779eb2","ears":"long","expression":"grin",
    "outfit":"knit","headScale":1.26,"lean":7,
    "targets":{"rightHand":"pasamanos","leftFoot":"escalon"}
  }]
}
```

- Una figura sin giro mira hacia +Z. Su derecha corresponde a −X local. Los nombres válidos son `rightHand`, `leftHand`, `rightFoot` y `leftFoot`.
- Una barra usa el punto medio. Los aros llevan la mano al borde, las cajas ofrecen una superficie y las copias llevan al origen de la pieza. Un tubo busca el tramo cercano al hombro. Una barra, un tubo o un aro estrecho con etiqueta orientan los dedos según la dirección del agarre. Usa un punto XYZ para afinar la posición sobre una barra.
- Para apoyar las dos manos en el tablero basta con dar un nombre a una mesa o mostrador y usarlo en ambos objetivos. Retrovisor busca un punto cerca de cada hombro, reserva holgura para los dedos y calcula la altura del tablero. Ejemplo completo para **Abrir plano JSON**.

```json
{
  "command":"compose_set",
  "args":{
    "items":[{"kind":"table","label":"mesa","x":0,"z":0.75}],
    "actors":[{"x":0,"z":0,"outfit":"overalls","sleeves":"rolled",
      "targets":{"rightHand":"mesa","leftHand":"mesa"}}]
  }
}
```

- Para un objeto compuesto, asigna `label` a la copia y a la pieza. Por ejemplo, `"rightHand":"bici/manillar"` apunta a la pieza `manillar` de la copia `bici`. Para acceder a otro nivel puedes escribir `bici/manillar/puno`. Cada etiqueta debe ser única dentro de su nivel y corresponder a una sola instancia. Al mover, escalar o girar la copia en el plano y volver a aplicarlo, Retrovisor recalcula el agarre. Una etiqueta literal del nivel superior tiene prioridad sobre una ruta con el mismo texto.
- Retrovisor calcula el codo o la rodilla manteniendo la longitud de los dos segmentos. Si falta alcance, conserva las proporciones y devuelve la distancia en metros en `contacts[].gap`. Una distancia nula se refiere al objetivo indicado. Puede haber cruces entre otras mallas.
- `room` crea paredes interiores y techo, con dimensiones de 8 × 3,2 × 7 m por defecto. Elige el suelo mediante `ground`. Usa `apartment` para el exterior. `material: "metal"`, `material: "rust"` y `finish.pattern: "rust"` generan mapas locales.
- Con **Ajuste local**, una pieza pequeña y suelta sobre una mochila puede pasar a su anclaje. Si la cámara, la mesa y un personaje están dentro de un bloque de pisos con suelo interior, el editor habilita una habitación. Puede montar una ventana cercana y buscar un ángulo para mostrar una tarea que requiere ambas manos. Para comparar, elige **Literal de Flash** antes de editar el plano. Al cambiar las proporciones se pueden guardar anclajes explícitos en el JSON.

### Materiales, ropa y contactos

- Con `"outfit":"work"`, una mochila o una acreditación sugiere una chaqueta, un cinturón sugiere un peto y el resto de los casos usa un mono. Para fijar el corte elige `jacket`, `overalls` o `coverall`. Las gorras `peaked` y `flat` también se pueden pedir por separado.
- `"ground":"concrete"` crea losas de hormigón. `"material":"enamel"` da reflejos pintados y `"material":"paper","finish":{"pattern":"fold"}` dibuja el pliegue de un sobre. El editor reconoce pilas de hojas pequeñas y claras en el anclaje `pack`. Un material o estampado explícito tiene prioridad.
- En una caja, `bevel` indica el radio del borde en metros locales. Admite cero o un valor desde 0,0001 hasta la mitad del lado menor. Los cojines finos de cuero se redondean por defecto. Usa `"bevel":0` para dejar las esquinas rectas.
- El ajuste local prolonga los extremos de barras o tubos rectos que apunten a una sola placa cercana dentro del mismo grupo. También puede bajar una carga suspendida sobre una mochila y girar o inclinar el torso para completar un agarre cercano. Un valor explícito de `lean` o `twist` (incluso cero) conserva la postura del torso. `twist` admite de −55° a 55°.
- Marca la barra, el soporte o el anclaje de la mochila con `"fit":false` para conservar una holgura intencionada. Para respetar la colocación literal en toda la escena usa `"snap":false`. Estos ajustes solo resuelven uniones que cumplen condiciones de distancia, forma y orientación. Puede haber otros huecos o cruces de mallas.

### Cargar, abrir y deslizar piezas

En **AI → Ejemplos → Desplazamientos** puedes reproducir [cuatro planos de Flash](../src/data/psx/flash-motion.json) en local. Usa **Probar movimiento** para ver el ciclo. **Enfocar recorrido** busca una vista de la trayectoria y los participantes. Si hay una caja abierta con contenido en movimiento, **Ver contenido** mira por encima del borde. Ctrl+Z recupera la cámara anterior.

- **Movimiento.** `slide` toma una pieza con `label` y un vector mundial XYZ en metros. Se interpreta como desplazamiento desde el reposo. El valor positivo de Y sube la pieza. `seconds` abarca tanto la ida como la vuelta. Usa `slide` o `swing` en cada plano. Una pieza hija puede nombrarse mediante una ruta como `grupo/panel`.
- **Manos.** Las manos vinculadas a una pieza móvil siguen su posición. Dos manos del mismo personaje sobre la misma barra recta se reparten a ambos lados del centro. Para darles espacio, `standoff` en una barra añade dos separadores y desplaza el agarre. Las manos siguen la barra desplazada. Comprueba el alcance en los dos extremos. Una pieza inalcanzable puede quedar estática.
- **Contenedores.** Un `box` con `wall` tiene fondo y paredes. Con `opening` también recibe techo y una abertura real en la cara elegida. Sin `wall`, la abertura atraviesa el bloque. Los lados son `front` (+Z), `back` (−Z), `left` (−X) y `right` (+X). `offset` mueve la abertura sobre X en el frente o sobre Z en un lateral. `sill` es la altura del umbral desde la base. Deja `bevel` a cero en cuerpos huecos o perforados.
- **Contenido.** `fill` coloca una definición sobre una caja, mesa o mostrador horizontales. `cols`, `rows` y `layers` distribuyen las copias en X, Z e Y. `margin` reserva espacio desde los bordes interiores. Hay un máximo de 36 copias en cada relleno. El motor calcula los límites de las mallas, reduce la escala si falta espacio en planta y apoya cada capa sobre la anterior. La carga puede sobresalir por arriba.
- **Asas.** `handle:true` añade un asa derecha a una caja, cilindro o perfil de revolución ascendente. También se puede elegir `side` entre `left`, `right`, `both`, `front` y `back`. `from` y `to` son fracciones de la altura. `radius` y `reach` son el radio del tubo y su salida en metros. Usa `wall` para el interior de un perfil con asa. Los dos extremos se ajustan a las caras de la malla y entran ligeramente en el material. Cuerpo y asa siguen siendo mallas independientes.

Este ejemplo de documentación coloca dos recipientes sobre una bandeja. La cámara usa tres coordenadas y Retrovisor calcula el punto de mira. Para elegirlo explícitamente, añade otras tres coordenadas.

```json
{
  "era": "ps2",
  "camera": [0.7, 1.5, 1.9],
  "items": [
    {"kind":"lathe","def":"pieza","x":0,"z":0,"profile":[[0.05,0],[0.064,0.12]],"wall":0.008,"handle":{"side":"left"},"material":"ceramic"},
    {"kind":"box","label":"base","x":0,"y":0.82,"z":0,"size":[0.62,0.055,0.28],"wall":0.012,"fill":{"of":"pieza","cols":2}}
  ],
  "slide": {"part":"base","by":[0.38,0,0],"seconds":3}
}
```

El control de deslizamiento busca choques durante el trayecto con cajas y cilindros alineados, incluidos los vaciados. En un bisel comprueba la zona central. Omite formas oblicuas, algunas repeticiones, salientes secundarios, piezas con `fit:false` y movimientos exclusivamente normales al panel. Con `snap:false` conserva la posición pedida y el editor puede devolver avisos. Revisa la abertura desde ambos lados. Un panel puede cerrar el centro y dejar rendijas o abrir solo una franja.

### Girar una pieza mientras el personaje la sujeta

Abre [el manillar articulado](http://127.0.0.1:5176/?studio=ai&demo=flash-cartero&motion=local) en el puerto de tu editor. Es una variante **preparada en local a partir del diseño de Flash**. La petición original no incluía la animación. El [plano del ejemplo](../src/data/psx/manillar-local.json) está separado del registro de Flash.

1. Pon un `label` único a un sólido o a una copia. Para mover varias piezas juntas, agrúpalas en una definición y coloca una copia con ese `label`. El origen local sirve de pivote.
2. Asigna otra etiqueta al agarre dentro de la pieza. En el ejemplo la mano apunta a `bici/direccion/manillar`. El agarre se encuentra en el punto medio de un pequeño tramo de la barra.
3. En **Editar el plano → Movimiento articulado**, elige el pivote, el eje, el movimiento y los segundos. Pulsa **Aplicar en local** y **Probar giro**. También puedes añadir al plano `"swing":{"pivot":"bici/direccion","axis":"yaw","degrees":36,"seconds":4}`.

**Ida y vuelta** recorre entre 1 y 150 grados por lado. **Vuelta continua** y su variante inversa usan `degrees` igual a `360` o `-360`. Una vuelta ocupa el ciclo completo y vuelve al mismo punto sin invertir el sentido. Se admite un pivote por plano y ciclos de 0,5 a 20 segundos. Los ejes son `yaw` sobre Y, `pitch` sobre X y `roll` sobre Z. La copia y los personajes vinculados comparten un clip. Si un apoyo queda fuera de alcance durante el ciclo, se conserva la pose estática y se indica el problema en `swing`. Prueba a acortar el recorrido o acercar el personaje. El montaje de la escena, la trayectoria y los dedos se calculan localmente, sin simulación de colisiones. El clip se conserva en el JSON del proyecto y en el GLB.

En **Piezas que giran**, desmarca los elementos que deban quedarse quietos y pulsa **Aplicar en local**. Es útil cuando el modelo incluye la base en la misma definición que la parte móvil. Cada fila desmarcada recibe `fixed: true`. La pieza conserva su posición inicial, escala y orientación mientras gira el resto de esa copia. Una fila puede representar un subgrupo entero o una repetición. Hace falta dejar al menos una fila móvil.

Con un pivote sin extremidades vinculadas, **Enfocar giro** busca un ángulo de inspección que mantenga visible el recorrido de la pieza. Prueba **Ctrl+Z** para recuperar la cámara propuesta por el modelo.

Si una mano o un pie sigue al pivote, pulsa **Enfocar acción**. El editor encuadra la cara y todo el recorrido de la extremidad. Prueba hasta 21 posiciones de cámara contra el decorado y el mecanismo móvil, con comprobaciones en el centro y en los extremos del giro. Si una pared impide ver el gesto en todas las posiciones, elige la mejor disponible y muestra un aviso. El cálculo deja intactos el plano y la reproducción. **Ctrl+Z** recupera la cámara anterior. El análisis comprueba líneas de visión hacia puntos de apoyo. No detecta solapamientos entre dedos ni simula las colisiones del cuerpo.

### Contactos sobre piezas curvas

Un personaje puede apoyar las dos manos en el mismo cuerpo de revolución mediante la etiqueta del sólido o una ruta como `grupo/recipiente`. El editor calcula las posiciones opuestas y la curvatura de los dedos. Para seguir un mango excéntrico utiliza la ruta del cilindro dentro del grupo que gira. Con ajustes de montaje activos, el servidor comprueba el alcance a lo largo del ciclo y puede sugerir una corrección antes de enviar el plano al editor.

Elige `frame: "regular"` para una complexión media. `nod` inclina la cabeza de −30 a 40 grados, con valores positivos hacia abajo. `expression: "focused"` concentra la mirada. Para una postura sentada, `stance.tuck` recoge los talones hasta 0,33 m. **Montaje** indica las separaciones de rodillas y apoyos en plataformas que el editor haya podido resolver. Conserva los objetivos explícitos de los pies. Con `snap: false` se respetan las ubicaciones literales y se omiten los ajustes automáticos.

### Corregir campos o mover filas por MCP

Si hay ajustes, la respuesta de `compose_set` incluye el total en `fitCount` y hasta ocho entradas en `fits`. Los tipos `joint`, `pack` y `reach` corresponden a la unión de un tubo, la carga de una mochila y el alcance de una mano. Los índices empiezan en cero y las distancias se expresan en metros. Un apoyo fuera de alcance por más de 2 mm incluye `contacts[].path`, por ejemplo `/actors/0/targets/rightHand`. Si el plano ya se aceptó, edita esa ruta en el JSON y vuelve a aplicarlo en local.

Cuando `compose_set` rechaza un plano, el perfil MCP `set` puede adjuntar un identificador temporal en `error.draft`. Llama de nuevo a la misma herramienta con un objeto como `{"fix":{"draft":"ID recibido","changes":{"/actors/0/frame":"lanky"}}}`. Cada clave recorre campos y posiciones de listas desde cero. El valor puede ser texto, número, booleano o `null` para eliminar una propiedad. Se permiten hasta 24 cambios pequeños. Puedes sustituir un vector completo en `/camera`, `/slide/by`, `/items/N/size`, `/items/N/end`, `/items/N/standoff` o `/items/N/step`. Para `/items/N/profile` se admite una lista de 2 a 16 puntos, de dos coordenadas en `lathe` o `extrude`, tres en `pipe` y cuatro en `loft` o `sweep`. Se valida de nuevo el montaje completo.

Para reemplazar una fila usa `"/items/3":{"kind":"column","x":1,"z":0}`. Una lista de filas sustituye una fila por varias y una lista vacía la elimina. Para añadir piezas al final usa `"/items/-"`. En una misma corrección se admiten hasta 16 filas nuevas, con índices referidos al borrador original. No combines el reemplazo y la edición de campos de la misma fila. Mueve filas entre listas en un envío separado. Si se elimina la fila elegida por índice como protagonista hay que corregir también `/hero`.

Un conjunto tiene `def` en cada pieza local y una fila `{"kind":"copy","of":"nombre","x":0,"z":0}` en el lugar donde debe aparecer. También puede servir de contenido, accesorio o parte de otro conjunto. El perfil MCP `set` avisa con `unplaced` cuando un montaje con `world` y ajustes automáticos tiene una definición sin colocar. El editor sigue permitiendo abrir bibliotecas parciales.

Un diagnóstico puede incluir `changes`. Es una propuesta que el cliente puede enviar al mismo borrador. En un deslizamiento con obstáculos puede sugerir desplazar una instancia sin modificar su definición. No cambia la escena hasta recibir un plano válido.

También puedes mover una fila a su lista correcta. Por ejemplo, `"changes":{"/items/3":"actors","/items/3/nod":12}` mueve el cuarto elemento a personajes y ajusta la mirada. Las posiciones se refieren a las listas antes del traslado. Se admiten `items`, `actors` y `paths`. Si el borrador es inválido, usa las rutas que indique la nueva respuesta.

El servidor mantiene hasta cuatro borradores pequeños por conexión lógica. Caducan a los cinco minutos. Una corrección vuelve a validar el plano completo antes de enviarlo al editor. Si hay otro error, usa el identificador de la nueva respuesta. Al guardar el proyecto se conserva el diseño resuelto, sin el identificador de corrección.

## Del plano a la escena

En **Editar el plano** puedes cambiar el acabado PS1 o PS2, la iluminación y, para personajes individuales, el gesto y el encuadre. En el JSON se pueden cambiar los demás campos. **Aplicar en local** valida los valores antes de insertar la escena. El mundo usa metros, con Y hacia arriba y +Z hacia el espectador. Los ángulos de orientación se indican en grados.

- Las caras base son `moustache`, `smile`, `freckles`, `beard`, `gentle` y `young`. Con `features` puedes mezclar regiones faciales. `frame` y `build` ajustan las proporciones, `jaw` la mandíbula, `cut` el cabello y `gear` hasta cinco accesorios. Las expresiones siguen pintadas.
- `items` admite objetos sueltos, formas básicas y repeticiones con `step` o `scatter`. `paths` dibuja recorridos a partir de pares XZ. Para el ferrocarril, los vagones se orientan según la cuerda entre sus extremos y se ajustan a la longitud disponible. `actors` usa el mismo sistema de personajes.
- **Literal de Flash** respeta las coordenadas del modelo. **Ajuste local** acerca las sillas a las mesas, orienta a los comensales, apoya los objetos cercanos y comprueba si hay una silla vacía desde la que encuadrar al interlocutor. También puede añadir techo en un recinto, detalles en la nieve y una línea de bosque al fondo de una vista aérea con muchos pinos. En la primera cafetería, Flash había orientado al amigo de espaldas. Estos ajustes son heurísticos y pueden requerir retoques.
- La resolución de los mapas, la forma de las piezas y la niebla dependen de la versión del motor. Por eso una reproducción del mismo plano puede diferir de la primera captura. La primera rampa del tobogán quedó separada. Retrovisor ahora interpreta el centro y el signo de las pendientes como los usó Flash en ese encargo. El JSON sigue intacto.

El [contrato](../src/modules/retro/contract.js) contiene las opciones admitidas. La importación de una imagen y la reconstrucción automática de todos sus detalles quedan fuera de estas pruebas.
