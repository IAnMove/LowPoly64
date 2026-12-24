# Probar DeepSeek Flash en Retrovisor

Para un personaje humano consulta [la guía de retratos y escenas para PS1 y PS2](ps2-portraits.md). Explica los parámetros de `design_actor`, los planos de cámara y cómo convertir las filas breves de **Mi clave** en argumentos para `compose_set`.

La [guía de fantasía PSX](psx-realms.md) incluye ejemplos de la entrada breve de **Mi clave** y del JSON normalizado para **compose_set**. Puedes elegir un mundo, montar una fachada con arcos, vidrieras y estantes y crear un volumen por revolución.

Para fantasía retro y escenas de barrio entra en [Escena libre y ambientes](retro-director.md#ambientes-retratos-y-escenas-de-aventura). En **AI → Ejemplos · 0 tokens → Mundos · Planos de Flash** puedes abrir un resultado real, revisar el encargo y cambiar la atmósfera sin consumir cuota. Para ver qué salió bien y qué falló, consulta [el registro de experimentos](flash-experimentos.md).

## Con tu clave en la web

En el sitio HTTPS abre **AI**. En desarrollo elige **AI → Mi clave**. [Prueba la versión estática y revisa cómo se usa la clave](agent-providers.md#deepseek-flash-con-tu-propia-clave). Cada encargo hace una llamada directa al proveedor desde el navegador. La dirección y el modelo se cambian en **Configurar API key**. Vienen puestos los de DeepSeek Flash. El modelo recibe la descripción y la guía de construcción. En este modo puedes generar un plano nuevo, corregirlo localmente y exportarlo. **Personaje** pide un montaje libre por piezas. Al pulsar **Mejorar** revisas el JPEG y el plano antes de autorizar otra llamada. **nan.builders** elige la configuración de ese proveedor. **Borrar mis claves** elimina la clave en cualquier momento. El acceso a la escena por MCP y la edición asistida de objetos existentes están en el modo local.

Puedes estudiar [la lámpara](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=lamp) y [la ratoncita](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=mouse) sin clave. La lámpara incluye el [giro de Flash](agent-providers.md#animar-una-articulación-con-flash) y la ratoncita, una revisión del agarre y de la flor. Las dos usan respuestas guardadas a partir de una imagen. En estos planos, [Unir piezas](agent-providers.md#unir-piezas-sin-llamar-al-modelo) retoca el montaje en local sin enviar la vista ni hacer una petición.

## Con la sesión local de OpenCode Go

Para calles y edificios, prueba [el modo PSX de ahorro](psx.md). El modelo entrega un plano breve y Retrovisor genera las texturas localmente.

Con OpenCode instalado y la sesión de OpenCode Go iniciada, arranca `npm run agent:dev` y abre la URL local que imprime Vite. La pestaña **AI** está al lado de **Speech & Voice**. También puedes abrirla directamente añadiendo `?studio=ai` a la URL.

1. Elige **OpenCode Go** y escribe el encargo. Los botones **Faro**, **Bosque** y **Estación** rellenan el texto para que puedas adaptarlo.
2. Usa **Nueva escena** para empezar de cero o **Modificar la escena actual** para trabajar con los objetos abiertos. Pulsa **Crear escena** o **Aplicar cambios**. También funciona Ctrl+Intro o ⌘+Intro.
3. Sigue las operaciones en el panel. **Parar** recupera la escena anterior. **Conservar lo generado** detiene a Flash y deja los cambios parciales en el editor. Al terminar, puedes pedir cambios, volver a **Escena 3D** o deshacer toda la generación con Ctrl+Z.

Cada encargo consume cuota de OpenCode Go. El servidor local inicia Flash con acceso temporal al perfil MCP de escenas de la pestaña que hizo la petición. El modelo puede consultar los objetos y pedir capturas del visor. Las credenciales de OpenCode quedan fuera del navegador. La pestaña **Chat local** conserva el acceso a Ollama y a los demás proveedores configurados.

Para probar la edición, abre el [observatorio que generó Flash](http://127.0.0.1:5176/?studio=ai&demo=observatorio). El ejemplo conserva la salida original, incluidos los desajustes del trípode. Abrirlo no consume cuota. El panel ya tiene seleccionado **Modificar la escena actual**. Prueba a pedir «Aleja la cámara para que se vean todos los pinos y cambia el cielo a azul de madrugada».

## Acabados locales

En **AI** puedes alternar entre Liso, PSX, PS2, Fábula y Pátina en un personaje u objeto por piezas. Para escenas puedes probar Natural, PSX, PS2, Anime, Cómic, Aguada y Noir. [Seis ensayos de Flash con su consumo original y sus límites](agent-providers.md#comparar-acabados-sin-gastar-tokens) permiten repetir la comparación sin enviar una petición. En la API de objetos, [las instrucciones de acabado](object-api.md#acabados-del-taller) describen formas y materiales con pocas palabras. El motor calcula y exporta las texturas.

## Objetos originales por piezas

En las pruebas por terminal puedes definir `RETROVISOR_FLASH_MAX_OBJECT_CALLS=8` junto con `RETROVISOR_MCP_PROFILE=object` para acotar un experimento de `scripts/test-flash-mcp.mjs`. Cada intento con `make_object` cuenta. Si se alcanza el límite sin insertar un objeto, el intento queda registrado como fallido. El valor cero conserva la ejecución sin ese límite opcional.

En **AI → Objeto** o `?studio=ai&style=object`, pide un objeto con una silueta, materiales y algo que se mueva. El perfil MCP `/mcp?profile=object` ofrece solo `make_object`. El modelo dispone de primitivas, componentes, barridos, perfiles, huecos, repeticiones, uniones y módulos locales. Este perfil excluye los atajos `build(...)` de modelos completos.

Si el taller devuelve `fix.program` en la respuesta o en un aviso, el modelo puede enviar `{"draft":"0123456789ab","apply":true}` con el identificador real. La operación usa la propuesta de ese borrador. Admite `review:true` para examinar el cambio sin insertarlo. No se puede combinar `apply` con `program` o `replace`. El panel cuenta las propuestas aceptadas por el modelo y las distingue de los ajustes automáticos de contacto al insertar. Los errores en varias líneas de montaje se devuelven juntos con sus números de línea. La validación sigue rechazando las posiciones relativas fuera de −1 a 1.

Si una pieza no encaja, el servidor conserva un borrador durante 20 minutos dentro de la sesión. Se puede corregir con un mensaje pequeño. La primera llamada del siguiente ejemplo devuelve un identificador en `data.draft`. Sustituye el identificador de la segunda por el recibido.

```jsonl
{"name":"Baliza","program":"base=cone(2,3,2) | paint(#cf3927)\nstripe=cylinder(1,.3,1) | paint(trim)","review":true}
{"draft":"0123456789ab","replace":[{"part":"stripe","text":"stripe=band(base,.45,.55) | paint(trim)"}]}
```

Si falla solo un comando de una pieza, empieza el texto de reemplazo con `|`. El taller busca una única aparición de esa operación en la línea original y mantiene la forma, el resto de operaciones y los comentarios. Si hay varias, sustituye la línea completa. `sameLines` agrupa los números de otras líneas con el mismo error. `also` muestra otros errores hasta un máximo de cuatro grupos por respuesta. Usa los nombres para evitar que un salto de línea cambie el objetivo.

```json
{"draft":"0123456789ab","replace":[{"part":"port","text":"| front(hull,0,.7)"}]}
```

Puedes copiar una pieza ya declarada con `twin=rib | at(1,2,0)`, pintar con los colores de `styles({paints:true})` o usar `print(NIGHT_7)` para un rótulo corto. Si repites exactamente la misma declaración en `replace` y `program`, se aplica una vez. Los desplazamientos y escalas sucesivos sí se acumulan.

Para repartir dientes, pétalos o aspas, escribe `hub=ring(1.2,.24) | spin(5s,z)` y en la línea siguiente `tabs=box(.06,.3,.1) | around(hub,7,z) | spin(5s,z)`. El taller mide el borde real de cada copia y conserva el eje aunque haya un número impar de piezas. Si un reparto radial se queda separado, el aviso puede incluir `fix.program`. Para probar el montaje verificado, usa `draft` y `apply:true` o reenvía el texto en `program`. La sugerencia se comprueba en memoria y requiere que el modelo la elija.

`review:true` mide el diseño. Añade `centers:true` para recibir todas las posiciones. Omite `review` en la llamada que inserta el objeto. Al insertarlo se aplican ajustes locales conservadores. `repair:false` los desactiva. `contact` permite fijar una tolerancia explícita de 0 a 0,5 unidades para huecos accidentales. Utiliza `gap` para una separación intencionada. `accept:true` acepta avisos pendientes, con la validación geométrica activa. Una inserción cierra el borrador.

Desde **Objeto** puedes comparar los planos guardados de Flash con los ajustes locales y abrir cualquiera de las versiones en el taller. La comparación y la descarga de la versión elegida en GLB no consumen cuota. LUNA (`?studio=ai&demo=flash-luna`) recupera la máquina de billetes de 58 piezas, las 16 posiciones ajustadas y tres grupos móviles sincronizados. El trolebús recupera las ventanillas del primer borrador. El pez usa una tolerancia de 0,5 unidades. Los programas proceden de encargos de texto en un editor vacío con Flash en intensidad baja. Las cifras de consumo de la pestaña incluyen las consultas intermedias, el razonamiento y la lectura de caché.

Para ver el quiosco en el editor, abre `?studio=ai&demo=flash-quiosco&detail=psx`. Cambia entre el original, los ajustes del montaje y el acabado PSX. Flash escribió el texto PRENSA, las 44 piezas y el movimiento de la visera. Al insertar el objeto, Retrovisor ajustó 15 piezas. El acabado opcional generó otras 23 impresiones mediante reglas locales. Las portadas y cristales se pueden retocar en la receta. Los ejemplos guardados no consultan al proveedor.

El primer intento con el mismo encargo dejó el rótulo en blanco y la visera inmóvil. Tras añadir impresión, pivotes por cara y avisos de elementos solicitados, la segunda ejecución usó 4 llamadas a `make_object`, 4 590 tokens de salida y 61 445 en total, incluidas 38 912 lecturas de caché. Los totales son los que registró OpenCode. El precio depende del proveedor. Para ahorrar contexto, conserva el borrador y corrige solo las líneas afectadas.

Para integrar referencias visuales y controlar las consultas desde otro proceso, consulta la [API de objetos para Node y Blender](object-api.md). El kit local permite probar las instrucciones de los cuatro ejemplos y compararlas con las recetas ya ajustadas. En estas pruebas Flash recibió el encargo por texto. El modelo visual y las referencias se gestionan desde el controlador externo.

## Prueba autónoma en un editor vacío

Para comparar rondas con el perfil `set`, sigue [el método de prueba y comprobación de Flash](flash-experimentos.md). Incluye las sesiones que fallaron, sus correcciones y el análisis local de los GLB.

Instala las dependencias del proyecto y Chromium para Playwright. Necesitas OpenCode con una sesión de OpenCode Go que tenga acceso a `opencode-go/deepseek-v4.1-flash`. La prueba consume cuota de esa cuenta. En Windows se busca el ejecutable de la instalación global de npm. Si usas otra instalación, define `OPENCODE_BIN` con la ruta del ejecutable. Puedes indicar el Chromium instalado con `PLAYWRIGHT_EXECUTABLE_PATH`.

```powershell
npm.cmd run test:flash
```

Por defecto el encargo es crear un campamento en un bosque al anochecer con estética N64, sin plantillas. Para cambiar el encargo, escribe el texto después de `--`.

```powershell
npm.cmd run test:flash -- "Crea desde cero una escena original en Retrovisor por MCP. Elige el tema y deja la escena en el editor."
```

El ensayo abre un Chromium aislado con una escena vacía, configura un servidor MCP temporal en la interfaz local y ejecuta OpenCode en una carpeta vacía con permisos para las herramientas de Retrovisor. El modelo recibe el encargo, el catálogo MCP y los resultados de sus llamadas. El cliente aplica sus instrucciones habituales. El script no proporciona un plano ni corrige los argumentos. Si falla el proveedor, nunca cambia de modelo.

Cada ejecución crea una carpeta en `artifacts/deepseek-flash`. El navegador se cierra al terminar. Encontrarás el registro en `run.json`, la captura en `viewport.png`, la escena editable en `scene.json` y la exportación en `scene.glb` si hay geometría. Una interrupción puede dejar un resultado parcial. Comprueba los campos `timeout`, `error` y `stats` antes de evaluar el resultado. Los eventos de OpenCode reflejan las decisiones del modelo y `calls` recoge las operaciones internas validadas por el editor.

Para construir el visor sin conexión y el ZIP desde la carpeta de una ejecución con geometría, sustituye la ruta por la que imprime el ensayo.

```powershell
node scripts/package-flash-mcp.mjs artifacts/deepseek-flash/ID
```

## Perfil de escenas para cualquier cliente MCP

Al conectar al servidor local existente, conserva la autorización habitual y añade `?profile=scene` a la URL de `/mcp`. Para stdio puedes pasar `RETROVISOR_MCP_PROFILE=scene` al proceso del servidor. El catálogo completo sigue disponible por defecto. El perfil ofrece catorce herramientas de escena. No incluye plantillas ni generadores de personajes.

`place_parts` crea un grupo editable en una operación de deshacer. Acepta `name`, una lista `parts` y opcionalmente `copies` con desplazamientos adicionales del grupo original. Cada pieza lleva forma `shape`, centro mundial `at`, dimensiones completas `size`, color hexadecimal `color` y rotación XYZ opcional en grados. El eje Y apunta hacia arriba. Hay un máximo de 96 piezas por lote contando las copias. Cada lote se comprueba con el motor de previsualización y se coloca en sus coordenadas originales. Los datos de respuesta incluyen el identificador, medidas, triángulos y avisos.

Para comparar el catálogo completo con el reducido, ejecuta la misma prueba con `RETROVISOR_MCP_PROFILE=full`. El script de ensayo selecciona `scene` cuando se omite la variable. Usa Flash con esfuerzo bajo en ambos casos.

## Paisaje, encuadre y luz

Con `?studio=ai&style=set` basta describir un lugar, una acción y el ambiente. Por ejemplo, «Un revisor de tren recoge cartas de las nubes desde una estación elevada, noche de PS2 y tonos de novela negra». El [perfil de escena libre](retro-director.md#cambiar-de-ambiente-en-el-editor) permite elegir `world.art`, `world.horizon`, `world.weather` y `world.orbit` en `compose_set`. El motor dibuja la distancia y calcula la luz. Para ahorrar consultas, conserva el plano, cambia **Ambiente** y pulsa **Aplicar en local**. El [ensayo de ocho encargos](flash-experimentos.md#ocho-encargos-de-fantasía-y-vida-cotidiana) incluye los fallos y los tokens totales.

- `add_terrain` genera una malla editable de colinas, valle, isla o llanura. `size` mide ancho y fondo. `at` sitúa el centro en el mundo. `flat_radius` deja un claro a esa altura. La misma semilla y los mismos parámetros reproducen el terreno.
- `place_parts` admite `snap_to_terrain: true` para apoyar cada copia sobre el relieve en el centro de su base. Si una copia cae fuera del terreno se rechaza el lote completo. Omite la opción para conservar la altura absoluta.
- En el lote o en cada pieza puedes elegir `material` y `opacity`. Lambert es mate, Phong da reflejos y Basic conserva un color plano sin recibir luz. `roughness` y `metalness` usan Standard y van de 0 a 1. Los acabados de una pieza tienen prioridad sobre los del lote.
- `set_lighting` ajusta el degradado del cielo, la niebla, la luz ambiente y el sol. `points` reemplaza la lista de luces locales, hasta ocho. Usa `[]` para apagarlas. La intensidad se mide en candelas y `range` limita el alcance. Las guías del editor quedan ocultas mientras se usa la iluminación personalizada salvo que actives `guides`. Con `reset: true` recuperas la iluminación inicial.
- `set_camera` define la posición, el punto de mira y el ángulo vertical `fov` en grados. `capture_viewport` devuelve el encuadre real. `get_scene_summary` incluye los ajustes activos. Cada cambio admite deshacer y rehacer.

En `set_lighting`, usa `finish` con `natural`, `cartridge` o `arcade` para cambiar el sombreado de las superficies iluminadas. El material Basic mantiene su color sin iluminación. `bounce` añade luz hemisférica de relleno entre 0 y 4. `contact` controla la intensidad de las sombras de apoyo entre 0 y 1. Necesitan un terreno o el suelo visible del editor.

## Revisión para modelos con y sin visión

1. Llama a `review_scene` con `{}` después de colocar los objetos y elegir el encuadre. Retrovisor mide el brillo de los sujetos visibles, sin el cielo ni el terreno, y detecta objetos en el borde, fuera de plano, tapados o muy pequeños. Comprueba también la distancia entre cada conjunto y el suelo bajo su pieza inferior.
2. Si el usuario ha pedido editar la escena y `fixable` es positivo, `polish_scene` con `{}` ajusta los apoyos cercanos al suelo y añade relleno si los sujetos están muy oscuros. Devuelve las métricas nuevas y las anteriores en `previous`. Puedes desactivar cada parte con `ground` o `fill`. Una sola llamada a `undo` revierte todos los cambios de esa pasada.
3. Si quieres centrar un sujeto concreto usa `polish_scene` con sus identificadores de primer nivel en `ids`, `frame: true`, `ground: false` y `fill: false`. Mantiene la dirección de la cámara. Revisa el resultado con `capture_viewport` si tienes visión.

El análisis usa una imagen pequeña y cajas envolventes. Un sujeto oculto puede ocupar menos de un píxel. Las rocas semienterradas y los fondos recortados pueden ser intencionados. Los avisos que requieren criterio artístico quedan a tu elección. Para probarlo a mano, abre `/?demo=faro`, `/?demo=campamento` o `/?demo=bosque`, quita la selección y pulsa **Revisar escena**.

Para recuperar el trabajo en Retrovisor usa **Importar escena** con `scene.json`. Para exportar la escena completa desde el editor, quita la selección antes de guardar el GLB. El GLB guarda la cámara y las luces direccionales y puntuales mediante glTF. El visor adjunto también lee los datos de Retrovisor para recuperar el cielo, la luz ambiental y la niebla. El relleno, los acabados de sombreado y las sombras de contacto son efectos del editor. Guarda el JSON para reproducirlos en Retrovisor.
