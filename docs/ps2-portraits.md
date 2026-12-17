# Personajes y escenas de fantasía para PS1 y PS2

Prueba primero la [reina exiliada](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2). Los enlaces de esta guía usan el [servidor estático local](agent-providers.md#deepseek-flash-con-tu-propia-clave). Sirven también en otra instalación con la misma ruta y los parámetros que empiezan en `?studio=ai`.

1. En **AI → Mi clave → Personaje**, elige **Reina exiliada · PS2** y pulsa **Probar · 0 tokens**. El botón carga una respuesta de Flash guardada en la aplicación. La clave puede quedarse en blanco.
2. Cambia **Acabado** entre **PSX** y **PS2**. Mira los párpados, los mechones de pelo y el cuello de la prenda. Compara los planos **Retrato**, **Medio** y **Entero**.
3. En **Ambientación** elige **Ánimas**. La luz y los reflejos cambian con el fondo. Para volver a la ambientación de la toma usa **Recuperar inicial**.
4. Abre **Editar el plano → Combinar rostros → Esculpir rostro · PS2**. Ajusta los pómulos o la dirección de la mirada. Prueba a girar la cabeza hacia un lado y desviar los ojos hacia el otro. En la ropa prueba a cambiar el largo y el vuelo del abrigo. Pulsa **Aplicar en local**.
5. Para una escena, en **Escena libre** prueba [Flores malditas · PS2](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=market&shot=cast). **Reparto** busca una vista de las personas. Si hay un rótulo, prueba también encuadres en los que se lea mejor. **Conjunto** intenta mostrar la arquitectura completa. **Inicial** usa la cámara escrita en el plano. Puedes girar y acercar la cámara en el visor.

Si un rótulo o un farol parecen estar en el aire, puede aparecer **Añadir postes · 0 tokens**. El programa comprueba si hay espacio libre hasta el suelo y ofrece añadir soportes torneados sin mover las piezas. Es opcional. Se puede deshacer con **Volver al anterior**. Una lámpara que flota puede ser parte de la historia.

Estas operaciones se hacen en el navegador. **Mejorar** tiene su propia confirmación para enviar la captura y el plano al proveedor. Cambiar el acabado o la cámara no solicita una revisión al modelo.

## Pedir un diseño nuevo

Elige **Construcción → Humano editable**, **Gráficos → PS2 · Pintado** y **Ambientación → Gótico**. Prueba con «Retrato de una mensajera de las montañas, pelo negro corto, mejillas pecosas, cuello de piel y un pendiente azul». Para ver las manos pide «plano medio» y un gesto. Para ver la caída de la ropa pide «cuerpo entero».

Usa **Según tu idea** si quieres dejar que Retrovisor interprete el texto. Reconoce, entre otras, las palabras PS1, PSX, PlayStation 2 y retrato. Si se equivoca, fija la construcción y los gráficos en los desplegables. Los personajes de anatomía libre siguen disponibles con **Por piezas**. Un ave o una locomotora con ojos necesitan otro tipo de montaje.

Para un primer plano interesa pedir un rasgo de la mirada, una silueta y dos o tres colores. La malla de cabeza se deforma a partir de proporciones continuas. Se pintan la piel, cejas, iris, boca, vello y marcas. Las prendas y los accesorios tienen su propia geometría. Es una base anatómica compartida y editable. No reproduce identidades de personas concretas.

| Prueba guardada | Qué mirar |
| --- | --- |
| [Reina](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=queen&shot=full) | Talla, dobladillo, medallones y cabello largo |
| [Cartógrafa](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=cartographer&shot=bust) | Capucha y postura de lectura |
| [Ysolde](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=ysolde&shot=portrait) | Otra respuesta al mismo encargo. Algunas descripciones de rasgos se aproximan mediante proporciones |
| [Barquero](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=keeper&shot=portrait) | Piel oscura, pelo blanco, capucha y bruma |
| [Custodio](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=marsh&shot=bust) | Otro resultado para el barquero, con una forma de mandíbula y otra expresión |

Las grabaciones contienen el encargo, la respuesta de texto, el identificador de modelo y los tokens de salida. Se cargan solo al elegirlas. Los ejemplos no se mandan como respuestas modelo en cada petición nueva.

## Rasgos y ropa

Este ejemplo didáctico se puede pegar en **Personaje → Usar otro chat sin clave**. Como argumentos de `design_actor` también sirve por MCP.

```json
{
  "era": "ps2", "world": { "art": "ps2", "theme": "wisp" },
  "shot": "portrait", "yaw": 22, "look": -12,
  "face": "custom", "expression": "smile",
  "visage": { "eyes": 1.1, "lids": 0.94, "arch": 0.35, "gazeX": -0.5, "cheeks": 0.22, "smirk": 0.2, "age": 0.3 },
  "features": { "iris": "#5D96A1", "marks": ["freckles", "scar"] },
  "hat": "hair", "cut": "bob", "hairColor": "#42262C",
  "outfit": "overcoat", "hem": 0.72, "flare": 0.55, "collar": "lapels",
  "color": "#523442", "accent": "#DAAA6D", "gear": ["earrings","belt"]
}
```

| Campo | Rango o valores |
| --- | --- |
| `visage.eyes`, `spacing` | 0.75–1.35 y 0.85–1.15 |
| `visage.lids`, `lips` | 0.55–1.28 y 0.65–1.4 |
| `visage.slant`, `arch`, `bridge`, `cheeks`, `smirk` | −1 a 1 |
| `visage.irisScale` | 0.7–1.22, cambia el tamaño de los iris sin cambiar los párpados |
| `visage.gazeX`, `gazeY` | −1 a 1. De frente, los valores positivos apuntan hacia la derecha y hacia arriba. La mirada se pinta en la textura y acompaña a la cabeza |
| `visage.age` | 0 a 1, de suave a marcado |
| `facialHair` | `clean`, `stubble`, `moustache`, `goatee`, `beard` |
| `hem` y `flare` | 0 a 1. Largo desde la cadera al tobillo y vuelo. Para túnica o abrigo |
| `collar` | `stand`, `lapels` o `scarf` en el abrigo |

## Un mismo diseño, dos tratamientos

**PSX** usa una paleta reducida, muestreo nítido y tramas ordenadas en las superficies. **PS2** pinta mapas de mayor resolución, suaviza los volúmenes del rostro y añade detalle en pelo, vestuario y manos. Son interpretaciones artísticas de la época. No imponen los límites de memoria ni de polígonos de una consola.

`world.art` controla el tratamiento. `world.theme` controla la ambientación y permite elegir `gothic`, `wisp`, `cinder` o `fable`. Usa `era:"ps1"` con `art:"psx"` y `era:"ps2"` con `art:"ps2"`. En [objetos del taller](object-api.md#acabados-del-taller) hay una instrucción equivalente, `finish(ps2)`. Se pueden modificar los colores y los materiales de cada pieza independientemente.

Al guardar un proyecto se conservan el montaje y la iluminación. En un GLB viajan mallas, UV y mapas. El cielo generado, las sombras de contacto y el tratamiento del visor pueden diferir en programas externos. Para seguir editando a partir de las proporciones, conserva también el JSON del plano.

## Componer una escena con dos figuras

Este segundo ejemplo es didáctico. Pégalo en **Escena libre**. Toma la altura de apoyo del mostrador y la posición de las personas a partir de una sola etiqueta.

```json
{
  "era": "ps2", "ground": "paving", "world": { "art": "ps2", "theme": "gothic" },
  "framing": "cast", "camera": [2.4,1.65,5,0,1.4,0],
  "items": [
    "arch -4.7 0 -5 repeat=3 step=4.7,0",
    "counter 0 0 0 2.8 .94 .9 label=T",
    "bouquet top:T -.35 .1 color=#B93E62",
    "candle top:T .6 0"
  ],
  "actors": [
    { "spot": "back:T", "u": -0.45, "face": "custom", "pose": "offer", "prop": "flower", "cut": "braid" },
    { "spot": "right:T", "u": 0.35, "face": "custom", "hat": "hood", "pose": "carry", "prop": "lantern" }
  ]
}
```

Las filas breves y `spot` se resuelven al importar el plano en **Mi clave**. `u` va de −1 a 1 a lo largo del borde. El resultado tiene coordenadas ordinarias. Si luego desplazas el mueble, las posiciones resueltas no son restricciones que sigan al mueble. Para recalcularlas, vuelve a construir desde las filas breves. Para `compose_set` en MCP copia el JSON expandido del editor. La [guía de ambientes](psx-realms.md) explica más combinaciones de piezas.
