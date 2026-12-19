# Retrovisor Object API v1

Módulo ESM local para construir, medir y revisar objetos en Node. Usa el compilador, las piezas, las cámaras y los pivotes del taller de Retrovisor. Scene Reactor conserva el control de las imágenes de referencia, el modelo, las consultas y la animación en Blender. Esta API recibe datos JSON y produce geometría y vistas. No interpreta una foto por sí sola.

## Arranque

En la carpeta portátil, con Node 22 o posterior, ejecuta `node verify.mjs`. Incluye sus dependencias. El ejemplo `python example.py` requiere Python 3 y el ejecutable `node` en la ruta del sistema. Ambos funcionan sin editor, navegador, red, GPU ni claves.

El ZIP contiene `index.json` para buscar identificadores y `catalog.json` con el esquema completo, ejemplos y sintaxis del taller. `sha256.json` permite comprobar los archivos con `verify.mjs`. Las entradas en `examples` son recetas listas para importar. En `flash-programs.json` están el encargo de texto, las instrucciones del modelo, los ajustes locales y el consumo de cada prueba. Las imágenes se calculan localmente y el verificador reproduce los diseños desde esas instrucciones.

En el repositorio, instala las dependencias del proyecto e importa `./object-api.js` o `lowpoly64-editor/object-api`. Para generar la carpeta y el ZIP, ejecuta `npm run object:package`. Los archivos quedan en `artifacts/scene-reactor`. En el ZIP se usa la extensión `.mjs` para poder importar el módulo desde cualquier proyecto.

```js
import { capabilities, compile, inspect, repair, revise, decorate, matchReference, renderViews, renderCatalog, sampleMotion } from './object-api.mjs';

const index = capabilities();
const design = {
  format: 'retrovisor-object', version: 1, name: 'Carrito',
  parts: [
    { name: 'base', shape: 'box', size: [2, 1, 3], at: [3, 0.6, 0] },
    { name: 'rueda', use: 'wheel', at: [0.03, 0, 0],
      attach: { to: 'base', face: 'right', self: 'back' } }
  ],
  motion: { kind: 'spin', axis: 'x', target: 'rueda', seconds: 2 }
};

const report = inspect(design);
console.log(report.issues);
const fixed = repair(design, { gapTolerance: 0.04 });
const output = compile(fixed.design);
if (!output.ok) throw Error(JSON.stringify(output.issues));
console.log(output.pieceCount, output.bounds, output.joints);
const views = renderViews(fixed.design, { width: 320, mask: true });
const frontPng = Buffer.from(views.views[0].data, 'base64');
```

Guarda `output.design` como JSON para continuar en **Retrovisor → Taller de objetos**. También se puede pegar en el importador JSON. El editor permite seguir cambiando piezas, revisar el mecanismo y exportar a GLB. El JSON de escena guarda las mallas y el movimiento. Guarda además la receta si quieres conservar módulos, relaciones y parámetros de montaje.

## Dibujos originales de un modelo de texto

En Node, `drawingGuide(profile, finish, technique, maxTokens)` devuelve las instrucciones del modo **AI → Desde cero → Simple**. El cuarto argumento es opcional. Con 1.024 o 2.048 se piden menos trazos. El cliente elige el proveedor y debe aplicar ese límite también en su petición. Pasa el objeto JSON de la respuesta a `draw`. Ambas funciones operan sin conexión y sin navegador.

