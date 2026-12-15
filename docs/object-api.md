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

## De la respuesta de texto a Blender

En el ZIP encontrarás `agent.txt`, una guía breve para dar al modelo junto con el encargo. Incluye los 16 motivos y un ejemplo. Pide solo líneas del taller. El controlador puede pasar el texto por la entrada estándar de `node quickstart.mjs --stdin ./output`. Recibe una línea JSON con estadísticas, el GLB, la receta y tres imágenes mediante rutas locales. El código de salida es 1 si el diseño falla. El proceso no llama a ningún proveedor.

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

El GLB incluye el clip de movimiento y los atlas PNG con muestreo de vecino más próximo. `exportGLB(design,{animation:false})` conserva los pivotes sin el clip. En Blender se importan como controles de objetos rígidos. Para deformaciones de piel se necesita un esqueleto aparte. Los fotogramas clave usan los mismos 32 intervalos por ciclo que el editor. Entre claves puede haber diferencias de interpolación entre el giro del padre en GLB y las pistas de cada pieza del editor. Conserva el JSON de receta para continuar editando módulos y relaciones.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python verify_glb.py
```

El verificador abre siete GLB, comprueba los pivotes, el recuento de triángulos, las texturas y los límites, y contrasta 33 poses de cada ejemplo animado con `sampleMotion`.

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

El ZIP contiene las láminas numeradas `catalog-shapes.png`, `catalog-components-1.png`, `catalog-components-2.png`, `catalog-components-3.png` y `catalog-templates.png`. El mapa `catalog-images.json` asocia cada número al ID exacto, con sus mayúsculas y minúsculas. Cada miniatura se encuadra por separado. Consulta las medidas para conocer la escala.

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

### Texturas PSX locales

Las cajas aceptan `print:{pattern:"sign",face:"front",text:"PRENSA",ink:"#fff0d9",accent:"#db5a31",seed:3}`. Elige una de las seis caras, `sides` para las cuatro laterales o `all`. Patrones disponibles en `capabilities().parameters.print` con rótulos, portadas, cristales, paneles, rejillas, tablones, ladrillo, azulejos, bandas, fachadas y píxeles. El texto admite hasta 20 caracteres. La tipografía local es limitada.

Para dibujar un símbolo propio usa `print:{pattern:"pixels",rows:["0110","1001","0110"],colors:["#1a2636","#f9bd56"]}`. La entrada se lee de arriba abajo. Admite de 2 a 32 filas de igual ancho, de 2 a 32 caracteres hexadecimales por fila y una paleta opcional de 2 a 16 colores.

En la salida, `materials[].texture` contiene una imagen `indexed4` con dimensiones, paleta sRGB de 16 colores y filas **de abajo arriba**. Incluye dos filas de color base para las caras sin imprimir. Muestra cada píxel con el filtro de vecino más próximo usando `mesh.uv`. La imagen sustituye al color difuso y se multiplica por los colores de vértice, si existen. El importador de Blender empaqueta la textura en la escena.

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

Las recetas `flash-*` de la carpeta de ejemplos se obtuvieron con DeepSeek Flash en baja intensidad a partir de texto, con geometría compilada y ajustes locales de Retrovisor. Cada programa grabado incluye JSON editable, vista PNG y GLB. En `examples/flash-luna.glb` hay 58 piezas y tres pivotes sincronizados. La receta de Flash supera la referencia de 800 triángulos con 1976. Para doblar la velocidad, carga `examples/flash-luna.json` y envía `{"version":1,"op":"edit","edits":{"motion":{"seconds":8}}}` en la misma sesión con `keep` activo. Para comparar con el programa previo a los ajustes de contacto, abre `flash-programs.json`.

La prueba del trolebús usa el primer borrador para conservar las ventanillas. La del pez emplea una tolerancia de malla de 0,5. Los ejemplos verifican el flujo de producción. La fidelidad a una referencia visual debe evaluarla el controlador con su propio modelo y sus imágenes.
