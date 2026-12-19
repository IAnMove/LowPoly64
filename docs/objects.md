# Objetos 3D con Astra y otros modelos

Para integrar un controlador como Scene Reactor, consulta la [API local de objetos para Node y Blender](object-api.md). Permite montar y revisar piezas sin navegador, comparar las medidas de una referencia y corregir una sola parte. Para que Flash diseñe un objeto desde piezas, prueba [AI → Objeto](flash-mcp.md#objetos-originales-por-piezas).

Para hacer un [asset de juego en PS2+ o PS3](assets-de-juego.md), parte de un programa por piezas. Puedes cambiar la pintura, las curvas, el relieve y los materiales antes de exportar con un atlas compartido y pivotes independientes.

## Crear con un modelo pequeño

1. Ejecuta `npm run agent:dev` y abre [Retrovisor](http://127.0.0.1:5176/). En **AGENT → Ollama · local**, escribe la IP de tu equipo con Ollama, pulsa **MODELOS** y elige uno. En este equipo puedes usar `127.0.0.1:11434` y `deepseek-r1:1.5b` si está instalado.
2. Pulsa **Crear objeto 3D**. Prueba con «Robot naranja con ojos, ruedas, brazos y una hélice arriba. Detalles blancos». Pulsa **Crear con Ollama**.
3. Cambia el frente, los laterales, el apoyo o los colores y pulsa **Probar**. Las variantes se reconstruyen en tu navegador. **Añadir a la escena** coloca el grupo editable. **↓ GLB** descarga una copia limpia con su animación.

También puedes abrir **OBJETOS CON IA** y elegir una base sin conectar un modelo. Prueba el molino, la locomotora, la fábrica, el cofre, el caminante o **Montaje libre**. Siguen disponibles el robot, el vehículo, la recreativa, la torre y el quiosco, además de once ejemplos. **Piezas base** ofrece 56 componentes que se pueden combinar con módulos propios. Filtra por **Colección** y usa **Colores** para probar el acabado de la pieza, el del objeto o una de las cuatro paletas. Puedes mezclar las familias. Por ejemplo, aplica los tonos de art déco a una roseta de fantasía astral.

Desde Node y Python, la [API portátil](object-api.md) admite cambios por nombre, respuestas de solo estadísticas, errores y rutas, y exportación directa a GLB con articulaciones y pivotes. En el repositorio puedes generar el ZIP con `npm run object:package`.

En la creación guiada Retrovisor reconoce opciones explícitas en español o inglés. Para las seis bases nuevas, Ollama solo completa los campos pendientes. El editor calcula tamaños, anclajes y movimientos, y adapta el detalle al presupuesto de 800 triángulos. Si el encargo queda fuera de la biblioteca la selección es aproximada. Puedes cambiarla en el desplegable. El chat con herramientas sigue disponible para trabajar sobre una escena.

Prueba «La ventana va delante. Coloca el eje a la izquierda de la torre. Monta seis aspas en él y hazlas girar». Cambia **Eje**, **Ventana** o **Aspas** para explorar otras variantes sin volver a consultar al modelo. Para combinar volúmenes, apoyos, accesorios laterales y remates, empieza el encargo por «Montaje libre». Por ejemplo, «Montaje libre. Una estación meteorológica turquesa con hélice en la punta e indicador frontal».

## Taller de instrucciones

Abre **Taller · Construir por instrucciones**. Elige un ejemplo y pulsa **Construir en 3D**. También puedes usar **Copiar prompt corto** para pedir a otro modelo una construcción. Una instrucción errónea indica la línea y conserva la última vista válida. **Aplicar sobre el objeto actual** interpreta los nombres de las piezas existentes. Desactivado, crea una receta nueva.

```text
build(windmill,shaft=right,glazing=front,blades=6)
tejado | paint(#ae3b29)
```

La primera línea admite `windmill`, `locomotive`, `factory`, `chest`, `walker` o `invention`. Cada base tiene [opciones propias](../src/modules/objects/mechanism-plan.js). Al construir obtienes una receta JSON editable con piezas y módulos. Para crear algo desde cero omite `build`.

```text
foot = bevel(2,.3,1.3) | paint(shadow)
tower = taper(.8,2.5,.7) | on(foot)
axle = axle() | front(tower,0,.7)
wing = blade(.45,1.6,.1) | mount(axle) | radial(5,z,axle)
hub = bolt() | front(axle)
wing | spin(4s,z,axle)
```

El primer nombre identifica la pieza dentro del montaje. Un componente con paréntesis vacíos usa sus dimensiones nativas. Los números de un volumen indican ancho, alto y fondo. El eje Y apunta arriba y +Z hacia delante. Cada línea puede encadenar varias operaciones con `|`. Los nombres comienzan con una letra latina sin acento. Se admiten comentarios con `//`, 192 líneas, 512 caracteres por línea y 16 000 caracteres en total.

| Operación | Ejemplo y efecto |
|---|---|
| Colocación | `on(base)`, `under(base)`, `left(base)`, `right(base)`, `front(base,0,.5)`, `back(base)`. Los dos valores opcionales ajustan la alineación entre −1 y 1. Añade `surface()` para buscar la cara real. |
| Transformación | `at(0,1,0)` desplaza, `rotate(0,90,0)` gira en grados, `paint(trim)` cambia el color y `paint(#d57223,trim)` sustituye ese canal de un módulo. |
| Reutilización | Agrupa líneas entre `module pier` y `end`. Luego usa `p = pier() \| at(2,0,0) \| mirror(x)`. El ejemplo Puente incluye dos apoyos y barandillas. |
| Conexiones | `bar = beam(a,top,b,bottom,.1)` une dos caras con una viga cuadrada. `rod` usa sección circular. |
| Copias | `repeat(4,1,0,0)` repite en X. `radial(5,z,axle)` gira alrededor del eje Z que pasa por el centro de una pieza anterior. |
| Vaciado | `case = box(3,1.6,2) \| shell(top,.16)` deja una caja abierta arriba con paredes de 0,16. |
| Operaciones entre cajas | `cut(box(.6,.5,2),0,.7,0)` resta una caja desplazada. `add` une e `intersect` conserva la intersección. Usa hasta ocho operaciones, en coordenadas locales y con los ejes de las cajas paralelos. |
| Perfiles | `plate = box(3,2,.4) \| bevel(top,.25) \| drill(front,.8,-.75,0)` achaflana las esquinas superiores y perfora la placa. `bevel(vertical,.2)` achaflana las cuatro esquinas en planta. |

Las operaciones entre cajas generan una malla cerrada y rechazan resultados vacíos y contactos por un único vértice o arista. En JSON usa `shape:"solid"` con `ops:[{op:"cut",size:[1,1,3],at:[0,0,0]}]`. Las perforaciones circulares son pasantes y de doce lados. Se generan como perfiles extruidos, con hasta cuatro huecos en el mismo eje. Para combinar una placa perforada y una caja vacía utiliza dos piezas. El taller interpreta datos acotados, sin ejecutar código del modelo.

**Corregir** aparece si el editor puede eliminar duplicados independientes, cerrar una separación pequeña entre cajas estáticas o reducir biseles hasta acercarse al presupuesto. Antes de ofrecer el cambio comprueba que mejore el diagnóstico sin introducir nuevos avisos. **Deshacer** y **Rehacer** conservan hasta doce cambios durante la sesión del diálogo.

**Plano SVG** exporta alzado, perfil derecho y planta con las dimensiones globales en unidades de escena. Se mide la pose inicial, con un límite de 3200 triángulos. El dibujo es una referencia visual para el diseño.

## Animar una pieza

Selecciona la pieza en el visor o el desplegable. Elige **Girar**, **Oscilar**, **Subir y bajar**, **Abrir y cerrar** u **Órbita**. Cambia el eje y pulsa **Probar**. Abre el resumen de movimientos para ajustar duración, pivote y recorrido. Selecciona otra pieza y asígnale un movimiento para sincronizarla. **Sin movimiento** retira la animación de la pieza elegida.

Para montar un giro alrededor de otra pieza, incluye este campo junto a `parts` en una receta que contenga `rotor` y `hub`.

```json
{ "motion": { "target": "rotor", "pivot": "hub", "kind": "spin", "axis": "z", "seconds": 1.5 } }
```

En `spin` el signo de `amount` indica el sentido de una vuelta. En `swing` indica grados y en `lift` indica distancia. Con `independent: true` cada copia gira sobre su centro, como las ruedas. Omite `pivot` en ese caso.

`hinge` abre hasta el ángulo especificado y vuelve al inicio. `orbit` traslada sin girar, como las bielas del tren. El movimiento principal puede incluir hasta siete entradas en `followers`, cada una con un objetivo diferente y un campo opcional `cycles` de 1 a 6. El pivote externo debe permanecer inmóvil. El límite total es de 64 pistas. En el taller puedes escribir `a | spin(4s,z)` y en otra línea `b | spin(2s,z,self,-360)` para que el segundo gire dos veces en sentido inverso.

Para editar más pistas, añade el objeto, selecciónalo y entra en el modo de animación. **+ CLIP** crea un bucle de dos segundos con una pose central. Mueve la barra al instante deseado, elige la pieza o hueso, cambia posición, giro en grados o escala y pulsa **SAVE FRAME**. **PLAY** y la barra espaciadora alternan reproducción y pausa. Los cambios sobre clips GLB conservan las demás pistas. El editor rechaza los cambios de claves con tangentes cúbicas.

## Repetir las pruebas

Con el editor y Ollama en marcha y Chromium de Playwright instalado, ejecuta `node scripts/verify-object-assistant-local.mjs`. Por defecto usa `deepseek-r1:1.5b`. Puedes indicar otro modelo como argumento. Guarda las recetas, vistas PNG, GLB reimportados y resultados en `artifacts/deepseek`. En `report.json`, `fixed` indica qué campos impuso el editor. El último encargo deja las siete decisiones libres. Revisa las imágenes para valorar el parecido con lo pedido.

Con `node scripts/verify-guided-combinations.mjs` puedes comprobar la geometría y el presupuesto de las 8400 combinaciones de las cinco bases iniciales. El recuento incluye valores automáticos y excluye los cambios de color. `node --test tests/agent-workshop.test.js` comprueba, entre otros casos, las 200 variantes geométricas del molino.

Para repetir la comparación de ocho encargos y crear una galería sin conexión, usa los dos modelos indicados con Ollama. Con el servidor de Retrovisor iniciado ejecuta los comandos siguientes.

```sh
node scripts/verify-object-assistant-local.mjs deepseek-r1:1.5b --workshop
node scripts/verify-object-assistant-local.mjs qwen3:4b-instruct-2507-q4_K_M --workshop
node scripts/workshop-gallery/build.mjs
node scripts/workshop-gallery/verify.mjs
```

Abre `artifacts/Retrovisor-Taller.html`. El archivo `artifacts/Retrovisor-Taller.zip` reúne la galería y los dos lotes de recetas, PNG, planos, GLB e informes con los tokens y las opciones fijadas por el editor. Las pruebas miden el conjunto formado por el modelo y la construcción guiada. No evalúan la capacidad del modelo para calcular geometría por sí solo.

## Desde ChatGPT

1. Abre **OBJETOS CON IA**. Hay once ejemplos. Prueba el tucán, la guitarra, el hidroavión o la cámara. Para hacer una variante, pulsa una pieza en el visor y activa **Partir de la receta actual**. Escribe el encargo y pulsa **Copiar prompt para ChatGPT**. Se incluirán la receta y el nombre del conjunto seleccionado.
2. Envía el prompt al modelo y sustituye el texto del editor con su respuesta. Puedes pegar JSON solo o un único bloque Markdown de JSON. Al partir de la receta actual, el modelo puede responder solo con los cambios. Retrovisor comprueba el identificador de versión, reconstruye la receta y te deja deshacer la revisión. Si has cambiado de diseño, rechaza la respuesta anterior y **Mi receta** recupera el último diseño válido.
3. Arrastra para girar o usa las flechas con el visor enfocado. Amplía con la rueda, los botones o un gesto de pinza. Las cuatro vistas restablecen el encuadre. Selecciona una pieza para ver sus medidas y el coste de todas sus copias. Las muestras de color modifican la paleta vinculada. Si hay errores o avisos, copia el diagnóstico para pedir una corrección.
4. Guarda la receta con **↓ JSON** para seguir ajustándola. **↓ GLB** descarga el modelo sin el resaltado ni cambios en la escena. **Añadir a la escena** crea un grupo editable. Deshacer lo retira entero. El JSON normal del editor conserva las piezas ya expandidas y los cambios manuales.

El navegador procesa la receta localmente. El botón de copiar prepara texto para pegar en ChatGPT. Para que el modelo opere directamente en la escena, usa el panel **AGENT** o el [servidor MCP](../README-MCP.md).

## Construir por piezas

Prueba **Furgoneta → Piezas base → Asa**. En **Unir a** elige `pack` y en **Cara** elige **Arriba**. Verás el asa sobre la maleta antes de añadirla. **Volver** descarta la prueba y **Deshacer** recupera la receta anterior tras aceptar. Elige **Nueva receta** en **Unir a** para abrir una pieza por separado y editar sus formas.

Las piezas marcadas con ◆ son módulos de tu receta. Si seleccionas el equipaje antes de abrir la biblioteca, ya aparecerá como destino. Puedes elegir copia, escala y alineación. **Orientar hacia fuera** gira el frente local +Z hacia la cara elegida. **Tocar superficie** busca la primera intersección real en la dirección de esa cara. Si apunta a un agujero, cambia la alineación.

Para un encargo propio, define primero las proporciones. Reutiliza una estructura si se repite o si ya encaja en el diseño. Para un contorno distintivo suele ser mejor dibujar el perfil o el recorrido. Un solo cambio en un módulo se aplica a todas sus instancias al generar la receta. Tras insertar el grupo, sus piezas se editan de forma independiente.

| Familia | Identificadores para `use` |
| --- | --- |
| Mecanismos y detalles | `wheel`, `dial`, `lamp`, `handle`, `vent`, `panel`, `drawer`, `blade`, `elbow`, `hook`, `bolt`, `dialGauge`, `axle`, `gear`, `hinge`, `strut`, `piston`, `sail` |
| Construcción y muebles | `window`, `awning`, `column`, `stairs`, `roof`, `truss`, `arch`, `frame`, `bracket`, `shade`, `cushion`, `chimney`, `balcony` |
| Naturaleza | `planter`, `sprig`, `canopy`, `eye`, `leaf`, `petal` |
| Transporte | `wing`, `float`, `propeller` |

### Formas y anclajes

Este soporte incluye una abertura real y dos montantes simétricos. Si cambias la separación de los montantes, el travesaño se ajustará a las caras interiores.

```json
{
  "name": "Soporte de sobremesa",
  "parts": [
    { "name": "base", "shape": "loft", "size": [3.8,0.42,1.3], "sections": [[0,0.95,0.95],[0.22,1,1],[1,0.84,0.8]] },
    { "name": "poste", "shape": "box", "size": [0.18,1.9,0.26], "mirror": "x", "color": "trim", "attach": { "to": "base", "face": "top", "align": [0.66,0], "surface": true } },
    { "name": "barra", "shape": "beam", "width": 0.13, "from": { "to": "poste", "face": "left", "copy": 1 }, "to": { "to": "poste", "face": "right", "copy": 2 } },
    { "name": "placa", "shape": "extrude", "size": [1.31,0.84,0.11], "outline": [[0,0],[4,0],[4,2],[2,3],[0,2]], "holes": [[[1,0.6],[3,0.6],[3,1.7],[1,1.7]]], "color": "accent", "attach": { "to": "barra", "face": "top" } }
  ]
}
```

- **Contorno**. `extrude` ajusta de 3 a 48 puntos XY de `outline` al ancho y alto de `size` y extruye en Z. Admite hasta cuatro contornos interiores en `holes` con las mismas coordenadas. Recorre el perímetro en orden y evita cruces, contactos o puntos redundantes en una recta.
- **Volumen por secciones**. `loft` une de 2 a 8 anillos octogonales. Cada sección contiene `[altura, ancho, fondo]` o `[altura, ancho, fondo, dx, dz]`. La altura crece de 0 a 1, las dimensiones van de 0,001 a 1 y los desplazamientos de −1 a 1. Se ajusta el volumen completo a `size`, incluidos los desplazamientos.
- **Anclajes**. Dentro de `attach`, `align` alinea bordes con dos números de −1 a 1. El centro es `[0,0]`. Los ejes son XY en frente y detrás, XZ arriba y abajo, ZY en los laterales. `copy` cuenta desde 1 en orden de repetición y después de simetría. Si se omite, se usa todo el conjunto. Los extremos de `rod` y `beam` aceptan un anclaje o coordenadas XYZ.
- **Superficies**. Con `surface:true` el punto central se proyecta sobre la malla desde la cara elegida. La parte de `at` paralela a la cara se aplica antes de proyectar y el desplazamiento perpendicular después. La inclinación de la pieza sigue dependiendo de `rotation`. Revisa las piezas anchas sobre superficies curvas.

### Dos focos a partir de un módulo

El travesaño une los dos focos. El segundo se obtiene por simetría. Cambia la carcasa una vez para modificar ambos focos.

```json
{
  "name": "Focos de estudio",
  "modules": [
    { "name": "foco", "parts": [
      { "name": "carcasa", "shape": "bevel", "size": [0.85,0.85,0.6] },
      { "name": "lente", "use": "lamp", "attach": { "to": "carcasa", "face": "front" } }
    ] }
  ],
  "parts": [
    { "name": "barra", "shape": "beam", "from": [-0.8,0,0], "to": [0.8,0,0], "width": 0.15, "color": "shadow" },
    { "name": "par", "use": "foco", "at": [0.8,0,0], "mirror": "x", "palette": { "trim": "accent" } }
  ]
}
```

- `use` referencia una pieza base o un módulo definido en `modules`. Cada módulo tiene su propio sistema de coordenadas. Al usarlo se centra su caja envolvente. Si omites `size`, conserva las dimensiones originales. Si lo indicas, se ajusta todo el conjunto antes de rotar. Una escala desigual puede ovalar una rueda.
- `attach` alinea las cajas envolventes. `to` apunta a una pieza anterior del mismo nivel y `face` admite `top`, `bottom`, `left`, `right`, `front` o `back`. Usa `at` para desplazar la unión. Si el destino tiene copias se toma el conjunto. Gira la pieza para orientar su frente si hace falta.
- Para un travesaño cuadrado usa `beam`. Para una barra redonda usa `rod`. Ambos calculan longitud y giro con `from`, `to` y `width`.
- Para trazar ramas, tubos o cables usa `{"name":"rama","shape":"sweep","path":[[0,0,0,0.3],[0,0.7,0,0.24],[0.4,1,0,0.12]]}`. Cada sección contiene `[x,y,z,diámetro]`. Admite de 2 a 16 secciones de diámetro 0,01 a 100. Evita las curvas cerradas que atraviesan el propio tubo. Los tres trazados usan coordenadas locales en lugar de `at`, `size` y `rotation`.

## Receta mínima útil

```json
{
  "format": "retrovisor-object",
  "version": 1,
  "name": "Banco de jardín",
  "palette": { "body": "#386b68", "trim": "#e9ab6a" },
  "parts": [
    { "name": "asiento", "shape": "bevel", "size": [3,0.2,0.96], "at": [0,1,0], "color": "trim" },
    { "name": "pata", "shape": "box", "size": [0.18,0.92,0.18], "at": [1.18,0.46,0.32], "mirror": "xz" },
    { "name": "travesano", "shape": "box", "size": [2.4,0.15,0.12], "at": [0,0.56,0.32], "mirror": "z" }
  ]
}
```

El eje Y apunta arriba y el frente mira a +Z. `at` es el centro y `size` son las medidas completas XYZ antes de girar. Las rotaciones son grados XYZ. El editor centra la base en XZ y apoya el vértice más bajo en Y=0.

| Campo | Uso |
| --- | --- |
| `name` | Cada pieza necesita un nombre único de hasta 48 letras ASCII, números, guiones o guiones bajos. |
| `shape` | `box`, `bevel`, `taper`, `wedge`, `pyramid`, `sphere`, `cone`, `cylinder`, `hex`, `ring`, `hoop` o `lathe`. Los aros están en XY y los cuerpos de revolución se levantan sobre Y. Para trazados consulta el apartado anterior. |
| `profile` | Solo para `lathe`. Entre 3 y 12 pares [radio, altura] de 0 a 1. La altura crece estrictamente de 0 a 1. Usa radio máximo 1, radios interiores positivos y radio 0 en los extremos para cerrar. |
| `color` | Hexadecimal o una clave de la paleta. Se admiten `body` (por defecto), `trim`, `accent`, `shadow` y `light`. |
| `repeat` | `{"count": 6, "step": [0,0.14,0]}` genera seis piezas en total, con un desplazamiento de 0,14 en Y entre centros. Admite de 2 a 32 piezas. |
| `radial` | `{"count":5,"axis":"z","pivot":"eje"}` reparte cinco copias, incluida la original, alrededor del centro de la pieza anterior llamada `eje`. Sin `pivot` usa el origen local. Sitúa el centro fuera del eje `x`, `y` o `z`. Admite de 2 a 32 piezas y excluye `repeat`. |
| `mirror` | `x`, `z` o `xz` refleja las piezas después de repetirlas. Mantén los centros fuera del plano de simetría. |

Se admiten 16 módulos propios, hasta 6 niveles de referencias sin ciclos, 96 piezas declaradas entre todos los niveles y 240 expandidas. El nombre final de cada pieza admite 80 caracteres con los prefijos y sufijos incluidos. El [esquema](../src/modules/objects/object-schema.js) incluye los límites numéricos. Los errores señalan el campo. Por ejemplo, `/parts/2/size` corresponde al tamaño de la tercera pieza.

## Mediante herramientas

- Inspecciona la escena con `get_scene_summary`. Para reutilizar un modelo disponible, `search_templates({"query":"chair"})` devuelve IDs exactos para `add_template`.
- Para un diseño nuevo, pide `get_object_capabilities({"example":"camper","component":"wheel"})`. Devuelve las dimensiones nativas del catálogo y la definición editable `module`. También admite `fan`, `arcade`, `bonsai`, `radio`, `lantern`, `stool`, `guitar`, `seaplane`, `camera` y `toucan`.
- Para partir directamente de un ejemplo, prueba `preview_object({"base":"radio","recipe":{"palette":{"body":"#394db5"}}})`.
- Llama a `preview_object` con `{"recipe": ...}`. Devuelve `previewId`, medidas, colores, triángulos, advertencias y tres imágenes. `layout` indica el coste en triángulos de cada conjunto con sus copias, junto con su centro y tamaño antes de apoyar el modelo en el suelo. Con `render:false` omite las imágenes. Con `render:"all"` incluye también la vista trasera. La escena no cambia.
- Para modificar todas las copias a la vez, pasa `base` con el identificador de la vista y solo el módulo completo modificado en `recipe.modules`, conservando su nombre.
- Para cambiar solo el acabado, envía a `preview_object` el argumento `{"base":"<previewId>","recipe":{"palette":{"body":"#455399"}}}`. Para sustituir una pieza incluye su definición completa en `recipe.parts` con el mismo nombre. Para quitar una pieza usa `remove:["nombre"]` al nivel de `base`.
- Conserva el identificador de la mejor vista previa. Se guardan las últimas 12 por pestaña. Cuando el usuario pida añadir el objeto, llama a `commit_object` con `{"preview_id":"<previewId>"}`. El identificador se consume una vez. Puedes especificar `position` para situar la base o dejar que el editor busque espacio libre.
- Para editar usa los IDs de las piezas devueltos. Si hay más de 100 piezas, llama a `list_objects` con `parent_id` igual al ID del grupo y `offset:100`. Continúa con el valor de `nextOffset` hasta que sea nulo. Con el grupo seleccionado, `export_selected_object({"format":"glb"})` devuelve un archivo binario, y `format:"legacy"` devuelve JSON editable.

El límite recomendado de 800 triángulos es orientativo. El diagnóstico detecta detalles totalmente encerrados en cajas opacas. Para encontrar huecos compara las cajas envolventes y las proyecciones sobre las normales de las caras. Las piezas cóncavas, como un aro, pueden ocultar separaciones a esta prueba. Revisa las vistas antes de insertar el grupo.

## Desde la terminal

Con las dependencias del proyecto y Chromium de Playwright instalados, genera un ejemplo o comprueba tu propio JSON.

```sh
npm run render -- --example toucan --glb --out artifacts/toucan
npm run render -- --example bonsai --glb --out artifacts/bonsai
npm run render -- mi-objeto.json --glb --views front,profile,three-quarter,back --size 900x740 --out artifacts/revision --json
```

Los dos primeros comandos guardan también la receta de ejemplo. Los tres generan las vistas PNG, el GLB y un `report.json` con las medidas, el número de triángulos y los avisos. Para comparar variantes, usa una carpeta de salida por versión. La opción `--json` imprime el informe en la terminal y `--glb` activa la exportación del modelo. Puedes indicar un navegador instalado mediante `PLAYWRIGHT_EXECUTABLE_PATH`.