El formato admite [láminas inclinadas y huecos](dibujo-libre.md#láminas-y-huecos-reales). Por ejemplo, `panel #27445A sheet 3 0,0,0 48,0,0 48,24,16 0,24,16 | hole 0,0 42 | border #EDBA5C 4` genera una malla perforada, con paredes interiores y un borde pintado. La receta del taller y el GLB conservan el hueco.

```js
import { drawingGuide, draw, exportGLB } from './object-api.mjs';

const system = drawingGuide('object', 'ps2plus', 'contour');
const input = { name: 'Pliegue', draw: [
  'fondo #1A556A pad 0,14 -18,2 -9,28 0,21 9,28 18,2 0,-12',
  'borde #E6A555 line@fondo 2 -38,8 0,-36 38,8'
]};
const result = draw(input, { profile: 'object', finish: 'ps2plus' });
if (result.ok) {
  const glb = exportGLB(result.design);
  console.log(result.triangles, result.drawing.sourceRows, glb.ok);
} else console.log(result.issues);
```

Elige `object`, `actor` o `set` y una técnica entre `sections`, `curves`, `relief`, `contour`, `anchors` y `paint`. Los trazos usan centímetros. El resultado pasa a metros y se puede inspeccionar, editar o exportar con las demás funciones de la API. El lector rechaza los programas y las plantillas en la entrada de `draw`.

- `drawing.sourceRows[i]` contiene los índices de los trazos que dieron lugar a `design.parts[i]`, empezando en cero. Si el proveedor separó cada línea en tokens, los índices corresponden a las líneas reagrupadas.
- `drawing.edits` recoge cambios de lectura. `drawing.contacts` y `drawing.reliefs` describen los ajustes de posición. `drawing.depths` enumera las correcciones de espesor, si las hay, en centímetros antes y después. `drawing.visibility` estima qué detalles quedan ocultos en ocho proyecciones.
- Cuando se distingue un obstáculo principal, `drawing.visibility.frontCover` muestra la pieza tapada (`piece`), la que la cubre (`by`), el porcentaje de la silueta que ocupa (`percent`) y la mediana de la separación en profundidad (`behindCm`). Se mide de frente. Si hay copias, se informa de la más tapada. La distancia sirve para juzgar el encaje y puede corresponder a una pieza interna.
- Para conservar las posiciones y los espesores usa `adjust: false`. Los dioramas siempre los conservan. Si hubo ajustes, `original` contiene la versión anterior a los ajustes geométricos. Las correcciones de lectura del texto se aplican en ambas versiones.
- `design` es la copia que conviene guardar. Se incluye `program` cuando el texto del taller reconstruye exactamente las mismas piezas y el mismo origen dentro del límite de longitud.

Consulta `dibujo-libre.md` para ver la sintaxis completa. Estas funciones se exportan en el módulo ESM. El puente JSON por líneas puede consumir el `design` resultante con sus comandos habituales.

## De la respuesta de texto a Blender

En el ZIP encontrarás `agent.txt`, una guía de menos de 1250 bytes para dar al modelo junto con el encargo. Incluye los 16 motivos y un ejemplo con una palanca. Para evitar cálculos de longitud e inclinación, pide al modelo que sitúe las uniones y las conecte con `rod` o `beam`. Pide solo líneas del taller. El controlador puede pasar el texto por la entrada estándar de `node quickstart.mjs --stdin ./output`. Recibe una línea JSON con estadísticas, el GLB, la receta y tres imágenes mediante rutas locales. El código de salida es 1 si el diseño falla. El proceso no llama a ningún proveedor.

```python
import json
import subprocess

program = "style(deco)\nbase=bevel(2,1.6,.6)\nsun=sunburst() | front(base) | spin(6s,z)"
run = subprocess.run(
    ["node", "quickstart.mjs", "--stdin", "./output"],
    input=program, text=True, encoding="utf-8", capture_output=True, shell=False
)
reply = json.loads(run.stdout)
print(reply["files"]["glb"] if reply["ok"] else reply["issues"])
```

Para iterar con piezas concretas, mantén abierto el adaptador por línea o una sesión de Node. Así solo necesitas enviar el texto de la modificación.

## Exportar y editar con respuestas pequeñas

En el ZIP, ejecuta `node quickstart.mjs` o `python export_glb.py`. El primer ejemplo construye un atril y modifica dos piezas. El segundo ajusta una locomotora. Ambos conservan la receta en memoria y escriben archivos nuevos dentro de `./output`. Para indicar otro destino, pasa un directorio como primer argumento. Para ver un resultado sin ejecutar código abre `examples/astrolabe.glb` o `examples/print.glb`.

```js
import { createObjectSession } from './object-api.mjs';

const session = createObjectSession({ outputDir: './output', keep: true, summary: true });
function request(op, params = {}) {
  const out = session.request({ version: 1, op, ...params });
  if (!out.ok) throw Error(JSON.stringify(out.issues));
  return out;
}
request('compile', { design: { template: 'locomotive' } });
request('edit', { edits: [
  { part: 'chimenea', set: { color: 'accent' } },
  { motion: { seconds: 3 } }
] });
const { files, stats } = request('exportGLB');
const recipe = request('saveDesign').files.design;
console.log(files.glb, stats.joints, recipe);
```

Para que el modelo haga una única petición con el mismo resultado, usa `edits` en la exportación. Con `include` puedes guardar también la receta editable y tres vistas de 384 × 384. En el siguiente ejemplo la sesión toma el diseño de la propia petición. Puedes omitirlo para retocar el último objeto guardado en memoria.

```js
const entrega = request('exportGLB', {
  design: { template: 'locomotive' },
  edits: [{ part: 'chimenea', set: { color: 'accent' } }, { motion: { seconds: 3 } }],
  include: ['design', 'views']
});
const { glb, design: editable, front, profile, 'three-quarter': vista } = entrega.files;
```

Por defecto solo se guarda el GLB. Puedes incluir `['design']`, `['views']` o las dos opciones. Los archivos comparten carpeta y receta. Con `keep:true`, también se conserva en memoria el diseño exportado después de escribir todos los archivos. Con `keep:false` puedes comparar una variante sin cambiar el objeto actual.

La sesión pertenece al controlador. Cada instancia tiene su propia copia en memoria. `keep:true` sustituye la receta solo al completar una operación válida que devuelva diseño. Un fallo en la última instrucción cancela todo el lote. `summary:true` limita la respuesta a cabecera, `ok`, estadísticas, rutas y hasta cuatro errores con código, pieza si se conoce, ruta y sugerencia. `stats.errors` cuenta todos los errores. `stats.warnings` cuenta los avisos devueltos por la operación. Para investigar avisos concretos pide `inspect` con `compact:true` y `parts` sin activar `summary` en la sesión. Puedes activar ambos modos por petición. Con `summary:true` en el controlador ninguna petición puede desactivarlo.

La aplicación que inicia el proceso elige `outputDir`. Sin este permiso la exportación por sesión responde `OUTPUT_DISABLED`. Los mensajes del modelo no eligen rutas ni nombres de archivo. Cada guardado usa una carpeta nueva. `exportGLB` y `saveDesign` escriben el modelo y la receta respectivamente. En modo resumen, `renderViews`, `renderCatalog` y `sampleMotion` también dejan sus resultados en disco. Las vistas se identifican en `files` por su nombre y las máscaras por el sufijo `-mask`. El controlador puede mandar al modelo solo las medidas y conservar las rutas en privado.

### GLB en memoria

```js
import { exportGLB } from './object-api.mjs';
import { writeFileSync } from 'node:fs';
const result = exportGLB({ template: 'windmill' });
if (!result.ok) throw Error(JSON.stringify(result.issues));
writeFileSync('molino.glb', result.glb);
```

`result.glb` es un `Buffer` no enumerable. `JSON.stringify(result)` omite los bytes. Cada pieza conserva su identificador en el nodo, con `retrovisor_id`, `retrovisor_part` y `retrovisor_copy` en `extras`. Cada articulación rígida tiene un nodo padre que puedes girar o trasladar. Las copias independientes tienen controles separados. `retrovisor_role` vale `joint`, y los campos `retrovisor_target`, `retrovisor_axis`, `retrovisor_pivot`, `retrovisor_range`, `retrovisor_unit`, `retrovisor_travel`, `retrovisor_seconds` y `retrovisor_cycles` describen su recorrido en coordenadas de Retrovisor. Esos límites son informativos. En una órbita, un nodo hijo compensa la rotación para mantener la orientación del pasajero.

El GLB incluye el clip de movimiento y los atlas PNG. Cada mapa indica su filtro, lineal en la pintura de PS2, PS2+ y PS3, y vecino más próximo en los gráficos retro. `exportGLB(design,{animation:false})` conserva los pivotes sin el clip. En Blender se importan como controles de objetos rígidos. Para deformaciones de piel se necesita un esqueleto aparte. Los fotogramas clave usan los mismos 32 intervalos por ciclo que el editor. Entre claves puede haber diferencias de interpolación entre el giro del padre en GLB y las pistas de cada pieza del editor. Conserva el JSON de receta para continuar editando módulos y relaciones.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python verify_glb.py
```

Para un objeto de taller con `finish(ps2plus)` o `finish(ps3)`, usa `exportGLB(design,{game:true})` si quieres reducir las mallas. Esta opción combina el cuerpo fijo y mantiene separado cada conjunto articulado. Comparte un material y un atlas de hasta 2048 × 2048. El color y la emisión usan sRGB. Las normales y los canales de oclusión, rugosidad y metalicidad se leen como datos lineales. El tamaño final en bytes depende del atlas. `stats.batches` indica el número de mallas y `stats.atlas` el lado del mapa de color. En los nodos de malla, `extras.retrovisor_parts` conserva `id`, `part`, `copy`, `firstTriangle` (desde cero) y `triangles` por pieza. Las opciones `game` y `animation` son independientes. Sin `game`, se conserva el nodo individual de cada pieza.

La opción `lod` se admite únicamente con `game:true`. El valor `0` conserva la geometría y un atlas de hasta 2048 px. `1` genera una variante para media distancia con un máximo de 1024 px y `2` una lejana con un máximo de 512 px. Por ejemplo, `exportGLB(design,{game:true,lod:2})`. La reducción de curvas usa los perfiles originales. Cuando un perfil reducido rompe un anclaje se conserva la geometría de máxima calidad y se reduce la resolución del atlas. Los pivotes y el clip de movimiento provienen del montaje completo. Son archivos independientes, con los mismos ejes y origen. Las variantes reducidas informan de `stats.lod` y de los triángulos realmente incluidos en `stats.triangles`.

En el ZIP, `game.txt` es un encargo corto para un modelo. Los programas de taller `examples/game-kestrel.json`, `examples/game-mareas.json` y `examples/game-lucerna.json` están escritos a mano. `examples/game-lucerna.glb` es una salida de ejemplo. Para cambiar el acabado de un programa existente usa `edit(input,{finish:'ps3'})` y después `exportGLB(result.design,{game:true})` si la edición ha devuelto `ok`.

El verificador importa cada GLB, comprueba los pivotes, el recuento de triángulos, las texturas y los límites, y contrasta 33 poses de cada ejemplo animado con `sampleMotion`.

### Cambios por nombre

```js
import { edit } from './object-api.mjs';
const a = edit({ template: 'locomotive' }, 'chimenea | move(0,.1,0) | paint(accent)');
const b = edit(a.design, { part: 'chimenea', set: { color: 'trim' } });
```

Usa instrucciones de taller o de 1 a 48 acciones JSON. `set` modifica solo los campos indicados, combina los objetos interiores, sustituye los vectores completos y acepta `null` para quitar un campo opcional. `move` suma un desplazamiento a `at` en el marco original. `{part:'tire',scale:1.15}` o `tire | scale(1.15)` aumenta cada rueda un 15 % conservando su anclaje. Para cambiar los ejes por separado usa `scale(1,1.2,1)`. Se mide la pieza antes del giro y las repeticiones. En sólidos con cortes o trayectorias edita sus cotas directamente. `edit` fija el origen previo para evitar que una modificación asimétrica desplace el resto. Los anclajes dependientes siguen a su soporte. `revise` sigue admitiendo parches por ruta JSON.

Para cambiar un detalle interno de un motivo basta con pedir su definición una vez. Todas las copias del mismo módulo recibirán el cambio.

```js
import { styles, edit } from './object-api.mjs';
const motif = styles({ component: 'sunburst' }).module;
const plate = {
  name: 'Placa', style: 'deco', modules: [motif],
  parts: [
    { name: 'base', shape: 'box', size: [3, 2, .2] },
    { name: 'sun', use: motif.name, attach: { to: 'base', face: 'front' } }
  ]
};
const next = edit(plate, [
  { part: 'sun', set: { attach: { align: [0, .6] } } },
  { module: motif.name, part: 'gem', set: { color: 'light' } },
  { add: { name: 'fin', use: 'plume', attach: { to: 'base', face: 'top' } } },
  { motion: { target: 'sun', kind: 'spin', axis: 'z', seconds: 6 } }
]);
const last = edit(next.design, { part: 'fin', remove: true });
```

### Cambiar una pieza conservando el montaje

`edit(design,{part:'dial',swap:'porthole'})` o `dial | swap(porthole)` sustituye la geometría por un componente, un módulo propio o una primitiva básica. La nueva pieza mantiene el nombre, tamaño local, posición, orientación, montaje, copias, anclajes dependientes compatibles y movimiento. Al cambiar de forma se descartan el acabado, el estampado y los parámetros de forma anteriores. Puedes pintar después. `dial | swap(porthole,.8,.8,.2) | style(works)` fija también el tamaño y los colores. Un cambio incompatible con los anclajes o el presupuesto de geometría devuelve un error y conserva la versión previa en sesión. Para barras entre puntos, bandas y barridos usa una declaración completa.

### Piezas hermanas y pinturas

Escribe `otra=pieza | at(1,2,0)` para copiar una pieza anterior del mismo ámbito. Se copian forma, montaje, colores y repeticiones. La copia se puede editar de manera independiente. Las animaciones se asignan por nombre y no se duplican. Si las dos piezas deben variar juntas, usa un módulo o `mirror`.

`print(placa,NOCHE)` en una línea independiente equivale a `placa | print(NOCHE)`. La placa debe existir en el mismo módulo. Los errores sintácticos de varias piezas se señalan en una misma respuesta con el número de línea original.

`styles({paints:true}).paints` devuelve 20 colores con nombre. En el taller se pueden usar `paint(brass)`, `paint(steel,trim)` o `colors(ivory,wood,copper)`. También se puede pedir el color de otra paleta, por ejemplo `paint(works,shadow)`. Se guardan en la receta como valores hexadecimales. Son muestras de color, sin sombreadores ni archivos externos. Para letreros en mayúsculas `print(NIGHT_7)` equivale a `print(sign,NIGHT_7)`.

Desde **AI → Objeto → Descargar GLB** se exporta la versión seleccionada. El botón **GLB** del taller vuelve a construir la receta actual en la postura de reposo y añade su clip. Ambos usan el mismo escritor de GLB que Node. El resaltado de selección y la pose del visor se quedan fuera del archivo.

### Montaje en un eje

En un programa o en una edición por nombre se admiten `box(lado)`, `sphere(diámetro)`, `cylinder(diámetro,altura)`, `ring(diámetro,profundidad)` y `rotate(grados,eje)`. Las formas de tres dimensiones y `rotate(x,y,z)` siguen disponibles.

```text
rim=ring(1.2,.24) | at(-1.5,2.4,.9) | spin(5s,z)
tabs=box(.06,.31,.16) | around(rim,7,z) | paint(trim) | spin(5s,z)
```

`around(pieza,cantidad,eje)` sustituye la colocación anterior por un montaje en el borde, con `attach.surface` y un reparto `radial` sobre la pieza indicada. Usa la cara superior para X o Z, y la frontal para Y. Cada copia consulta los triángulos de su punto de contacto. Un `gap(.03)` posterior añade holgura. Si ya había holgura sobre el mismo soporte se conserva. Al girar las copias con `spin` sobre ese eje, el centro se toma del soporte, incluso con un número impar de copias. Un soporte que gira en el sitio puede compartir ese pivote. Para conservar una posición absoluta usa `at(x,y,z) | radial(cantidad,eje,pivote)`.

### Biblioteca de motivos

`styles()` devuelve el índice pequeño de `styles.json`. Usa `styles({style:'deco'})` para una paleta y `renderCatalog({style:'deco'})` para ver sus piezas. Puedes combinar las cuatro familias libremente.

| Estilo | Componentes |
| --- | --- |
| `deco` | `fanlight`, `sunburst`, `fluting`, `crown` |
| `works` | `porthole`, `radiator`, `cageLight`, `hazard` |
| `aether` | `crystal`, `plume`, `aureole`, `lotus` |
| `arcade` | `crt`, `equalizer`, `lightbar`, `keypad` |

En el taller usa `style(deco)` en una línea o `escudo | style(works)` para una pieza compuesta. En JSON, `style` se admite en la receta y en piezas con `use`. La paleta explícita tiene prioridad en cada nivel. La acción `edit` con `{style:'deco'}` o `{part:'escudo',style:'works'}` sustituye la paleta del nivel seleccionado. `{palette:{accent:'#e88343'}}` ajusta solo un tono. En el editor, **Piezas base** permite filtrar por colección y probar colores antes de aceptar.

## Flujo recomendado para un modelo pequeño

1. Lee `capabilities()` una vez en el controlador. Selecciona localmente una familia, dos ejemplos y los componentes relevantes. El catálogo completo y las mallas consumen demasiados tokens para una conversación.
2. Pide una silueta y unas pocas piezas con nombres estables. El objeto puede empezar con `{ "template": "camera" }` o desde volúmenes libres con `name` y `parts`. Para el taller de creación original de Flash, la herramienta MCP solo ofrece piezas, módulos y operaciones de construcción.
3. Ejecuta `inspect` antes de enviar nada al editor. Si hay problemas, entrega al modelo la entrada de `issues` y la fila afectada del diseño normalizado. Aplica la respuesta con `revise`. La reparación automática tiene tolerancias independientes.
4. Si el modelo acepta imágenes, pide una vista pequeña y contrástala con la referencia que conserva Scene Reactor. La máscara permite recortar la proyección de una pieza concreta. Un modelo de texto también puede usar la cobertura numérica de cada pieza.
5. Usa `exportGLB` para entregar el resultado a un visor o a Blender. Si el controlador hace sus propios cálculos de geometría, usa `compile` para acceder a las mallas. Conserva los vértices fuera del contexto del modelo.

### Consultas pequeñas

Para obtener una lista de identificadores, llama a `capabilities({compact:true})`. El índice compacto actual ocupa unos 3 kB en JSON sin sangría. Si solo necesitas motivos decorativos, `styles()` cabe en menos de 300 caracteres. `capabilities({compact:true,workshop:true})` añade la sintaxis del taller y dos recetas breves. El ahorro se refiere al catálogo. Mide los tokens del encargo completo con tu proveedor.

```js
const selected = capabilities({
  compact: true, family: 'vehicles',
  components: ['wheel'], shapes: ['box', 'lathe']
});
const wheel = selected.components[0];
console.log(wheel.pinBounds.find(pin => pin.pin === 'hub'));
const motor = capabilities({ compact: true, template: 'windmill', components: [] });
console.log(motor.templates[0].anchors);

const focus = inspect(design, { compact: true, parts: ['rueda'], limit: 3 });
const fix = focus.issues.find(i => i.code === 'MOUNT_GAP');
if (fix?.patch) console.log(revise(design, [fix.patch]).design);
```

En modo compacto, `family` añade los dos ejemplos de la familia, `template` los parámetros y anclajes del modelo, `components` las medidas y anclajes de las piezas indicadas, y `shapes` los límites específicos de esas formas. Un componente declara `pinBounds` en su marco local sin escalar, centrado en el origen. Las caras se obtienen sumando al centro la mitad de la dimensión en el sentido de la normal. El compilador resuelve las transformaciones y el punto de contacto de cada montaje.

En `inspect`, `compact:true` omite el plano completo y devuelve hasta ocho incidencias. Puedes cambiar el máximo con `limit` entre 1 y 96. `issueCount` indica cuántas hay antes del recorte. `parts` filtra por nombres raíz y entrega en `focus` las filas de la receta, sus rutas originales y sus medidas. Un cambio con `revise` es una edición libre que puede modificar el encuadre del objeto. Para ajustar el contacto conservando las posiciones de las piezas ajenas, usa `repair`.

### Mostrar las piezas al modelo

Las láminas del ZIP contienen hasta 20 entradas por página. Incluyen `catalog-shapes.png`, `catalog-shapes-2.png`, `catalog-components-1.png`, `catalog-components-2.png`, `catalog-components-3.png` y `catalog-templates.png`. El mapa `catalog-images.json` asocia cada número al ID exacto, con sus mayúsculas y minúsculas. Cada miniatura se encuadra por separado. Consulta las medidas para conocer la escala.

También puedes preparar una lámina corta con las candidatas que ya haya seleccionado el controlador. Las categorías aparecen en el orden formas, componentes y plantillas. Dentro de cada categoría se conserva el orden de entrada. Hay un máximo de 20 miniaturas por imagen. Con `start:21` la numeración empieza en 21, útil al mostrar varias páginas juntas. El último número debe ser 99 o inferior.

```js
const sheet = renderCatalog({ shapes:['lathe','tube'], components:['wheel','dialGauge'] });
const png = Buffer.from(sheet.data,'base64');
const chosen = sheet.items.find(item => item.number === 4);
console.log(chosen.id); // dialGauge
const lathe = capabilities({compact:true,shapes:['lathe']}).shapeExamples.lathe;
console.log(compile(lathe).triangles);
```

Envía el PNG como imagen al modelo si admite visión. El controlador resuelve el número devuelto con `items`, sin introducir el texto Base64 en el prompt. La numeración pertenece a cada lámina. Los IDs son los que se conservan al montar las piezas. Cada una de las veinte formas tiene una receta editable mínima en `shapeExamples`. En el catálogo compacto solo se incluyen las recetas de las formas solicitadas.

## Contrato JSON

Las operaciones son síncronas. La entrada se trata como datos, sin resolver rutas, cargar imágenes, ejecutar instrucciones ni evaluar expresiones del modelo. El esquema de receta es cerrado. Las referencias usan identificadores del catálogo o del diseño. El resultado habitual tiene `format: "retrovisor-object-result"`, `version: 1`, `operation`, `ok` e `issues`. Un diseño inválido da `ok: false`. Los avisos geométricos y de estilo admiten `ok: true`.

| Operación | Resultado |
| --- | --- |
| `capabilities({schema:true})` | `retrovisor-capabilities` v1, ejes, límites, formas, paleta, caras, componentes, familias y ejemplos. La opción añade el esquema JSON de receta expandida. |
| `compile(design)` | Receta expandida editable, piezas, mallas locales trianguladas, transformaciones, materiales, medidas, pivotes y cámaras. |
| `inspect(design)` | Medidas, montaje resuelto y problemas. Omite las matrices de vértices y las imágenes. |
| `repair(design, options)` | Nueva receta, cambios con valores anteriores y nuevos, medidas y problemas pendientes en `pending`. El original se conserva. |
| `revise(design, patch)` | Aplica de 1 a 48 operaciones JSON Patch `add`, `replace` o `remove` sobre una copia. Valida el conjunto completo antes de devolverlo. |
| `decorate(design, options)` | Copia con impresiones PSX locales en cajas reconocidas, lista de cambios y medidas. Opciones `parts` y `seed`. |
| `renderCatalog(options)` | Una lámina PNG en base64 y los identificadores, números y límites de las miniaturas. |
| `matchReference(design, options)` | Compara rectángulos de piezas en una o varias referencias y propone un parche opcional. |
| `renderViews(design, options)` | PNG calculados en CPU con máscara opcional y visibilidad por pieza. |
| `sampleMotion(design, options)` | Matrices de las piezas móviles evaluadas en los instantes indicados. |

Una plantilla admite `template`, `parameters`, `palette`, filas de sustitución completas por nombre en `parts` y `modules`, y una lista de nombres en `remove`. Por ejemplo, `{ "template":"windmill", "parameters":{"blades":"6","shaft":"left"} }`. Las opciones de cada plantilla y los nombres que se pueden cambiar figuran en `templates`. Compila primero para obtener la receta expandida. Todas las rutas de diagnóstico y revisión apuntan a esa receta. La opción `schema` describe el formato expandido.

En una receta libre, cada pieza lleva `name` y una forma `shape` o un componente `use`. Elige nombres ASCII de hasta 48 caracteres, sin espacios. `modules` declara grupos reutilizables con su propia lista de piezas. En una instancia, `palette` sustituye colores por su clave. Los colores son hexadecimales o las claves `body`, `shadow`, `trim`, `accent`, `light`. Los componentes y las plantillas tienen identificadores distintos. `use:"wheel"` inserta un componente, `template:"camper"` inicia una receta completa.

### Uniones entre piezas

Coloca los extremos y deja que el compilador resuelva la longitud y la orientación. Este programa usa dos apoyos simétricos, una barra de sección circular y otra rectangular.

```text
post=cylinder(.12,1,.12) | at(-.65,.5,0) | pair()
hub=sphere(.22) | at(.1,1.45,.05)
bar=rod(post@1,tip,hub,center,.08) | paint(#C1CEDD)
brace=beam(post@2,tip,hub,center,.07) | paint(#536497)
fin=bevel(.14,.37,.09) | around(hub,5,z) | paint(#FFC144)
```

- `rod(a,b,.05)` conecta centros. `beam(a,center,b,base,.06)` llega hasta la base local de B. `tip` sigue el extremo superior local, incluso tras girar la pieza. En los extremos con nombre se admiten también las seis caras. Los componentes de varias mallas admiten centro y caras.
- En la receta JSON, un extremo puede ser `{"to":"post","copy":2,"face":"tip"}`. El número empieza en 1. Al omitir la copia se busca el par más cercano de extremos distintos. En caso de empate se respeta el orden de las copias. La longitud mínima es 0,01.
- `brazo | fold(4,z,pin,-30)` gira el lado libre de una varilla o viga y vuelve en cuatro segundos. Se admite un solo `fold` sobre una receta estática. Los extremos de la barra deben ser piezas con nombre y el pivote debe ser el centro de un apoyo individual. Se siguen las uniones y anclajes declarados hasta ocho nombres raíz y 32 mallas. Se excluyen los circuitos cerrados y el lado más bajo de ese conjunto. El taller permite de 0,25 a 60 segundos y hasta 120° en cada sentido. La revisión guiada usa un intervalo menor. Comprueba la trayectoria en el visor, ya que el giro no simula colisiones.
- `brazo | hinge(3s,z,pin,-40)` | carry(tapa,asa)` mueve tres piezas juntas. `pin` debe ser una pieza fija. Coloca `carry` justo después de `hinge`, `swing` o `spin` con un pivote explícito. Puedes mover hasta ocho nombres raíz en total, incluidas otras animaciones. Se guardan como movimientos sincronizados con el mismo pivote.
- Cambiar los apoyos recalcula los enlaces al compilar. Para el movimiento durante una animación usa pivotes y seguidores. En el editor de IA, la revisión abreviada `fin | around(hub)` cambia el centro de una serie simple ya existente. El programa que recibe Node conserva la forma completa `around(hub,5,z)`.

### Piezas para rasgos y detalles

Un programa de ejemplo se puede pasar a `compile` junto con `name` en la entrada `{name,program}`.

```text
shell=profile(1,.9,.8,.55,1,.65) | paint(#F4DEAA)
eye=spot(shell,-.32,.08,.19,.23) | pair() | paint(#242537)
light=spot(eye,.2,.3,.05,.05) | pair() | paint(#F2F1CC)
mouth=stroke(shell,.03,-.27,-.23,0,-.35,.27,-.2) | paint(#632E3F)
```

- `profile(w,h,d,r0,r1,r2,...)` convierte de 3 a 12 radios relativos en secciones de revolución de altura uniforme. Los extremos de radio positivo se cierran con tapas planas. Añade `| open(top)`, `| open(bottom)` o `| open(both)` para dejarlos abiertos. La forma explícita `lathe` conserva los bordes abiertos salvo que uses `| cap(top)`, `| cap(bottom)` o `| cap(both)`. En JSON se guardan como `capTop` y `capBottom`. Los polos de radio cero ya están cerrados. `curve(diametro,x,y,z,x,y,z,...)` forma un tubo macizo de grosor constante. `move(dx,dy,dz)` desplaza todo el recorrido de `curve`, `sweep` y `tube` sin cambiar el diámetro. En `rod` y `beam` desplaza ambos extremos absolutos. Para una conexión entre piezas, mueve las piezas de apoyo.
- `spot` centra un óvalo sobre la malla. `mark(parent,u,v)` hace lo mismo con otra forma. La proyección se hace en el plano XY desde +Z. Un punto fuera de la superficie falla con una ruta concreta. `pair()` refleja sobre el centro del soporte. En un montaje centrado por defecto sobre la cara frontal, trasera, superior o inferior, ambas piezas se distribuyen en las dos mitades si caben. Un desplazamiento o una alineación explícitos tienen prioridad. Al montar una pieza en un par reflejado, toma la primera copia y refleja el resultado.
- `stroke(parent,width,u,v,u,v,...)` admite de 2 a 12 puntos entre −1 y 1. Se proyecta sobre triángulos reales y se subdivide al seguir una curva. En la receta JSON se guarda como `{name,shape:"stroke",on,width,points}`.
- `tip(parent)` y `tip(parent,bottom)` centran una pieza en el extremo local superior o inferior de una sola malla. Es útil para una varilla inclinada. Las bandas también admiten `bevel`. Si el soporte tiene una sola malla por copia, `band` crea una franja por cada copia, adaptada a su orientación.
- El taller calcula un bucle común para periodos compatibles de hasta 60 s con un máximo de 8 ciclos por movimiento. Dos giros de 5 y 8 segundos coinciden en un clip de 40 segundos.

### Instrucciones cortas para el taller

El mismo punto de entrada acepta `{name,program}`. El campo `program` usa una gramática cerrada. Es una secuencia de hasta 192 instrucciones de 512 caracteres cada una y 16 000 en total. Ninguna instrucción admite JavaScript, archivos, peticiones de red ni evaluación de expresiones. Una vez compilada puedes guardar la receta expandida en `design`.

```js
const rack = {
  name: 'Revistas',
  program: [
    'rack=box(2.15,1.52,.25) | paint(#372523)',
    'books=box(.3,.4,.06) | front(rack) | grid(6,3,xy,.34,.45) | colors(#ad3049,#2786af,trim,#2f604d,accent) | print(cover)'
  ].join('\n')
};
const rackResult = compile(rack);
console.log(rackResult.pieceCount); // 19
```

El soporte y las dieciocho portadas usan dos instrucciones. Las portadas varían de color y dibujo de forma determinista. Otras operaciones útiles son `print(sign,PRENSA)`, `mosaic(0110,1001,0110)` y `hinge(3s,x,edge_back,-70)`. Los nombres de piezas y parámetros se obtienen del catálogo.

### Coordenadas y geometría

- Sistema diestro. X a la derecha, Y arriba, +Z al frente. Una unidad de escena se interpreta como un metro en el intercambio. El modelo puede usar escala artística. `size` da las dimensiones completas antes de girar. En las recetas `rotation` usa XYZ en grados.
- `origin` fija el punto de autor que se resta para colocar el objeto en el editor. Si falta, se usa el centro XZ de la base y la cota más baja en Y. La reparación conserva ese punto para evitar que una corrección local desplace las piezas intactas.
- `layout[].center` y `size` usan coordenadas de autor redondeadas. `worldCenter`, `centers`, los pivotes y los límites globales están en coordenadas del objeto ya apoyado. Se conserva `attach` y el desplazamiento `offset` de la receta original.
- Cada `pieces[]` tiene `id`, `part`, `path`, índice de copia desde 1, `material`, `color`, `triangles`, `mesh`, `localBounds`, `bounds` y `transform`. Los índices de `mesh.triangles` empiezan en 0. `mesh.vertices` son coordenadas locales. Colores de material en sRGB hexadecimal, multiplicadores `mesh.colors` en RGB lineal. `mesh.uv` y `mesh.normals` usan el mismo índice.
- Aplica `transform.matrix` una sola vez. Es una matriz 4 × 4 por columnas. La traslación está en las posiciones 12, 13 y 14. Los campos alternativos son `position`, `quaternion` en orden XYZW, `rotation` en radianes XYZ y `scale`. Los límites se calculan sobre los vértices de la malla.
- Para un destino Z arriba, una rotación propia de +90° alrededor de X transforma un punto de Retrovisor en `[x,-z,y]`. Aplica el cambio de base también a los pivotes y ejes. Si se convierten los vértices locales, hay que conjugar las matrices. Evita aplicar la conversión dos veces al importar un GLB.
- `joints[]` incluye el grupo exacto de IDs, pivote, eje, sentido, rango, recorrido, periodo y ciclos. `spin` gira una vuelta, `hinge` va del reposo al ángulo indicado y vuelve, `swing` oscila en ambos sentidos, `lift` traslada y `orbit` desplaza el centro en órbita sin girar la pieza. Usa `independent:true` para pivotes separados por copia. La rotación de un grupo se aplica alrededor de su pivote en coordenadas globales. Con `pivotFace:"back"` gira sobre el centro de la cara trasera del pivote. Para una sola malla se usa la cara local, incluso inclinada. Para un conjunto se usa la caja global.

### Construcción con pocas instrucciones

| Objetivo | Campos |
| --- | --- |
| Unión lateral | `attach:{to:"body",face:"right",self:"left"}`. El soporte debe aparecer antes en el mismo ámbito. `self` orienta una cara local hacia el soporte. Sin `self`, se conserva la rotación manual. |
| Montaje preciso | `at` pasa a ser un desplazamiento relativo. `align` va de −1 a 1 en los ejes de la cara. `copy` elige la copia y `pin` el componente interior. `surface:true` busca la intersección real. `gap` positivo declara una separación intencionada. |
| Simetría y series | `mirror:"x"` y `mirrorAbout:"body"`. Para una fila centrada, `repeat:{count:5,step:[0,0,1.3],centered:true}`. Para un abanico, `radial:{count:6,axis:"z",pivot:"hub"}`. |
| Cuadrícula | `repeat:{count:6,step:[0.34,0,0],rows:3,rowStep:[0,0.45,0],centered:true}`. Añade `colors:["accent","light","trim"]` a la pieza para alternar los colores. |
| Bisel | `shape:"bevel",chamfer:0.12` expresa el bisel como fracción de la menor dimensión. Rango de 0,001 a 0,49. |
| Secciones y huecos | `lathe` gira pares [radio,altura] normalizados. `loft` enlaza secciones variables. `extrude` admite contornos y agujeros, `solid` combina cajas. `sweep` forma curvas de diámetro variable. `tube` añade una pared interior mediante `wall`. |
| Pintura envolvente | `{name:"banda",shape:"band",on:"cuerpo",range:[0.3,0.5],color:"accent"}`. Las dos alturas son fracciones de la Y local. La banda sigue las secciones reales, con espesor exterior `thickness`. Evita los extremos de radio cero. |

### Acabados del taller

El programa editable conserva la posición de las piezas ajustadas. Si una corrección cambia el contorno, `origin(x,y,z)` mantiene el centro de la base original en las coordenadas del autor. Borrar esa línea vuelve a centrar el montaje. El origen fijo solo se añade a la copia local. La respuesta del modelo se guarda aparte.

En un diseño por piezas, `finish` elige el acabado del conjunto. En el programa de texto se escribe una sola vez, en su propia línea. `finish(ps2)` utiliza pigmentos de mayor densidad y muestreo lineal en los mapas generados. `finish(psx)` añade sombras de contacto y luces pintadas, `finish(story)` acentúa los tonos cálidos y las sombras violetas, `finish(worn)` desgasta bordes y apaga el color. `finish(plain)` conserva colores, dibujos y rótulos explícitos, sin pintura automática.

`parts[].material` ayuda a elegir el pincel. Los valores son `paint`, `cloth`, `leather`, `fur`, `skin`, `metal`, `glass`, `wood`, `stone`, `rubber`, `leaf`, `light`, `eye`, `paper` y `plain`. Con acabado automático, el editor también usa los nombres y los colores para inferir materiales. `print` mantiene prioridad. Sin acabado global, los materiales explícitos activan PSX en las piezas indicadas. Los datos antiguos sin estas indicaciones mantienen el aspecto original.

```js
import { compile, renderViews, exportGLB } from './object-api.js';

const bust = {
  name: 'Piloto del tranvía',
  program: [
    'finish(psx)',
    'coat=form(.82,.7,.57,.93,.58,.04,.32) | paint(#228288) | material(cloth)',
    'trim=band(coat,.77,.83) | paint(#F9B241) | material(metal)',
    'head=portrait(.48,.58,.46,.54,.67,.23) | top(coat) | paint(#E9AE86) | eyes(#3D4567,.38,.12,.37,.31,.14) | mouth(#823D48,-.37,.4,.06,.02)',
    'hair=drape(head,.85,-.54,.52) | paint(#302033)',
    'pin=disc(coat,front,.43,.18,.09,.02) | material(metal) | paint(#FFBF51)'
  ].join('\n')
};
const result = compile(bust);
if (!result.ok) throw Error(JSON.stringify(result.issues));
const stage = renderViews(result.design, { studio: true, views: ['front','three-quarter'] });
const file = exportGLB(result.design);
```

Con el acabado del ejemplo, el busto tiene 5 piezas, 464 triángulos y 5 texturas. Cambia la línea del acabado para comparar. En la receta expandida cambia `result.design.finish` y vuelve a compilar. El navegador y Node generan las texturas a partir del mismo plano. En los acabados originales cada mapa usa una paleta local de 16 colores. Se pueden duplicar vértices en una costura UV sin modificar los triángulos espaciales. Usa siempre las UV exportadas. El GLB incluye las imágenes y sus modos de muestreo. Las texturas automáticas de PS2 se suavizan y las de PSX conservan el vecino más próximo. `studio: true` añade un fondo y una sombra en las vistas de Node. El fondo no forma parte del modelo ni de las máscaras de identificación.

| Instrucción | Qué controla |
| --- | --- |
| `form(w,h,d,base,top[,bend,boxiness])` | Cinco secciones. Anchuras de los extremos relativas al centro entre 0 y 2, inclinación entre −1 y 1, sección redonda a cuadrada entre 0 y 1. |
| `portrait(w,h,d[,jaw,cheek,boxiness])` | Ocho secciones editables, con mandíbula, mejilla y contorno entre 0 y 1. |
| `eyes(color,spread,y,w,h,tilt)` y `mouth(color,y,w,smile,opening)` | Modificadores en la línea de la cabeza. Usa coordenadas frontales normalizadas de −1 a 1. Las marcas se pintan en la superficie. |
| `drape(parent,drop,sweep[,volume,lean])` | Pelo, capucha o cubierta. Caída de 0,5 a 2, barrido e inclinación entre −1 y 1 y volumen de 0 a 1. Usa un soporte individual sin rotar. |
| `shoe(w,h,d[,rise,ankle])` | Suela y puntera hacia +Z. Altura de 0 a 1 y tobillo de 0,2 a 1. |
| `rod(a,b,startWidth,endWidth)` | Conector redondeado de grosor variable entre dos piezas. |
| `disc(parent,face,u,v,diameter,depth)` | Disco normal a la cara del soporte. Con `inset()` el centro queda en la superficie. |
| `tile(parent,face,u,v,w,h[,depth])` | Placa medida sobre el soporte. Admite un rótulo con `print`. |

Los perfiles, la base y los dibujos declarados se pueden usar en el taller y en Node. Las sugerencias de montaje del panel **AI** son un paso adicional. Para reproducir la versión elegida en otro programa descarga su JSON desde ese panel.

### Acabados para juego

`finish(ps2plus)` refina los bordes, los contornos y el sombreado pintado. `finish(ps3)` aumenta los segmentos de curvas y perfiles y añade relieve, metal y rugosidad según `material`. El compilador intenta conservar el presupuesto sin borrar piezas. Si las curvas más densas no caben, prueba una resolución inferior con el mismo acabado. El tope sigue siendo de 32 768 triángulos por objeto. Los objetivos de 12 000 y 24 000 son orientativos.

En ambos acabados, `grip=bevel(1,.6,.35) | material(rubber) | detail(grip,7,#314659)` reserva el relieve visual para el material. La propiedad JSON equivalente del motivo es `"detail":{"pattern":"grip","count":7,"ink":"#314659"}`. Son válidos `panel`, `vents`, `grip`, `wrap`, `flute`, `inlay`, `scales` y `circuit`. La repetición de 1 a 24 y la tinta son opcionales. Usa formas o perforaciones geométricas cuando el detalle deba cambiar la silueta. En `compile`, consulta los valores de superficie del material. El GLB incluye los mapas para el motor. Las vistas CPU sirven para inspeccionar el montaje y la pintura, sin simular el entorno de reflexión del visor 3D.

### Texturas PSX locales

Las cajas aceptan `print:{pattern:"sign",face:"front",text:"PRENSA",ink:"#fff0d9",accent:"#db5a31",seed:3}`. Elige una de las seis caras, `sides` para las cuatro laterales o `all`. Patrones disponibles en `capabilities().parameters.print` con rótulos, portadas, cristales, paneles, rejillas, tablones, ladrillo, azulejos, bandas, fachadas y píxeles. El texto admite hasta 20 caracteres. La tipografía local es limitada.

Para dibujar un símbolo propio usa `print:{pattern:"pixels",rows:["0110","1001","0110"],colors:["#1a2636","#f9bd56"]}`. La entrada se lee de arriba abajo. Admite de 2 a 32 filas de igual ancho, de 2 a 32 caracteres hexadecimales por fila y una paleta opcional de 2 a 16 colores.

En la salida, `materials[].texture` contiene dimensiones, paleta sRGB y filas hexadecimales **de abajo arriba**. `indexed4` usa un dígito por píxel y `indexed8` usa dos para la pintura de mayor detalle. Para leer un píxel, calcula `n = texture.format === "indexed8" ? 2 : 1` y consulta `texture.palette[parseInt(texture.rows[y].slice(x*n, x*n+n),16)]`. Las impresiones de caja reservan dos filas de color base para las caras sin imprimir. Usa `mesh.uv` y respeta `texture.filter` (`linear` o `nearest`). La imagen sustituye al color difuso y se multiplica por los colores de vértice, si existen. El importador de Blender empaqueta la textura en la escena.

`decorate(design,{seed:12})` añade una propuesta de acabado en las cajas raíz sin imprimir. Reconoce algunos nombres en español e inglés y grupos de tarjetas con varios colores. Si indicas `parts`, solo actúa en esa selección. Conserva las impresiones explícitas, la geometría y los movimientos. Para controlar el resultado de una pieza concreta, elige directamente su `print`.

### Diagnóstico y reparación

Cada problema tiene `code`, `piece`, `path`, `severity`, `measure` y `suggestion`. Algunos incluyen una operación `patch` que se puede revisar con `revise`. Para aplicar todos los cambios coherentes de un conjunto, usa `repair`. `parts` restringe los nombres autorizados para moverse. Un cero desactiva la corrección correspondiente.

| Código | Opción | Valor inicial | Efecto |
| --- | --- | ---: | --- |
| `MOUNT_GAP` | `gapTolerance` | 0.06 | Contacto lateral medido entre caras con área común. |
| `MESH_GAP` | `meshTolerance` | 0.04 | Traslación al soporte por los puntos más cercanos entre triángulos. Los grupos conectados se mueven juntos. |
| `BAND_EMBEDDED` | `bandTolerance` | 0.25 | Convierte una franja recta parcialmente enterrada en una banda que sigue el perfil. |
| `ROW_OUTSIDE` | `rowTolerance` | 4 | Centra una serie desbordada cuando se reconoce un único soporte. |
| `COPLANAR_SKIN` | `skinTolerance` | 0.005 | Separa ligeramente dos planos de pintura coincidentes para evitar parpadeos. |

En una corrección de `MESH_GAP`, `measure.together` indica qué piezas se desplazan como conjunto. Para usar `options.parts` inclúyelas todas. Solo la raíz necesita un cambio de coordenadas cuando una banda o una tapa ya la sigue. La API comprueba que las piezas dependientes se trasladan una sola vez, sin rotar ni cambiar de tamaño. Si una pieza suelta y su apoyo necesitan dos ajustes simultáneos, `measure.withSupport` indica el desplazamiento del apoyo. Se comprueban las dos tolerancias antes de aplicar el cambio.

Otras señales son `DISCONNECTED`, `COINCIDENT`, `ENCLOSED`, `SINGLE_COLOR` y `TRIANGLES_OVER_BUDGET`. Se recomienda revisar las vistas. Un contacto puntual no garantiza un buen ensamblaje artístico. La búsqueda de apoyos se limita para contener el coste y las geometrías ambiguas pueden quedar pendientes. Nunca se borran piezas ni se simplifica la malla a escondidas en esta API.

Entre los errores se encuentran `UNKNOWN_TEMPLATE`, `UNKNOWN_COMPONENT`, `UNKNOWN_PART`, `UNKNOWN_ANCHOR`, `UNKNOWN_SHAPE`, `REFERENCE_CYCLE`, `OUT_OF_RANGE`, `INVALID_PATCH` y `GEOMETRY_LIMIT`. Consulta `capabilities().limits` para los máximos. El objetivo estético de 800 triángulos es un aviso. El límite duro es de 32 768 triángulos por objeto.

### Vistas para un modelo visual

`renderViews(design,{views:["front","profile","three-quarter","back"],width:320,height:320,time:0,mask:true})` calcula imágenes ortográficas, entre 64 y 1024 píxeles por eje. `time` se expresa en segundos. `views[].data` es un PNG en base64 sin prefijo. La máscara opcional es otro PNG RGB de igual tamaño, con cada canal igual al ID numérico y fondo 0. `visibility` enlaza ese ID con el nombre de la pieza, su número de píxeles y el rectángulo inclusivo [x0,y0,x1,y1] desde arriba a la izquierda. Un rectángulo nulo significa que no aparece en esa vista. Las cámaras usan el encuadre del editor. La iluminación de CPU es aproximada.

Para revisar una zona, usa `focus:["tire__hub"]` o un nombre de pieza raíz y pide `isolate:true` si quieres ocultar el resto. Los IDs de la máscara permanecen estables. Con `isolate:false` puedes ver qué tapa la pieza. Un presupuesto de 120 millones de píxeles de cajas de triángulos por petición limita el coste de la rasterización. Ante `GEOMETRY_LIMIT`, reduce el tamaño o el número de vistas o aísla las piezas relevantes.

### Añadir una pieza señalando un píxel

Con `inspect(design,{lettering:true,compact:true})` el aviso `LETTERING_BLOCKED` indica la pieza que más letras tapa en `related`. Se miden muestras de la tinta de rótulos `sign` de una sola cara en reposo, mirando perpendicularmente a cada rótulo. El aviso aparece a partir del 20 % de muestras cubiertas. `measure` incluye el porcentaje, la cara, cuántas muestras estaban tapadas y el total. La medida ayuda a colocar carteles. No evalúa el contraste de la tipografía, otros ángulos ni el recorrido animado.

Pide `picks` con entre 1 y 16 pares [x,y] de 0 a 1 desde la esquina superior izquierda de **la vista de Retrovisor**. Utiliza el mismo encuadre que vio el modelo. `image:false` evita devolver el PNG cuando solo necesitas las medidas. El fondo da `piece:null`. Un acierto devuelve el ID de la malla, la pieza raíz, la ruta, la copia, las coordenadas del punto global y local y la normal del triángulo. El ID numérico coincide con el de la máscara.

```js
const tv = {name:'TV',parts:[{name:'body',shape:'box',size:[4,2,1]}]};
const sample = renderViews(tv, {views:['front'],picks:[[0.75,0.6]],image:false});
const hit = sample.views[0].picks[0];
if (hit.mount) {
  const logo = {name:'logo',shape:'box',size:[0.6,0.2,0.03],...hit.mount,
    color:'#293347',print:{pattern:'sign',text:'FARO'}};
  const placed = revise(tv,[
    {op:'add',path:'/origin',value:sample.origin},
    {op:'add',path:'/parts/-',value:logo}
  ]);
  console.log(placed.ok,placed.issues);
}
```

La sugerencia `mount` lleva la relación `attach` y el desplazamiento `at` para ese punto. Identifica la copia y el anclaje interior cuando es posible. Elige el eje dominante de la normal y comprueba la intersección en la malla. En superficies curvas o inclinadas, revisa el contacto de la pieza completa. Si la superficie está en movimiento o no resulta accesible en ese eje, se omite la sugerencia. Una posición en una foto externa se debe registrar primero en la vista correspondiente.

### Ajustar un objeto a una referencia

El controlador puede pedir a un modelo visual unos pocos rectángulos. Introduce una pieza conocida en `anchor` y la caja de esa pieza en cada vista. Las demás cajas se etiquetan con los nombres raíz de la receta. Los formatos admitidos son `front`, `profile` desde +X y `back`. Cada caja se escribe como [izquierda, arriba, derecha, abajo], con origen en la esquina superior izquierda de la imagen. Se pueden usar píxeles o coordenadas normalizadas coherentes dentro de cada vista.

```js
import { readFileSync } from 'node:fs';
const radio = JSON.parse(readFileSync('./examples/radio.json','utf8'));
const measured = {
  anchor:'body', tolerance:0.02,
  views:{front:{
    body:[100,100,500,300],
    speaker:[130,130,270,270],
    dial:[310,130,470,180]
  }}
};
const comparison = matchReference(radio,measured);
if (comparison.proposal) {
  const update = revise(radio,comparison.proposal.patch);
  if (update.ok) console.log(comparison.score,matchReference(update.design,measured).score);
}
```

El ejemplo usa cajas sintéticas de `radio-reference.json`. El solapamiento medio de las cajas pasa de 0,301 a casi 1. `score` es la media por pieza del área de intersección dividida por el área de unión, promediada entre sus vistas. Mide los contornos rectangulares completos y no evalúa texturas, semejanza artística ni la parte visible tras una oclusión.

`tolerance` admite valores de 0 a 0,5 y se expresa como fracción de la anchura o altura del ancla. Se admiten hasta 16 objetivos. Si varias vistas discrepan sobre un mismo eje en más del doble de la tolerancia se avisa con `REFERENCE_CONFLICT`. La vista frontal por sí sola conserva la profundidad. Las restricciones del montaje, incluidos los huecos explícitos, tienen prioridad sobre la posición aparente.

El ajuste propone cambios en `at` y `size` para volúmenes o componentes individuales alineados con los ejes. Una pieza inclinada, repetida o dependiente puede recibir solo una medición. La propuesta se comprueba compilando de nuevo. Se descarta si empeora otra medida, desplaza piezas ajenas o genera incidencias adicionales. Para aplicar cambios hay que llamar a `revise`. Úsalo con vistas casi ortogonales y contornos completos. Un recorte en perspectiva puede requerir otra referencia o corrección manual.

### Integración con Blender

El ZIP incluye `blender_example.py` y `verify_blender.py`. El primero se puede importar desde un controlador que tenga acceso a `bpy`. `import_object(result)` crea una colección, un padre y las mallas con sus materiales y UV. Devuelve el padre y un diccionario por ID estable. El padre permite colocar el conjunto en otra escena. Las piezas guardan el ID en `retrovisor_id` aunque Blender cambie el nombre visible. La conversión de coordenadas ya está aplicada.

`sampleMotion(design,{times:[0,0.5,1]})` acepta de 1 a 256 tiempos en segundos de 0 a 60. Devuelve la duración del ciclo, la lista de IDs móviles en `pieces` y, para cada instante, `frames[i].matrices` en el mismo orden. Las matrices son absolutas respecto a la raíz del objeto en reposo. Sustituyen la matriz de cada pieza móvil en ese instante. No se multiplican por la matriz de reposo. Si el diseño está quieto, las listas de matrices están vacías. La operación usa el mismo clip que el editor.

```python
from blender_example import import_object, apply_motion, run_requests
compiled, motion = run_requests([
    {"op": "compile", "design": {"template": "windmill"}, "keep": True},
    {"op": "sampleMotion", "options": {"times": [i / 24 for i in range(49)]}},
])
parent, objects = import_object(compiled)
apply_motion(objects, motion, frame_start=1, fps=24)
```

Puedes omitir `apply_motion` para animar el objeto directamente con los pivotes de `compiled["joints"]`. Los ejemplos insertan claves en los instantes pedidos. Para igualdad en cada fotograma solicita todos los instantes de la secuencia. El adaptador deja la iluminación, la cámara, la duración y la configuración de render bajo control de Blender. El ejemplo utiliza sombreado plano y materiales difusos.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python verify_blender.py
```

La prueba mide cada malla importada, contrasta sus límites con Node y comprueba la pose en cinco fotogramas. También comprueba materiales, píxeles y UV de las piezas impresas. No guarda archivos ni modifica ninguna escena abierta. Se ha probado con Blender 4.5 y 5.2 en segundo plano.

### Adaptador por línea

Arranca `node object-bridge.mjs` en el ZIP o `node scripts/object-bridge.mjs` en el repositorio. Usa UTF-8 y un mensaje JSON por línea. Cada proceso mantiene un único diseño opcional. `keep:true` lo sustituye solo tras una llamada válida que genere receta, como `compile`, `edit`, `revise`, `repair`, `saveDesign` o `decorate`. `compact:true` permite conservarlo sin devolver toda la geometría. La entrada se limita a 1 MiB por línea. Usa un proceso distinto por sesión si manejas varios diseños a la vez.

```jsonl
{"version":1,"op":"capabilities","compact":true,"options":{"family":"devices","components":["wheel"]}}
{"version":1,"op":"compile","design":{"template":"radio"},"keep":true,"compact":true}
{"version":1,"op":"revise","patch":[{"op":"replace","path":"/palette/body","value":"#155a68"}],"keep":true,"compact":true}
{"version":1,"op":"inspect","compact":true}
{"version":1,"op":"renderViews","options":{"views":["front"],"width":192}}
{"version":1,"op":"compile"}
```

Para guardar archivos, el controlador arranca `node object-bridge.mjs --output-dir ./output`. Este ejemplo de sesión acepta cada cambio solo si se valida la receta. Los mensajes de respuesta omiten el plano, las mallas y los píxeles.

```jsonl
{"version":1,"op":"compile","design":{"template":"locomotive"},"keep":true,"summary":true}
{"version":1,"op":"edit","edits":"chimenea | paint(accent)","keep":true,"summary":true}
{"version":1,"op":"saveDesign","summary":true}
{"version":1,"op":"exportGLB","summary":true}
```

En `examples/flash-lamp.json` puedes ver cómo Flash une los brazos de una lámpara con barras entre puntos. Es un montaje estático. En `examples/flash-mouse.json` puedes ver cómo centra diez pétalos sobre el corazón de la flor tras una revisión visual. Ambos programas incluyen las correcciones locales. `flash-assemblies.json` conserva por separado los encargos, las respuestas originales de estas dos pruebas y los ajustes de Retrovisor.

En `examples/flash-fox.json` y `examples/flash-explorer.json` tienes dos personajes montados con sus texturas. Abre sus GLB directamente o cambia `finish` y vuelve a exportar. En `flash-finishes.json`, cada entrada conserva el encargo, la respuesta original (`reply`), los ajustes locales y el programa editable (`source`). Puedes exportar el programa directamente con `exportGLB(entry.source)`. El verificador compara sus bytes y los de la receta JSON con el GLB incluido.

En `examples/flash-lamp-fold.json` y `examples/flash-lamp-fold.glb` está el giro generado por Flash. Lo puedes reproducir con `edit(lamp, 'arm2 | fold(4,z,joint2,-30)')`. Emplea el mismo montaje estático de 15 piezas. La edición mueve siete, mantiene quietas las otras ocho y cierra el ciclo en cuatro segundos.

El parche local de demostración `lamp-motion-patch.json` agrega un giro distinto de tres segundos a la lámpara. Lo puedes aplicar a la receta con `edit(lamp, patch.edits[0])` o pegar como JSON en el panel IA con la lámpara abierta. El resultado se incluye como `examples/lamp-motion.json` y `examples/lamp-motion.glb`. La respuesta original de Flash queda aparte.

Las demás recetas `flash-*` de la carpeta de ejemplos se obtuvieron con DeepSeek Flash en baja intensidad a partir de texto, con geometría compilada y ajustes locales de Retrovisor. Cada programa grabado incluye JSON editable, vista PNG y GLB. En `examples/flash-luna.glb` hay 58 piezas y tres pivotes sincronizados. La receta de Flash supera la referencia de 800 triángulos con 1976. Para doblar la velocidad, carga `examples/flash-luna.json` y envía `{"version":1,"op":"edit","edits":{"motion":{"seconds":8}}}` en la misma sesión con `keep` activo. Para comparar con el programa previo a los ajustes de contacto, abre `flash-programs.json`.

La prueba del trolebús usa el primer borrador para conservar las ventanillas. La del pez emplea una tolerancia de malla de 0,5. Los ejemplos verifican el flujo de producción. La fidelidad a una referencia visual debe evaluarla el controlador con su propio modelo y sus imágenes.
