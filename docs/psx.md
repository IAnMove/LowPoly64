# Calles PSX con pocas instrucciones

Arranca `npm run agent:dev` y abre la URL que imprime Vite. Con **AI → DeepSeek Flash → Calle PSX** se selecciona **Nueva escena PSX · ahorro** y aparece un encargo editable. **Crear escena** utiliza la sesión de OpenCode Go. Al terminar, **Modificar la escena actual** permite hacer retoques con las herramientas generales. **Ctrl+Z** revierte toda la generación.

El modo de ahorro está orientado a dioramas urbanos y objetos construidos con formas básicas. Para modelado libre, animaciones o revisiones visuales iterativas, elige el flujo de creación o edición correspondiente. Un plano compacto puede colocar mal un rótulo, dejar huecos o cortar un edificio con el encuadre. La revisión local cuenta avisos y visibilidad, sin garantizar la calidad artística.

## Una calle con una frase

> Una calle de Hong Kong de noche con lluvia y un deportivo plateado.

En un editor vacío, DeepSeek V4.1 Flash eligió un barrio de hoteles, cuatro anuncios bilingües, el modelo y el color del coche, neón rosa y tráfico ligero. Envió [este plano](../src/data/psx/street.json) en una llamada a `compose_psx`. Retrovisor calculó la distribución, montó los vehículos, pintó las superficies y colocó la cámara. La lluvia se sugiere mediante el pavimento mojado y los reflejos.

El ensayo por MCP con la variante `low` duró unos 24 segundos con apertura y exportación incluidas. Se obtuvieron 23 grupos, 511 mallas y 7.316 triángulos. OpenCode registró 1.452 tokens de entrada, 4.736 de lectura de caché, 30 de razonamiento y 195 de salida, con un total de 6.413. La cifra corresponde a esa ejecución. El precio y la cuota dependen del proveedor. En el panel de AI, despliega el total de tokens para ver el desglose de cada generación cuando OpenCode lo comunique.

Prueba a escribir «Una avenida de recreativos en Osaka al atardecer, con un taxi rojo» o «Un barrio de oficinas desierto por la mañana, sin coches y con suelo seco». Para experimentar con el plano de una calle ya creada, abre **Variar la calle · 0 tokens**, elige los cambios y pulsa **Crear variante local**. Se conservan los rótulos y se recalcula la calle completa con otra semilla. Guarda primero los retoques manuales que quieras mantener. **Ctrl+Z** recupera la versión anterior.

## Probar sin consumir cuota

Añade uno de estos parámetros a la URL de tu editor local. Las demos cargan piezas 3D editables que se pueden orbitar, guardar y exportar.

