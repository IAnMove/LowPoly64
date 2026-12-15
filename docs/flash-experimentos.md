# Probar una mejora con DeepSeek Flash

El objetivo es saber si una capacidad ayuda a un modelo pequeño a resolver un encargo nuevo. Una captura bonita por sí sola puede esconder un fallo de montaje. En la primera prueba del taller, un elemento del torno oscilaba y el jarrón estaba inmóvil.

## Regla de trabajo

1. **Fija la prueba antes de abrir el editor.** Guarda el texto, el modelo, la variante, el perfil MCP, el límite de reintentos y qué contaría como éxito. Reserva un segundo encargo que use la misma capacidad de otra manera. Mantén su resultado aparte hasta terminar la primera mejora.
2. **Cuenta la primera sesión completa.** Abre un editor vacío con una sesión nueva. Conserva los rechazos, el consumo y el resultado aunque falle. No le pases un diseño de solución al modelo. Si recibe un ejemplo específico, déjalo escrito.
3. **Evalúa lo que se exportó.** Mira el encuadre del modelo y otras dos vistas. Abre el GLB en un segundo visor. Comprueba qué parte se mueve, si los apoyos alcanzan su destino, si se atraviesan y si el resto conserva su pose. Escribe qué falta y cómo comprobarías una mejora.
4. **Cambia algo reutilizable.** Por ejemplo, devuelve varias rutas de error en una respuesta o permite describir una pared hueca por su espesor. Evita condiciones por nombre, texto del encargo, índice de pieza o figura concreta.
5. **Separa dos experimentos.** Recompilar un plano anterior con un motor nuevo permite aislar un cambio de geometría. Volver a consultar al modelo con el texto original y el editor vacío mide el conjunto. Identifica las reproducciones y cualquier parámetro cambiado. Conserva la versión anterior como referencia.
6. **Prueba la reserva y repite.** Una vez que se ha visto su resultado, esa reserva sirve de regresión. Elige otro encargo para comprobar si la mejora se transfiere. Si cambian las instrucciones, el proveedor o el límite de reintentos, regístralo. Un único resultado por configuración no mide la fiabilidad.

## Reproducir tres resultados sin consumir cuota

Abre **AI → DeepSeek Flash → Ejemplos → Vueltas completas**. Hay tres planos aceptados que se añadieron a la biblioteca del editor después de finalizar los ensayos. La herramienta MCP no carga esos ejemplos. Al abrirlos, la app identifica el consumo de la sesión original y reproduce el plano con el motor instalado.

- En **Alfarera**, pulsa **Probar giro** y compara las rodillas desde **Montaje**. Flash incluyó el pedestal en la misma pieza que el plato. Para inmovilizarlo en una variante local, abre **Giro articulado → Piezas que giran**, desmarca los dos primeros cilindros y pulsa **Aplicar en local**.
- En **Mecánico**, abre **Montaje → Ver con ajustes** para comprobar la altura de los zapatos. El plano de Flash usa `snap: false`.
- En **Molino**, pulsa **Enfocar giro** y vuelve a la cámara de Flash con **Ctrl+Z**.

## Ejecución