| Enlace con el puerto predeterminado | Autor y propósito |
| --- | --- |
| [Hong Kong · Flash](http://127.0.0.1:5176/?studio=ai&demo=flash-street) | Plano real de la frase anterior y controles para crear variantes locales. |
| [Distrito de neón](http://127.0.0.1:5176/?studio=ai&demo=neon) | Escena de referencia creada en código para explorar la estética. |
| [Flash con herramientas de escena](http://127.0.0.1:5176/?studio=ai&demo=flash-psx) | Composición y modelos a partir de las piezas que pidió Flash. |
| [Flash en modo ahorro](http://127.0.0.1:5176/?studio=ai&demo=flash-compact) | Plano que pidió Flash con el taxi y los comercios montados por Retrovisor. |

Para texturizar sin IA, selecciona una pieza en **Escena 3D**, despliega **Texturas PSX** en sus propiedades, elige el patrón y el tinte y pulsa **Aplicar**. Comprueba el número de piezas antes de aplicar a un grupo. El patrón **Símbolo SVG** admite un trazado relleno dentro de un cuadrado de 32 unidades. El patrón **Neón** admite hasta 16 caracteres.

## Qué hace el motor

Retrovisor pinta ventanas, marcos, rótulos, lamas, juntas y reflejos en mapas pequeños. Añade grano determinista, tramado y cuantización a 5 bits por canal de color. Usa filtrado de vecino más cercano de forma predeterminada. Las cajas de fachadas tienen paneles UV distintos para frentes, laterales y cubiertas. Las formas restantes usan sus UV originales. Los mejores resultados se obtienen con cajas proporcionadas a la superficie. La carretera discurre en Z y lleva tres carriles.

El mapa queda en el material. Guardar la escena conserva el PNG y las coordenadas UV. El GLB incorpora imágenes y materiales. La niebla y el cielo del visor no forman parte del mapa. Los reflejos del asfalto y los halos están pintados y no reaccionan al movimiento. El filtro **PSX** del visor es opcional.

## Dos maneras de dar instrucciones por MCP

### Perfil de escena

Con `/mcp?profile=scene`, usa `texture` por grupo o pieza en `place_parts`. También se admite en `update_object_appearance`, que recibe el ID de la pieza o del grupo existente. La opción `none` retira el mapa.

```json
{
  "name": "Hotel",
  "parts": [
    {"shape":"box","at":[0,8,0],"size":[8,16,6],"color":"#806c86","texture":"facade"},
    {"shape":"box","at":[0,4,3.11],"size":[5,1,0.2],"color":"#ff2366","texture":"neon:HOTEL"},
    {"shape":"box","at":[0,6,3.11],"size":[2,2,0.2],"color":"#326bd1","texture":"svg:M16 1L31 30H1Z"}
  ]
}
```

Los nombres disponibles son `facade`, `tower`, `shop`, `road`, `glass`, `brick`, `concrete`, `metal`, `wood`, `tile`, `glow`, `neon:TEXTO`, `svg:TRAZADO` y `none`. En el trazado usa comandos absolutos M, L, H, V, Q, C y Z, con hasta 160 caracteres. Se dibuja un único relleno local. No se evalúan documentos SVG, URLs ni código.

### Perfil compacto

Con `/mcp?profile=psx`, la única herramienta es `compose_psx`. Para una calle completa basta un único objeto como este.

```json
{"street":{"style":"arcade","signs":["光|LIGHT","TURBO"],"hero":"taxi","traffic":"busy","wet":true},"light":"dusk"}
```

`style` elige entre `market`, `arcade`, `hotel`, `office` y `garage`. Los primeros dos anuncios son los más cercanos. Cada uno admite un título y un subtítulo separados por `|`, de hasta 16 caracteres por línea. `hero` admite `coupe`, `taxi`, `bus` o `none`. `paint` tiñe el coche y `accent` el neón. `traffic` controla los vehículos secundarios con `light`, `busy` o `empty`. Puedes fijar una semilla entera en `seed` para repetir la distribución.

Para controlar piezas concretas, usa `rows` como en [el plano de Flash por filas](psx-layout.json). Cada fila define una pieza o un conjunto con posición XYZ en la base. Y apunta hacia arriba. El último ángulo es el giro alrededor de Y en grados. El tamaño máximo por dimensión es 100. Se admiten hasta 40 filas y 480 piezas expandidas. Con `street` se admiten hasta 800 piezas en total, incluidas las filas adicionales. Las variantes locales se ofrecen para calles sin filas adicionales.

| Tipo | Fila de ejemplo |
| --- | --- |
| Superficie o forma básica | `["brick",0,0,-6,8,3,0.3,"#a45332",0]` |
| Bloque con escaparate y letrero frontal | `["block:CAFE",-9,0,0,7,18,6,"#645579",90]` |
| Calzada, con la superficie a la altura Y indicada | `["road",0,0,-12,10,50]` |
| Vehículo o farola | `["taxi",0,0,2,"#e8b800",0]` |

Los conjuntos predefinidos son `coupe`, `taxi`, `bus`, `lamp` y `block:TEXTO`. Las formas básicas son `box`, `taper`, `cylinder`, `sphere` y `cone`. Las superficies de la tabla anterior se aplican sobre cajas. Puedes añadir `camera` con seis números (posición XYZ y objetivo XYZ) y `light` con `day`, `dusk` o `night`.

## Ensayo con DeepSeek V4.1 Flash

Dos ejecuciones con el mismo texto y variante low. Solo se envió el encargo escrito. El modelo no recibió la foto ni la escena de referencia. Los resultados son una observación por modo. El tiempo incluye la preparación del ensayo y la exportación local.

> Crea desde cero una calle nocturna de Hong Kong en los años 90, al estilo de un juego de conducción PSX. Asfalto mojado, dos hileras de edificios con ventanas iluminadas, rótulos de neón y un taxi visto por detrás en primer plano. Usa las texturas PSX de Retrovisor para ahorrar geometría. Busca un encuadre a pie de calle. Máximo 12 operaciones, sin usar plantillas.

| Métrica de OpenCode o del editor | Escena | Ahorro |
| --- | ---: | ---: |
| Llamadas de Flash, incluidos reintentos | 12 | 1 |
| Tokens de salida | 4.832 | 575 |
| Tokens de razonamiento | 6.976 | 1.526 |
| Tokens de entrada sin lecturas de caché | 20.714 | 2.939 |
| Lecturas de caché en tokens | 150.528 | 4.480 |
| Tiempo total aproximado | 111 s | 23 s |
| Mallas | 50 | 49 |
| Triángulos | 1.060 | 780 |

En el primer ensayo hubo un reintento por una dimensión excesiva. El modelo hizo dos capturas y colocó más rótulos legibles. En el segundo, Flash diseñó la distribución y utilizó conjuntos de piezas del motor. El taxi quedó más detallado y los rótulos laterales menos visibles. El recuento de salida bajó un 88 %. Esto no estima el coste facturado ni la cuota descontada.

Para repetir la prueba usa el mismo texto con `npm run test:flash -- "…"` y cambia `RETROVISOR_MCP_PROFILE` entre `scene` y `psx`. Cada ejecución consume cuota. El registro queda en `artifacts/deepseek-flash`. La interfaz de Retrovisor permite elegir los modos directamente sin configurar variables.