Consulta la [preparación de OpenCode y Chromium](flash-mcp.md#prueba-autónoma-en-un-editor-vacío). Ejecutar `test:flash` consume cuota de OpenCode Go. El perfil `set` ofrece la herramienta de montaje y permite al modelo corregir un envío rechazado. Tras cinco rechazos de montaje antes del primer éxito, el ensayo se detiene y conserva el registro.

```powershell
$env:RETROVISOR_MCP_PROFILE = 'set'
$encargo = "Usa compose_set una vez y responde en una frase.`nUna alfarera con delantal azul modela con ambas manos un jarrón de terracota en un torno que da vueltas completas sin parar. Está sentada en su taller, con estantes de cerámica detrás. Estilo PS2, plano cercano."
node scripts/test-flash-mcp.mjs $encargo
```

En las nuevas ejecuciones con perfil `set`, el ensayo guarda `trial.json` antes de invocar al modelo. Incluye la petición, la descripción de la herramienta, el límite de rechazos y las huellas de los módulos del editor y del servidor que intervienen en el montaje. Al cerrar la sesión escribe `evidence.json`. Si puede verificar el plano aceptado, también guarda `plano.json` para abrirlo en Retrovisor. Un fallo sigue dejando su registro. Los ensayos anteriores a esta opción conservan sus propios protocolos y comprobaciones.

El ensayo imprime la ruta de cada carpeta. Con los nombres reales de las carpetas, el siguiente paso se ejecuta en local y no llama al modelo.

```powershell
node scripts/flash-evidence.mjs artifacts/deepseek-flash/ID_INICIAL artifacts/deepseek-flash/ID_NUEVO
```

- `sameRequest` compara texto, perfil, identificador de modelo y variante. Una coincidencia no congela el servicio remoto ni el motor. Conserva también el esquema MCP y la revisión de código.
- `status` indica si se completó el registro de una escena vacía con una sola composición aceptada y los tres archivos de salida. `source` compara los argumentos guardados por el editor con los del modelo. `direct` indica una entrega completa, `patched` indica una reconstrucción exacta con las correcciones y `unverified` o `none` impiden atribuir el plano con esta comprobación.
- `attempts` cuenta los envíos a la herramienta, incluyendo errores. Los tokens proceden de los eventos del proveedor. Si no declaró el total, se deja sin cuantificar. Mantén separada la caché y evita traducir los tokens a un precio sin conocer la facturación.
- `turns` recoge pistas locales de rotación con una vuelta unidireccional y cierre. Verifica qué mallas dependen del nodo. Un giro de otro elemento no valida el encargo. Los movimientos combinados, contactos, sombras y legibilidad requieren inspección adicional.
- `translation.match` identifica una pista que corresponde a la pieza pedida en `slide`. Comprueba en metros la excursión máxima, la distancia recorrida, el desvío transversal y el error de cierre. Si no puede identificarla de forma única, conserva las mediciones del GLB por separado.
- `receiptMatches` vale `true` si la comprobación coincide con el informe guardado, `false` si detecta cambios y `null` si el ensayo no incluía informe. Las huellas detectan diferencias entre archivos. No certifican la identidad del proveedor. No publiques registros privados, datos de conexión ni credenciales.

## Ensayo de movimiento compartido y aberturas

En **AI → DeepSeek Flash → Ejemplos → Desplazamientos** hay cuatro [entradas aceptadas del modelo](../src/data/psx/flash-motion.json). Abrirlas vuelve a compilar el plano con el motor actual. Cada entrada identifica su sesión, texto, consumo y la huella del GLB que se obtuvo en esa sesión. La biblioteca se añadió al editor después del último ensayo y queda fuera de las herramientas que recibe Flash.

Los cuatro textos se probaron con DeepSeek V4.1 Flash en `low` y el perfil `set`. Cada sesión comenzó vacía. La primera petición fue un mercado con dos personas levantando una caja de pescado. Tras la primera mejora se probó un aro de teatro. El andén se reservó para un deslizamiento sin manos. El armario probó un panel vertical con tres objetos detrás. La petición se mantuvo fija dentro de cada serie.

| Serie | Sesiones | Envíos de la última | Total de la última | Caché leída | Observación de la última exportación |
| --- | ---: | ---: | ---: | ---: | --- |
| Mercado | 5 | 4 | 216 738 | 136 832 | 36 cm en vertical. Cuatro manos a menos de 2,6 mm sin atravesar la madera. Los peces se ven mejor desde arriba. |
| Teatro | 3 | 1 | 49 417 | 10 880 | Los dedos atraviesan el aro en las 121 muestras. El mismo JSON con la corrección del motor evita los cruces y deja hasta 7,4 mm de separación. |
| Andén | 4 | 5 | 196 946 | 134 400 | Se despejan 1,36 m en la zona del panel, sin choques medidos. Al cerrar quedan dos rendijas de 3 cm. Faltan 52 cm hasta el umbral. |
| Armario | 2 | 3 | 109 804 | 61 696 | Flash corrigió los tres perfiles y usó el mismo tipo de asa en tres paredes curvas y en un tirador plano. Solo quedan 23 cm libres sobre la balda. |

Hubo 14 sesiones y 34 envíos en total. OpenCode declaró 1 183 314 tokens, incluidos 590 912 leídos de caché. Los consumos de la tabla son por sesión. La última sesión de cada encargo tampoco fue necesariamente la más económica. Se comprobaron los apoyos, las intersecciones, la carga y los recorridos sobre los GLB. Una repetición con el mismo texto y una revisión del motor cambian varias cosas a la vez. Compara también el mismo plano con distintas versiones y conserva los fallos.

### Medir un GLB en Blender sin abrir el editor

El [medidor](../scripts/inspect-flash-glb.py) se probó en Blender 5.2 en segundo plano. Admite GLB locales con datos incrustados y hasta un clip. Crea una carpeta nueva junto al GLB en cada ejecución. La primera llamada muestra en `nodes.json` los nombres e índices de las piezas importadas. Los índices dependen del importador y del archivo.

```powershell
$glb = 'artifacts/deepseek-flash/ID/scene.glb'
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/inspect-flash-glb.py -- $glb
```

Selecciona los nodos a medir en un JSON. Por ejemplo, para un conjunto móvil llamado `crate`, con un soporte fijo llamado `Suelo`, puedes empezar así.

```json
{"carrier":["crate"],"stationary":["Suelo"],"people":["Pescadera","Cocinero"]}
```

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/inspect-flash-glb.py -- $glb controles.json
```

`audit.json` incluye la huella del GLB, la versión del importador, los recuentos de mallas y el resumen. `samples.json` contiene 121 instantes por ciclo con los dos extremos incluidos, o una única pose si no hay clip. La referencia de desplazamiento es la media de los vértices del cuerpo. Las distancias con sufijo `Mm` están en milímetros.

| Control opcional | Qué mide |
| --- | --- |
| `cargo`, `reference` | Movimiento de la carga y deriva local respecto al nodo de referencia. Para el aire bajo la carga añade `deck` y marca `innerDeck:true` si hay que medir el fondo interior. |
| `hands` | Cada entrada lleva `actor`, `limb` (`leftHand` o `rightHand`) y `touch` (nodos de contacto). `checkAlso` enumera las otras mallas que los dedos deben evitar. Usa el esqueleto y los nombres de mano de Retrovisor. |
| `passage` | `normal` es la dirección exterior en XZ. `panel` y `shell` seleccionan la hoja y las piezas fijas. `advance` permite medir desde delante de un recorrido diagonal. Si la animación empieza abierta, indica `startsOpen:true` y `closedBottom` en metros. |
| `shelf` | Con `passage`, elige `deck` y una lista `pairs` de parejas de nodos de cuerpo y asa. El control `hollow:true` requiere un cuerpo de revolución hueco, vertical y centrado. |

La prueba de paso usa 55 columnas de 17 rayos sobre el 80 % central de la altura útil, hasta 60 cm por detrás de la cara cerrada. La distancia mano-superficie se aproxima en ambos sentidos con vértices y triángulos. Los cruces se comprueban entre triángulos. Una distancia cero por sí sola puede ocultar una penetración. La opción de cavidad comprueba los vértices del asa mediante rayos radiales. Los conteos de mallas indican qué partes se midieron. Un grupo vacío no aporta evidencia de estabilidad.

## Ensayo de dos talleres y una costa

Se usaron siete sesiones de `opencode-go/deepseek-v4.1-flash` con variante `low`. El modelo eligió personajes, piezas, posiciones, perfiles, materiales, cámara y relaciones con las opciones del editor. Retrovisor construyó los cuerpos, mapas, mallas y articulaciones. Se modificaron las capacidades y descripciones de herramientas entre rondas. La referencia del puerto fue anterior al límite de cinco rechazos.

| Encargo | Ronda | Envíos | Tokens declarados | Lectura de caché | Resultado en el GLB original |
| --- | --- | ---: | ---: | ---: | --- |
| Alfarera | Inicial | 5 | 164 624 | 112 128 | Plato y jarrón inmóviles |
| Alfarera | 1 | 2 | 72 310 | 33 664 | Una vuelta en 2,4 s, con penetración de las manos |
| Alfarera | 2 | 1 | 46 970 | 9 856 | Una vuelta en 7 s y distancia máxima a las manos de 3,82 mm |
| Mecánico | Inicial | 22 | 1 161 268 | 1 043 456 | Sin animación |
| Mecánico | 1 | 5 | 261 518 | 171 136 | Una vuelta en 3 s, con penetración del guante |
| Mecánico | 2 | 2 | 125 255 | 46 464 | Una vuelta en 3,2 s y distancia máxima al guante de 2,02 mm |
| Molino | Reserva nueva | 4 | 139 325 | 92 672 | Cuatro aspas giran en 9 s. La farola tapa parte de una pala |

La primera mejora añadió vueltas completas y cuerpos huecos. La segunda incorporó cálculo del agarre, comprobación del alcance y correcciones por fila. En la última toma de ambos talleres, Blender no detectó cruces de manos con el objetivo en 121 muestras de cada ciclo. Las rodillas de la alfarera y los zapatos del mecánico todavía atravesaban sus respectivos soportes. Las distancias se estimaron entre vértices y triángulos. Esas muestras no descartan toda posible colisión.

Se comprobaron después cuatro reproducciones locales de los planos de las rondas 1 y 2. La única modificación de entrada fue activar `snap` en la segunda toma del mecánico. Desaparecieron los cruces de las manos y las piernas con las piezas comprobadas. La toma del molino motivó otra mejora independiente en **Enfocar giro**. Los originales conservan sus encuadres y defectos.

Una verificación adicional del movimiento de los soportes mostró que el pedestal del torno también giraba 360° en la última sesión. Se añadió `fixed` a los miembros de una definición y se aclaró la descripción de la herramienta. Se probó en local sobre el plano de Flash. No se ha medido todavía si Flash usa esa opción por iniciativa propia.

## Ocho encargos de fantasía y vida cotidiana

El 15 de diciembre de 2026 probamos ocho textos en castellano con `opencode-go/deepseek-v4.1-flash` y la variante `low`. Cada sesión empezó con cero objetos. El perfil MCP `set` ofrecía únicamente `compose_set`. El mensaje comenzaba con «Usa compose_set una vez y responde en una frase.» y seguía el encargo. Se conservaron las correcciones hasta alcanzar cinco rechazos. Los textos se repitieron literalmente cuando se volvió a probar un encargo. No se proporcionaron fotos, planos de ejemplo, código del proyecto ni resultados de rondas anteriores.

Cada encargo se juzgó por la legibilidad del protagonista y de la acción, el estilo y la luz, la colocación de las piezas y lo que se ve desde otra dirección. La tabla incluye todos los intentos de cada sesión. La lectura de caché y la salida forman parte del total.

| Sesión | Envíos | Tokens totales | Caché leída | Salida | Resultado de la sesión |
| --- | ---: | ---: | ---: | ---: | --- |
| `cielo-r0` | 1 | 74 884 | 11 392 | 5 201 | El velero se lee, el cielo se resuelve con 27 esferas. |
| `lavanderia-r0` | 2 | 85 518 | 39 680 | 4 264 | Medusa muy oscura. El cristal parece opaco. |
| `cielo-r1` | 1 | 22 907 | 13 056 | 1 284 | Tres masas simples y la viajera hundida en la plataforma. |
| `lavanderia-r1` | 2 | 37 472 | 13 013 | 2 840 | El neón funciona. La cámara corta el sujeto y solo se mueve la campana. |
| `cielo-r2` | 1 | 77 762 | 12 160 | 4 387 | Mar de nubes, mástiles, ruinas y cristales. La viajera ocupa poco espacio. |
| `lavanderia-r2` | 2 | 89 076 | 41 728 | 5 197 | Doce lavadoras y una medusa de once piezas iluminada. Faltan lluvia y nitidez del rótulo. |
| `desierto-r3` | 3 | 184 227 | 97 664 | 11 722 | Moto y gasolinera reconocibles. El torso flota sobre las dunas. |
| `bosque-r3` | 2 | 110 905 | 49 024 | 3 995 | Puente, flores y casas seta. La cascada parece salir del aire. |
| `desierto-r4` | 5 | 220 420 | 134 784 | 14 808 | Sin guardar. Error de ejecución del editor durante el montaje. |
| `puerto-r4` | 5 | 73 443 | 55 424 | 2 727 | Sin guardar. Fallo del editor y definiciones mal formadas. |
| `puerto-r5` | 1 | 58 435 | 12 544 | 3 910 | Ballena con ocho secciones, aletas, faro y casas en un envío. |
| `plaza-r5` | 2 | 130 503 | 52 224 | 7 129 | Dos personas con cuatro contactos. Patines de hockey y farolas mal situados. |
| `mapa-r6` | 2 | 57 690 | 30 720 | 3 631 | Rostro realista. Algunas columnas atraviesan la plataforma. |
| `mapa-r7` | 2 | 73 924 | 37 376 | 4 629 | Anime, trenza, capa, mapa construido con discos y líneas. Pies en el aire. |
| `azotea-r7` | 3 | 180 645 | 95 360 | 13 125 | La torre se define sin colocarse. Dieciocho esferas forman una espiral discontinua. |
| `azotea-r8` | 2 | 127 692 | 84 608 | 6 428 | Torre, criatura continua, ojos y bigotes. La espira tapa parte de la cabeza. |

De 16 sesiones con 36 envíos, 14 guardaron un GLB. La salida fue de 95 277 tokens, con 469 729 de entrada, 259 740 de razonamiento y 780 757 de lectura de caché. Los 1 605 503 tokens declarados no permiten deducir una tarifa. Una petición breve puede generar mucha actividad del agente. En R4, una función local de selección de caras ocultaba la variable del reparto. El editor falló durante la creación del personaje. Se cambió el nombre de la variable y se reprodujeron los datos de las sesiones fallidas en local. Esas dos recuperaciones quedan fuera de la cifra de éxitos.

### Qué cambió entre rondas

- R1 introdujo panorama, luz y materiales. La primera escena del mirador empeoró. Se añadió una superficie de apoyo a las islas, se comprobaron los apoyos y se pasó a encuadrar al elenco junto al objeto móvil. En R2 mejoró la lectura de los dos encargos iniciales. R3 usó otros dos encargos para comprobar la transferencia a un desierto y a un bosque.
- R4 y R5 añadieron secciones elípticas, encuadre opcional, uniones y correcciones por filas. La ballena del puerto está compuesta por el modelo con esas primitivas. Las ventanas, letreros, ropa, farolas y el horizonte aprovechan funciones del motor.
- En la plaza la pose de patinaje arrastraba un palo. Se separó el calzado de la actividad y se ajustó la posición de las farolas que tapaban letreros. El mismo JSON permite ver el efecto de estas correcciones. Para la maga, R7 añadió dibujo de anime y tinta, materiales, geometría de pelo y ropa. En el siguiente encargo Flash usó la tinta en la azotea.
- En R8 se añadieron perfiles de radio variable, espirales y avisos de definiciones sin colocar. El dragón usa un `sweep` con 16 puntos y otros dos para los bigotes. La salida bajó de 13 125 a 6 428 tokens y el total de 180 645 a 127 692. Se trata de dos muestras y hubo varios cambios a la vez. No se puede atribuir todo el ahorro al barrido.
- Después de la última consulta se probaron en local la continuidad de las bandas de color, el detalle en la escena, los acabados gouache y novela negra, los astros, otros horizontes y los reflejos. El editor mantiene la decisión de dibujo de Flash cuando se abre un plano sin opciones adicionales. Las variantes son ediciones locales. Queda por medir si el modelo elige por sí mismo los recursos posteriores a R8.

### Revisión sin consumir cuota

Abre **AI → DeepSeek Flash → Ejemplos · 0 tokens → Mundos · Planos de Flash**. Las ocho entradas de [flash-worlds.json](../src/data/psx/flash-worlds.json) corresponden a los planos guardados de las ocho sesiones seleccionadas. La selección usa R3 para el desierto porque R4 falló. Los datos de consumo y la huella del GLB pertenecen a la sesión original. La imagen en pantalla es una recompilación con el editor actual.

¿Cuánto construyó Flash? En esos ocho planos hay diez personajes y 432 filas de objetos, con 29 conjuntos definidos por el modelo y 46 filas de tipo `copy`. Algunas copias se repiten y una sola fila puede generar varias mallas. En el puerto se puede inspeccionar la definición `ballena`, las ocho secciones de su cuerpo y los cuatro contornos de las aletas y la cola. En la lavandería se puede seguir la definición de tres piezas `washer` hasta las dos filas de máquinas. La biblioteca aporta los cuerpos base, formas, paneles y materiales. La geometría cercana se puede recorrer. Los edificios y montañas del horizonte forman parte de un panorama.

Ejecuta `node --test tests/retro-demo-links.test.js` para comparar los planos incluidos con las huellas SHA-256 de los ocho archivos `plano.json` aceptados. La prueba toma `planHash` de los recibos originales como referencia y comprueba también que las combinaciones de dibujo e iluminación admiten el mismo montaje. Sirve para detectar cambios accidentales. Es una verificación de datos locales y no acredita la identidad del proveedor ni evalúa la calidad visual de cada combinación.

Para medir otra carpeta de pruebas que contenga `scene.glb`, `scene.json` y `viewport.png`, ejecuta `node scripts/inspect-flash-frame.mjs artifacts/deepseek-flash/ID`. Revisa también otra cámara en el editor. La prueba de visibilidad es una proyección aproximada que considera opacos los triángulos. No evalúa intención artística, transparencias ni todos los posibles contactos.

Para comparar la cámara con otras sin reconstruir el plano a mano, consulta [Revisar el encuadre](retro-encuadre.md). Distingue en el informe la toma que eligió el modelo, una propuesta local que el modelo aceptó y cualquier cambio que hiciste tú.

## Un mismo encargo con menos razonamiento

En la prueba de Lisboa conservamos la configuración normal `low`. La segunda escena llegó a 91.619 tokens en total según OpenCode, con 43.776 de lectura de caché y 15.378 de razonamiento. El borrador `quick` aceptado consumió 58.032, con 42.240 de lectura de caché y sin tokens de razonamiento reportados. La escena rápida perdió detalle y el protagonista quedó oculto en la vista final de aquella versión. Hubo además un intento rápido con cinco envíos rechazados y una prueba de guía abreviada que agotó la respuesta antes de usar la herramienta. Se modificaron varias cosas entre sesiones. Estos datos sirven para diagnosticar fallos y no permiten estimar un ahorro general ni una tarifa.

El modo experimental solo se activa en el comando de prueba y usa la sesión de OpenCode Go. El siguiente ejemplo envía un encargo real y consume cuota. Las variables se limitan a ese proceso. Se puede omitir `RETROVISOR_FLASH_VARIANT` para la prueba normal.

```sh
RETROVISOR_MCP_PROFILE=set RETROVISOR_FLASH_VARIANT=quick npm run test:flash -- "Usa compose_set una vez. Un embarcadero de cristal al amanecer con una conductora y un pez mecánico volador. Estética de rol PS1."
```

Para comparar, conserva por separado las capturas del editor vacío tras cada sesión, los planos aceptados y el resultado de volver a abrirlos con el motor nuevo. Una corrección sugerida por Retrovisor que se aplica después de terminar la sesión se registra como revisión local. Un plano aceptado en el que falta el protagonista cuenta como fallo visual. [Revisar el encuadre y corregir el montaje](retro-encuadre.md) explica cómo repetir esa parte sin consultar al modelo.

## Un segundo encargo en Atocha

Se pidieron una botánica, una flor y un colibrí mecánico en un invernadero al atardecer. Los tres intentos se hicieron en editores vacíos con DeepSeek V4.1 Flash. Los consumos de la tabla son los totales notificados por OpenCode, incluida la lectura de caché. Los intentos fallidos no forman parte del consumo mostrado al abrir el ejemplo.

| Variante | Envíos MCP | Tokens | Resultado observado |
| --- | ---: | ---: | --- |
| Rápida, primera sesión | 4 | 77.495 | Se insertó una escena sin pájaro ni flor. Un borrador intermedio incluía el pájaro y se perdió al sustituir la lista de objetos. |
| Normal, misma versión | 1 | 79.407 | Se insertaron los tres sujetos. El modelo generó un colibrí de diez piezas, una palma de ocho, las cubiertas y la flor con el tallo ligado a la mano. |
| Rápida, tras mejorar las correcciones de listas | 5 | 60.194 registrados | La sesión se detuvo tras cinco rechazos. Entre los errores hubo cambios de objetivos de manos que la herramienta no admitía. |

La prueba normal tenía disponibles los sólidos, las personas y los materiales del editor. La sesión se hizo antes de incorporar la palmera y la cubierta acristalada paramétricas. Se conserva el JSON original y su huella en `src/data/psx/flash-views.json`. En el editor abre **AI → Escena libre → Ejemplos → Atocha**. Para volver a ver las posiciones literales, elige **Literal de Flash**. Las variantes de luz y encuadre se calculan localmente con el mismo reparto.

Tras el último intento se amplió la sintaxis de corrección de `targets`. Las pruebas locales verifican el formato y que persisten los errores de referencias inexistentes. No cuentan como una nueva sesión de Flash. Sigue sin haber evidencia de que el modo rápido iguale al normal en este tipo de escena.
