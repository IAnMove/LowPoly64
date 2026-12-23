# Proveedores del asistente

El panel **AI** ofrece dos formas de conectar. En la web, cada visitante se conecta desde su navegador al endpoint elegido. La opción inicial es DeepSeek. En una instalación local también se puede elegir **OpenCode Go** o **Chat local** para hablar con el proceso auxiliar.

## DeepSeek Flash con tu propia clave

### Prueba local del sitio estático

Con las dependencias instaladas, ejecuta estos comandos desde la carpeta del proyecto.

```sh
npm run build
npm run preview:deepseek
```

Abre [AI con DeepSeek](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek). El segundo comando sirve el editor compilado en la interfaz de bucle local. Cuando autorizas un modelo en red privada también sirve el documento aislado para ese destino. El navegador realiza la llamada al modelo. No necesita OpenCode, Ollama, un servidor MCP ni variables de entorno. Para cerrarlo, pulsa Ctrl+C en esa terminal. Con el servidor de desarrollo también puedes añadir `?studio=ai&provider=deepseek` o ir a **AI → Mi clave**.

1. Elige **Escena libre**, **Personaje** u **Objeto**. Prueba «Una vieja estación de montaña entre abetos, con un reloj de cobre y una viajera de abrigo rojo. PS1 al amanecer».
2. Deja **Endpoint** y **Modelo** con los valores iniciales para usar Flash. Pega una [clave de la API de DeepSeek](https://platform.deepseek.com/api_keys) en el campo enmascarado. La API consume el saldo de esa cuenta. Una sesión de OpenCode Go o de un chat no sirve como clave.
3. Pulsa **Crear escena**. Un envío solicita una respuesta a [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) con `deepseek-flash` y un límite inicial de 8.192 tokens de salida. Se cobran también los tokens de entrada según las [tarifas vigentes](https://api-docs.deepseek.com/quick_start/pricing). El contador muestra los tokens comunicados por el proveedor. No hay reintentos automáticos. Una petición ya enviada puede facturarse aunque la canceles.
4. Si el plano es válido, Retrovisor lo monta en una escena nueva. Puedes retocar el resultado en local o volver con **Ctrl+Z**. Si un plano JSON tiene errores, puedes corregirlo y pulsar **Construir en local** sin hacer otra petición.

Para probar sin pagar, abre **Ejemplos · 0 tokens**. Son planos ya guardados. También puedes abrir **Usar otro chat sin clave**, copiar el encargo y pegar la respuesta JSON de tu chat. Así solo compartes la descripción y las instrucciones con el chat que elijas.

### Crear por piezas y corregir sin gastar cuota

En **Personaje** puedes elegir **Humano editable** para construir un rostro y vestirlo con controles de proporciones o **Por piezas** para inventar la silueta, anatomía, volúmenes, manchas, trazos, simetrías y accesorios. Con **Según tu idea**, la descripción y el estilo orientan la elección. Los movimientos dependen del plano. Prueba [los retratos PS1 y PS2 y el puesto de flores](ps2-portraits.md) con respuestas guardadas y sin clave.

En **Objeto** y **Personaje** puedes abrir [la lámpara](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=lamp), [la ratoncita](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=mouse), [la radio](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=radio), [la rana](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=frog) o [el búho](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=owl). Se reproducen las respuestas originales de `opencode-go/deepseek-v4.1-flash` desde [el archivo de ensayos](../src/data/psx/flash-assemblies.json). Estos ejemplos no se añaden al encargo de una creación nueva. En la ratoncita, la rana y el búho, **Ver revisión guardada de Flash** reproduce también la respuesta que dio el modelo al revisar una captura. Funciona sin clave y no hace una petición.

La corrección se hace en el navegador. Si un plano falla por una diferencia de sintaxis conocida, se prueba una traducción acotada y se vuelve a compilar el conjunto. Una banda sobre `bevel` sigue ahora el bisel real. Cuando se detectan copias sin apoyo, una fila sobre una caja puede ajustarse a su ancho. También se puede fijar una esfera al extremo de una varilla inclinada. Las correcciones de montaje se comprueban con la geometría y conservan los huecos indicados con `gap`. Abre **Ajustes locales** para ver las líneas modificadas. Si el modelo confunde dos nombres de soporte o comete una errata, puedes elegir entre las piezas ya declaradas. Por ejemplo, si existe `shell` y la banda dice `band(shel,.08,.14)`, pulsa **Usar shell**. También se comprueban los soportes de ojos, trazos, uniones y simetrías. Retrovisor vuelve a comprobar el plano en local. Cuando faltan datos, conserva la escena y permite editar el JSON sin pagar de nuevo.

En [la rana con acabado PSX](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=frog&finish=psx) puedes probar dos recorridos distintos. La respuesta inicial de Flash colocó los ojos encima de la cabeza y duplicó uno. Tras medir el solapamiento y la ocultación, Retrovisor puede separarlos y situar los brillos en la cara. Compruébalo con **Ver antes del ajuste automático**. Desde la versión ajustada, pulsa **Unir piezas → Sujetar leaf con hand** para revisar el agarre de la hoja. Puedes elegir otra mano antes de pulsar **Recolocar stalk**. El editor solo propone el agarre si hay un accesorio suelto, una unión reutilizable, una mano claramente más cercana y el conjunto queda conectado al simular el cambio.

En su lugar puedes usar **Ver revisión guardada de Flash**. La prueba histórica partió de la captura anterior a la corrección automática de la mirada. Al señalar el brillo de la pupila y pedirle que colocara los ojos bajo el sombrero, Flash devolvió las posiciones y colores de los dos ojos, pupilas y brillos. También propuso desplazar una hoja y eliminar dos rasgos. La prueba consumió 4.495 tokens de entrada y 228 de salida en OpenCode Go. Retrovisor recuperó el contacto perdido con la cabeza, hizo que la nervadura se desplazara una sola vez con la hoja y conservó las piezas protegidas. La hoja queda en el sombrero. La ausencia de avisos de montaje no implica que se haya cumplido todo el encargo.

### Fantasía PSX por piezas

En **Escena libre** elige la ambientación antes de la petición o deja que Flash la proponga. Después puedes cambiarla localmente, ajustar el fondo y probar las cinco [escenas de fantasía de Flash](psx-realms.md). El ejemplo de la guía también se puede pegar sin clave en el editor.

### Comparar acabados sin gastar tokens

En **AI → Mi clave**, abre una prueba de tu modo o genera un montaje. Puedes probar estas [seis respuestas de texto de Flash](../src/data/psx/flash-finishes.json) en la vista local sin introducir una clave.

| Modo | Prueba guardada | Tokens de salida de la petición original | Qué observar |
| --- | --- | ---: | --- |
| Personaje | [Nela, exploradora](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=explorer&finish=psx) | 915 | Compara el borrador y los ajustes de cara, brazos y botas. |
| Personaje | [Félix, zorro cartero](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=fox&finish=story) | 1.075 | Prueba la carta, el pelaje, la visera y la bolsa con luz cálida. |
| Objeto | [Cámara instantánea](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=camera) | 765 | El modelo pidió un soporte que no existe. Confirma **Usar sideLug** para montar la correa. |
| Objeto | [Camper](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=camper) | 804 | Revisa la lista y pulsa **Recuperar 22 de 26 piezas**. El texto completo sigue disponible. |
| Escena | [Ramen en Tokio](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=stall&finish=wash) | 1.530 | Prueba otros acabados con el mismo encuadre del puesto. |
| Escena | [Puerto del cielo](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=harbor&finish=wash) | 3.012 | Observa los apoyos en el agua y el encuadre de casco, mástil y vela. |

Son seis pruebas seleccionadas de dieciocho peticiones de texto a `opencode-go/deepseek-v4.1-flash`. Flash escribió los programas o planos. Retrovisor valida, aplica los ajustes locales disponibles y pinta. La selección incluye las dos decisiones manuales de la tabla. Una respuesta truncada puede seguir siendo irrecuperable. Los tokens de salida excluyen la entrada y la caché. Los botones de ejemplo reproducen los datos guardados y no usan la clave del visitante.

Los montajes nuevos por piezas reciben PSX por defecto si no has elegido gráficos ni pedido otro acabado. Pide «colores planos» para partir de Liso. Los programas con `finish(...)` ya declaran su acabado. Cambia entre **Liso**, **PSX**, **PS2**, **Fábula** y **Pátina** en **Acabado**. Una misma pieza admite costuras, reflejos o desgaste sin pedir que el modelo describa cada píxel. **Añadir gráficos** imprime rótulos y patrones locales en cajas aptas. Puedes volver atrás y descargar la variante elegida en GLB o JSON.

Para un control redondo pide `disc(panel,front,.4,-.2,.25,.08)`. Si el modelo entrega varios botones iguales con el grosor en el eje visible tras un giro de 90°, el editor ensaya un cambio de ejes. Solo lo propone para mandos independientes que caben en la superficie. Puedes recuperar el montaje de partida antes de exportar o pedir otra revisión.

En **Escena** usa **Natural**, **PSX**, **PS2**, **Anime**, **Cómic**, **Aguada** o **Noir**. El encuadre automático evalúa si se ven el protagonista, sus piezas, las personas y los rótulos. Los ajustes de apoyo y orientación de una pareja se omiten con `snap:false`. Elige **Comparar en grande** para ver el cambio desde una misma cámara. **Mejorar** abre la revisión con imagen, que sí requiere una petición al proveedor si decides enviarla.

### Unir piezas sin llamar al modelo

1. Abre un personaje u objeto con un programa editable de al menos dos piezas. Pulsa **Unir piezas**. El visor congela la imagen local y desactiva el envío mientras eliges los puntos.
2. Pulsa primero sobre A y después sobre B o elígelas por nombre. Los números distinguen copias. **Base** y **Punta** siguen la inclinación de cada malla. Para un componente compuesto usa **Centro**.
3. Elige **Nueva varilla** o **Nueva viga** y ajusta color y grosor. También puedes recolocar una unión simple que ya exista. Conserva su identificador, grosor y pintura. **Ver instrucción** muestra la línea exacta del taller.
4. Si A forma parte de una serie sencilla con `around`, **Centrar serie en B** coloca todas las copias alrededor de B. Con la ratoncita, pulsa **Centrar petal en core** para preparar el cambio. Hasta que lo apliques, la escena sigue intacta.
5. Comprueba el montaje con **Comparar en grande**. **Volver al anterior** deshace la revisión. Si la nueva silueta se sale de una vista que antes la contenía completa, el editor amplía el encuadre para ambas imágenes. Respeta los primeros planos intencionados.

Si el plano pide una separación con `gap`, Retrovisor la respeta. Para cerrar una que no querías, abre **Retos → Pruebas adicionales → Brújula mantarraya → Abrir Muse**. Pulsa **Unir piezas → Apoyar fin en body**. La vista previa muestra el hueco indicado y la distancia entre las superficies. El acabado cambia la malla. En esta grabación las aletas se desplazan 4,15 cm con PS3 y 4,57 cm con PSX. **Aplicar contacto** mueve las dos aletas y conserva las demás piezas. El otro hueco, entre `hub` y `glassTop`, sigue abierto hasta que tú lo elijas.

El editor ofrece el ajuste para piezas sin dependientes que tienen un soporte inequívoco y una distancia medible. Si la operación desplazaría otra pieza o su pivote, conserva la versión anterior.

Los enlaces se recalculan al compilar. Para animar una articulación hay que definir el movimiento y sus seguidores. Una varilla por sí sola no simula un mecanismo.

### Animar una articulación con Flash

Abre [la lámpara](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=lamp). Pulsa **Ver animación de Flash** y después **Probar movimiento**. La reproducción local no requiere clave. **Volver al anterior** recupera la versión fija.

En el ensayo de OpenCode Go con DeepSeek V4.1 Flash se repitió el encargo «Anímala para que baje la pantalla y vuelva a subir doblando el codo. Deja la base quieta y que no se desmonte». Ambas revisiones usaron la misma vista de tres cuartos. La primera gastó 4095 tokens en total y 214 de salida. Flash intentó mover la base y usó un pivote inexistente. Retrovisor conservó el montaje.

La segunda revisión usó 2690 tokens en total y 21 de salida. El editor calculó dos articulaciones posibles a partir de las piezas y sus uniones. Flash eligió el codo y escribió el siguiente cambio.

```json
{"edits":["arm2 | fold(4,z,joint2,-30)"]}
```

El segundo brazo arrastra la unión superior, el cuello, la pantalla, la franja, la bombilla y el brillo. El conjunto gira −30° alrededor de `joint2` y regresa en cuatro segundos. El resto de la lámpara permanece quieto. Esta comparación incluye la entrada del modelo y la imagen. Otros encargos pueden dar resultados y consumos diferentes.

**Con tu propio montaje**, une dos apoyos por su nombre con `rod` o `beam`. En **Mejorar**, selecciona **Solo animar una articulación**. Si hay un giro posible, empezar el encargo por «Anima…» también activa esta opción. Desmárcala para editar la geometría. La revisión de movimiento envía la imagen, el encargo, la zona señalada si la hay y hasta doce opciones con nombres y desplazamientos medidos. Solo se acepta un giro de una opción propuesta, de 1 a 10 segundos y hasta 90° en cada sentido. La revisión no admite cambios de piezas.

**Sin llamar al modelo**, abre **Unir piezas** y pulsa una sugerencia de **Articular**. A es la varilla o viga y B es el pivote fijo. Elige eje, ángulo y duración. Pulsa **Aplicar giro en local** y **Probar movimiento**. Esta herramienta detecta las relaciones de montaje explícitas. Las piezas cercanas sin una unión declarada no se incorporan al giro. Los mecanismos cerrados y las piezas que ya tienen un movimiento necesitan edición manual.

### Elegir a mano las piezas que acompañan al giro

Abre [la lámpara](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=lamp). El modelo original de Flash está quieto. Para probar una edición local, despliega **Usar otro chat sin clave** y pega en **Respuesta del modelo** el siguiente JSON.

```json
{"edits":["arm2 | hinge(3s,z,joint2,-40) | carry(joint3,neck,shade,trim,bulb,glow)"]}
```

Pulsa **Construir en local** y después **Probar movimiento**. La base y el primer brazo quedan quietos. El segundo brazo, la unión superior, el cuello, la pantalla, la franja, la bombilla y el brillo giran 40 grados alrededor de `joint2` y vuelven al inicio en tres segundos. Este parche de ejemplo se añadió a mano para enseñar el movimiento. La respuesta grabada de Flash permanece intacta.

### Qué eligió Flash en la ratoncita

Abre [el ensayo](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=mouse) y pulsa **Ver revisión guardada de Flash**. La generación elegida empleó 750 tokens de salida. La revisión de la imagen empleó otros 97. Son dos respuestas seleccionadas tras varios ensayos con OpenCode Go. No incluyen los tokens de entrada ni representan el coste de todas las pruebas.

La primera versión colocó una serie de diez pétalos a media altura. El editor identificó que el soporte largo tenía otro centro posible en la punta y se lo ofreció al modelo. Flash eligió `petal | around(core)`, elevó el tallo y cambió brazos, manos y agarre. Retrovisor completó el extremo implícito de la varilla, ordenó las dependencias y recuperó el contacto en ambas muñecas, con un hueco medido de unos 2 mm. Al repetir un encargo real el modelo puede responder de otra manera.

### Revisar un resultado con imagen

1. Crea o pega un plano. Gira la vista hasta que se vea el problema. **Mejorar** prepara una vista previa local. Comprueba el destinatario, la imagen y el texto. Para señalar una zona, pulsa en la foto o enfócala con Tab y usa las flechas. En los montajes por piezas, el editor busca la pieza visible bajo el punto. El plano indica su nombre y la posición marcada en porcentajes. **Quitar punto** retira esta indicación. **Cancelar** descarta la vista.
2. Puedes indicar un objetivo concreto, por ejemplo «Encaja la bufanda en el cuello y conserva los ojos». Pulsa **Enviar imagen y mejorar** para autorizar una petición adicional. [DeepSeek Flash](https://api-docs.deepseek.com/guides/vision/) y [NaN Flash](https://nan.builders/docs/api) documentan la entrada de imágenes. Otros servicios deben aceptar contenido multimodal con `image_url` y una URL de datos JPEG. No hay un reintento automático de solo texto.
3. En **Objeto** y **Personaje por piezas**, **Mantener las piezas actuales** protege las piezas por nombre. Puedes desmarcarlo para que el modelo proponga eliminaciones. Si una pieza montada cambia a coordenadas absolutas y queda un pequeño hueco, se intenta recuperar el contacto con el mismo soporte. El editor solo acepta el ajuste si entiende la cara de apoyo y comprueba una mejora medible. En los programas sencillos el modelo puede cambiar líneas por nombre. Los programas con módulos, los retratos clásicos y los escenarios se vuelven a validar como planos completos. Si la propuesta añade problemas de montaje medibles, se conserva el último resultado y el JSON queda disponible para probarlo en local. Si una instrucción nueva falla al reemplazar una pieza, **Conservar la pieza y probar el resto** permite recuperar la línea anterior y comprobar los demás cambios. El detector no mide la calidad artística.
4. Si la nueva versión pasa la comprobación, pulsa **Comparar en grande** y desliza el control para ver **Antes** y **Después**. **Volver al anterior** recupera el montaje anterior sin consultar al modelo. Al editar el proyecto por otro medio, vuelve a construir el plano que quieras revisar para que el programa y la captura correspondan al mismo resultado.

### Cambiar de modelo y proveedor

**Endpoint** y **Modelo** se pueden editar antes de introducir la clave. Los campos conservan los cambios durante la sesión de la página. **DeepSeek** recupera los valores iniciales. **NaN Flash** configura el endpoint y el identificador de Flash de ese proveedor. Al recargar se abre siempre la configuración predeterminada. El editor ignora destinos y modelos en la URL de la página.

| Servicio | Endpoint | Modelo |
| --- | --- | --- |
| [DeepSeek](https://api-docs.deepseek.com/) | `https://api.deepseek.com/chat/completions` | `deepseek-flash` o `deepseek-v4-pro` |
| [NaN Flash](https://www.nan.builders/es/docs/models) | `https://api.nan.builders/v1/chat/completions` | `deepseek-v4-flash` |
| [OpenRouter](https://openrouter.ai/docs/api_reference/overview) | `https://openrouter.ai/api/v1/chat/completions` | Copia el ID completo del catálogo, incluido el prefijo del proveedor. |
| [Ollama en el mismo equipo](https://docs.ollama.com/api/openai-compatibility) | `http://localhost:11434/v1/chat/completions` | Usa el nombre instalado, por ejemplo `qwen3:4b`. |

El selector de razonamiento y el límite de salida son independientes. [NaN Flash](https://nan.builders/docs/api) empieza con **Sin razonamiento** y solicita `reasoning_effort: "none"`. También puedes elegir **Alto**. La [API nativa de DeepSeek](https://api-docs.deepseek.com/guides/thinking_mode/) usa `thinking.type=disabled` para desactivarlo. Un modelo puede gastar todo su presupuesto antes de escribir el plano. El límite inicial habitual es de 8.192 tokens de salida por petición. Puedes reducirlo a 1.024, 2.048 o 4.096 y ampliarlo a 16.384 o 32.768 en los modelos compatibles. El perfil privado puede elegir otro valor inicial. Subirlo puede aumentar el coste y el tiempo. Si el proveedor omite el desglose de razonamiento, el editor lo indica.

En [Desde cero](dibujo-libre.md#una-petición-o-dos-pasos), **Simple** utiliza un envío y **Máxima calidad** separa bocetos y acabado. Cada paso se confirma explícitamente. El límite del primero cubre las tres propuestas en conjunto. El acabado incluye solo el encargo actual, el dibujo seleccionado y sus medidas y avisos. Puedes abrir el boceto localmente, detenerte o cambiar el límite antes del siguiente envío. Si confirmas dos peticiones con 2.048 de salida en cada una, el máximo solicitado suma 4.096 de salida, más las dos entradas.

Cuando un programa falla, el editor comprueba primero los montajes en local. Puede separar un terminal anidado en una varilla, completar `open(top)` en un perfil, quitar un separador duplicado y ajustar un detalle pequeño al contorno de su soporte. El editor enumera los cambios y mantiene los huecos explícitos.

Si el montaje tiene avisos, abre **Revisar el montaje**. Elige una pieza para verla resaltada en el taller y localizar la línea que la crea. Las distancias son aproximadas. Un hueco puede formar parte del diseño y puedes conservarlo sin cambiar el programa.

Si quedan líneas inválidas en una respuesta directa de piezas, **Corregir · 1 petición** permite enviar al mismo destino y modelo hasta ocho líneas rechazadas, el diagnóstico y la lista de identificadores. No se incluyen las demás líneas, el título, la descripción inicial ni una imagen. Es una nueva petición que puede tener coste. El editor rechaza los cambios fuera de esas líneas, el borrado y el cambio de nombre de las piezas. Solo aplica la propuesta si compila completa. La respuesta original sigue disponible en **Revisar respuesta en local**. También puedes editar ahí el JSON sin otra llamada.

- Puedes pegar una URL base como `https://proveedor.example/v1`. Al salir del campo aparece la ruta final de Chat Completions. Comprueba el dominio de destino junto a la clave y usa las credenciales de ese servicio. Los proveedores compatibles deben admitir `POST`, autenticación Bearer y una respuesta en `choices[0].message.content`. El modelo debe seguir instrucciones JSON. Otros protocolos como Responses y Messages necesitan un adaptador.
- La web pública exige HTTPS para otro equipo. En la versión local la clave es opcional si el servicio escucha en localhost. Para usar una IP privada con clave sigue los pasos de la sección siguiente. Para Ollama en otra IP también puedes usar **Chat local** con el asistente de Node.
- El proveedor debe aceptar llamadas CORS desde el origen opaco del campo aislado. Un servicio que funciona en la terminal puede bloquear al navegador. Si sucede con OpenCode Go, usa la [conexión local de OpenCode](flash-mcp.md#con-la-sesión-local-de-opencode-go). Las claves y los precios dependen del servicio.

### Privacidad y publicación

Estas condiciones corresponden al formulario manual de la web y de los ZIP. El [perfil opcional de desarrollo](#recordar-el-servidor-de-casa-al-recargar) usa Node en tu ordenador.

- Cada visitante usa su propia clave. El campo y el envío viven en un iframe aislado con origen opaco. La clave viaja en `Authorization` al endpoint visible, sin cookies ni redirecciones. En una creación normal se envían la descripción y la guía de construcción. Al confirmar una mejora se añaden el plano, las indicaciones, los avisos geométricos y un JPEG del visor 3D de hasta 768 × 672. Revisa si aparecen textos o texturas sensibles. El resto de la página, el proyecto completo y el historial quedan fuera de la captura.
- **Recordar en pestaña** mantiene la clave solo en memoria dentro del marco. El campo se vacía al enviar, cambiar de modo o salir del panel. Si está activada la casilla, puedes reutilizar la clave en esa página, incluso al cambiar de modelo dentro del mismo endpoint. Editar el endpoint, recargar, salir de la página o pulsar **Borrar** elimina la clave. Para usarla una sola vez, desmarca la casilla antes de introducirla. Retrovisor no escribe la clave en `localStorage`, `sessionStorage`, el proyecto, la URL o el servidor. Evita ponerla en variables `VITE_*`, archivos publicados, capturas o el texto del encargo.
- Usa una clave independiente y revocable en una copia de confianza. Una página manipulada, extensiones con acceso al navegador o una captura de red de las herramientas de desarrollo pueden revelar secretos. Evita compartir HAR y trazas con cabeceras reales. Consulta las recomendaciones de [OWASP sobre almacenamiento en el navegador](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).
- Para publicar, sirve **solo el contenido de `dist/`** en la raíz de un sitio HTTPS. En un dominio público basta con `/es/?studio=ai`. No inicies un proceso de IA en el servidor. La interfaz web omite la búsqueda de servicios locales. La entrada de clave se desactiva en páginas no seguras o incrustadas dentro de otra web.
- Evita scripts de terceros, analítica y grabación de sesiones. Si el host usa [CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src), incluye los endpoints HTTPS que quieras admitir en `connect-src` y comprueba la política que hereda el marco. Cada marco restringe su propia conexión al endpoint seleccionado. Evita que otros sitios incrusten la página con `frame-ancestors 'none'` como cabecera HTTP. Si la red o [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) bloquean el envío, usa la opción de copiar y pegar. La aplicación nunca reenvía la clave mediante un proxy.
- Comprueba cada despliegue con una clave inventada y el inspector de red. Con los valores iniciales, tras el preflight debe verse un único POST a DeepSeek, un rechazo de autenticación y el campo vacío. Pulsa **Borrar** para descartar también la clave en memoria. Verifica los tres perfiles sin credenciales reales con `npm run test:e2e -- tests/e2e/deepseek-direct.spec.js`.

## Recordar el servidor de casa al recargar

Desde una copia de desarrollo puedes usar un [archivo de ejemplo](examples/retrovisor-local.env.example). Guárdalo como `.retrovisor/.env` dentro del repositorio, fuera de `public`, e indica la URL de tu servidor, el ID y una clave exclusiva de ese equipo. El archivo queda en texto claro y Git ignora la carpeta completa. Limita la lectura a tu usuario. Si usas otro equipo de la red, marca `RETROVISOR_LOCAL_TRUST_HTTP=true` únicamente si aceptas el envío por HTTP sin cifrar. Para un servidor sin clave en el mismo ordenador puedes usar `http://127.0.0.1:8080/v1`. De los proveedores de internet se admiten dos, por su dirección exacta y siempre con clave: `https://api.nan.builders/v1` y `https://api.deepseek.com`. Para nan.builders se usa primero `NAN_API_KEY`, si está en el archivo, y así no hay que borrar la clave de tu servidor de casa. Cada generación gasta la cuota de esa clave.

Ejecuta `npm run local` y abre [AI con el reto del autómata](http://127.0.0.1:41782/es/?studio=ai&provider=deepseek&reto=sol). La etiqueta **Clave local · .env** indica que Node en tu equipo lee la clave y la añade al enviar a la dirección fija del archivo. La página recibe los ajustes y un identificador de sesión. Solo al pulsar **Ver modelos** o confirmar una generación se contacta con tu servidor. Recargar restaura los ajustes del archivo y no genera contenido. **Usar otra clave** cambia al modo manual, con envío directo desde el navegador. **Local** recupera el perfil. Si cambias la URL, se desactiva el perfil hasta que lo elijas otra vez.

Después de editar el archivo, guarda tu proyecto y recarga la página. Si intentas enviar con los ajustes antiguos, la petición se bloquea. Para quitar la configuración, borra el archivo y recarga. El acceso privado requiere Vite en desarrollo, escuchando solo en este equipo. Queda desactivado en la web compilada, las pruebas automáticas normales, los ZIP y los servidores abiertos a la red. Evita publicar o reenviar el puerto de desarrollo. Las opciones del [benchmark](benchmark.md) se configuran por separado.

## Muse y otros modelos en una red privada

1. Abre la copia de confianza en [127.0.0.1](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=sol) y elige **AI → Mi clave → Local**. No hace falta configurar OpenCode.
2. En **Endpoint** pega la URL base de Chat Completions. Por ejemplo, `http://192.168.1.40:8080/v1`. Revisa la IP y el puerto, confirma la casilla de confianza y usa una clave dedicada. El permiso desaparece al modificar el destino. Un enlace no puede activar esta opción.
3. Pulsa **Ver modelos**. El navegador consulta `GET /v1/models` en ese servidor. Usa la clave del marco si la hay. Esta consulta no pide una generación. Elige un ID de la lista o escríbelo manualmente si el servidor carece de catálogo. Los accesos rápidos rellenan el identificador, sin instalar ni arrancar el modelo. Si el ID falta en la lista, verás un aviso. Puedes usarlo de todos modos si sabes que es un alias.
4. Escoge el razonamiento y el límite de salida. Prueba primero **Bajo**. Para comparar, repite el mismo reto con **Alto** y el mismo presupuesto. Si un nivel produce una respuesta vacía, revisa el desglose de consumo antes de repetir.

| Perfil local | Identificador | Niveles disponibles en el editor |
| --- | --- | --- |
| Muse Glimmer 1.5 | `muse-glimmer-1.5` | Servidor, bajo, medio, alto, muy alto |
| Mistral 5 Nano | `mistral-5-nano` | Servidor, bajo, alto, máximo |
| Cualquier otro | ID devuelto o introducido a mano | El servidor decide |

Si una respuesta local indica otro modelo, el resultado avisa de la discrepancia. Algunos servidores devuelven un alias o usan el único modelo que tienen cargado. Comprueba en tu servidor cuál respondió antes de comparar resultados. El campo aislado o el proceso local comprueban el identificador de la respuesta. Solo el aviso llega al editor.

**Según servidor** omite `reasoning_effort`. Los niveles habilitados para Muse y Mistral proceden de los perfiles de compatibilidad. Verifica qué admite el servidor que está en ejecución. Puedes cambiar de modelo sin perder la clave mientras mantengas el mismo endpoint.

HTTP transmite las credenciales [sin cifrar](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Transport_Layer_Security). Prefiere HTTPS. La excepción local se limita a IPv4 literales de [red privada](https://www.rfc-editor.org/rfc/rfc1918#section-3) con puerto explícito y las rutas `/v1/chat/completions` para generar y `/v1/models` para consultar la lista. El marco restringe la conexión al destino elegido. El proveedor debe admitir las solicitudes del navegador desde el marco aislado. Si la política del servidor o del navegador lo impide, puedes probarlo con el [cliente de benchmark en Node](benchmark.md).

En **Retos** puedes abrir resultados guardados sin clave o preparar un envío nuevo. La serie guardada de Flash se ejecutó a través de OpenCode Go. No uses las credenciales de Go en el formulario de otro servicio.

## El asistente local

En **Chat local** el proceso local de Retrovisor se comunica con el proveedor. Las claves de API de este modo se quedan en ese proceso. Puedes elegir la dirección de Ollama y el modelo en el panel.

La primera vez tienes que vincular el navegador. Abre el enlace que muestra la terminal de `npm run agent:dev` o escribe su código en el panel. Sin ese paso, el proceso rechaza las peticiones que podrían gastar tus claves, aunque vengan de otro programa de tu equipo.

## Conectar con Ollama en otro equipo

1. Ejecuta `npm run agent:dev` en la carpeta de Retrovisor y abre [el editor local](http://127.0.0.1:5176/).
2. Abre **AGENT** y selecciona **Ollama · local**. En **IP o URL de Ollama** escribe la dirección del equipo que ejecuta Ollama. Por ejemplo, `192.168.1.50` usa el puerto 11434. También puedes indicar `192.168.1.50:12000` o `https://192.168.1.50:8443`. Las URL completas sin puerto usan el puerto estándar de HTTP o HTTPS.
3. Pulsa **MODELOS** o Intro en el campo de dirección. Elige el modelo en el desplegable o escribe el nombre completo. Esta consulta solo pide la lista de modelos instalados.
4. Para [diseñar un objeto](objects.md), pulsa **Crear objeto 3D** y describe el modelo. La primera generación correcta guarda la conexión. Esta vía admite modelos sin herramientas ni visión. Ollama debe aceptar respuestas JSON con esquema.
5. Para editar la escena por chat, pulsa **COMPROBAR**. Si aparece **tools ✓**, el chat está disponible y el navegador recuerda la dirección y el modelo. Si aparece **visión ✗**, revisa tú las imágenes. Al recargar el editor vuelve a pulsar **COMPROBAR** antes de chatear.

**Restablecer** borra la conexión guardada. Si el campo está vacío se usa el servidor predeterminado que se muestra como ayuda. Cambiar de servidor inicia un historial separado y conserva la escena. La configuración se guarda en el navegador para la dirección desde la que abriste Retrovisor.

El panel acepta IP privadas, direcciones locales, direcciones de VPN en `100.64.0.0/10` e IPv6 locales entre corchetes. Usa la dirección raíz, sin rutas, credenciales ni parámetros. Si **MODELOS** falla, comprueba que Ollama acepte conexiones desde el equipo de Retrovisor y que el puerto sea accesible en tu red. El editor y el servicio de Retrovisor siguen en el equipo local.

## Proveedores y variables

| Proveedor | Transporte | URL predeterminada | Modelo |
| --- | --- | --- | --- |
| OpenAI | Responses API con SSE | https://api.openai.com/v1 | RETROVISOR_OPENAI_MODEL o gpt-6.2-astra |
| xAI | Responses API con SSE | https://api.x.ai/v1 | RETROVISOR_XAI_MODEL o grok-4.5 |
| Ollama | POST /api/chat y /api/generate para diseños con DeepSeek R1 | http://127.0.0.1:11434 | RETROVISOR_OLLAMA_MODEL (si se omite, COMPROBAR propone el primer modelo disponible) |
| LM Studio | OpenAI-compatible /v1/chat/completions | http://127.0.0.1:1234/v1 | RETROVISOR_LMSTUDIO_MODEL (si se omite, COMPROBAR propone el primer modelo disponible) |

Con [GPT-6.2 Astra](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra) se usa razonamiento medio, un mensaje inicial de desarrollador y `store: false`. El servidor reenvía los elementos cifrados de la respuesta en el mismo turno de herramientas. Puedes cambiar el modelo en el panel o en el entorno. El servidor de Retrovisor necesita una clave de API para este modo. Para usar tu sesión de ChatGPT por separado, abre **OBJETOS CON IA** y copia el prompt.

Las URL se pueden cambiar en el entorno del companion:

- RETROVISOR_OPENAI_URL
- RETROVISOR_XAI_URL
- RETROVISOR_OLLAMA_URL
- RETROVISOR_LMSTUDIO_URL
- RETROVISOR_PROVIDER_TIMEOUT_MS para las peticiones normales
- RETROVISOR_OLLAMA_CONTEXT (8192–65536; predeterminado 16384) para el presupuesto de contexto de Ollama

Las claves del asistente local son únicamente OPENAI_API_KEY y XAI_API_KEY, leídas por el servidor. Ollama y LM Studio no requieren credenciales en sus servidores locales. No se instalan modelos ni se descargan recursos desde Retrovisor.

## Contrato de transporte

streamProviderResponse(provider, model, input, signal) conserva el contrato que usa assistant-runner.js. Para OpenAI y xAI sigue enviando input y herramientas a /responses. Los adaptadores locales traducen ese input:

- Ollama recibe mensajes system, user, assistant y tool en /api/chat. Las imágenes se envían como base64 en messages[].images.
- LM Studio recibe el formato de Chat Completions en /v1/chat/completions. Las imágenes se envían como partes image_url y las llamadas siguen message.tool_calls.
- Los dos transportes devuelven al runner response.output_text.delta y response.completed. Las llamadas se normalizan como elementos function_call con call_id, name y argumentos JSON.

Una cancelación aborta la petición actual y se propaga como ASSISTANT_CANCELLED. Un timeout produce PROVIDER_TIMEOUT; no existe un fallback automático hacia la nube.

## Comprobación de un modelo

POST /assistant/probe acepta provider, model, checks opcional y timeoutMs opcional. Para Ollama, tanto /assistant/probe como /assistant/chat aceptan el mismo campo opcional `baseUrl`. La dirección se aplica a esa petición y la comprobación se guarda por proveedor, dirección y modelo. Con `checks: ["connection"]` se consulta la lista sin reemplazar una comprobación completa. La comprobación no modifica la escena. La prueba completa incluye estos pasos.

1. conexión y lista de modelos (/api/tags para Ollama, /v1/models para LM Studio);
2. una llamada a retrovisor_probe_echo, una herramienta inocua cuyo resultado se valida;
3. una respuesta con el esquema JSON de prueba, validada después de parsearla;
4. una petición de una imagen PNG mínima con mitad izquierda roja y mitad derecha azul; la respuesta debe identificar ese patrón.

La respuesta devuelve capabilities.tools, capabilities.structuredJson y capabilities.vision. Antes de comprobar un modelo son null; después son booleanos del resultado real de esa combinación servidor/modelo. Una visión fallida incluye manualReviewRequired: true y el panel indica que las capturas necesitan revisión humana. El resultado separa transportAccepted (el servidor aceptó la imagen) de vision (el modelo identificó el patrón); esto no certifica la calidad artística del modelo.

El panel AGENT ofrece selector de proveedor, modelo, botón COMPROBAR y marcas para herramientas, visión y JSON Schema. El botón se puede cancelar y tiene un límite de tiempo; cancelar una prueba no cambia el proveedor seleccionado ni inicia otra petición.

## Artefactos y vistas

Las respuestas de tool_completed pueden incluir artifacts completos. El panel muestra imágenes con mimeType image/* como vista previa y ofrece un enlace para cualquier artifact con filename o encoding base64/json/utf8. Los datos siguen siendo del agente y se mantienen separados del resumen compacto enviado al modelo.

## Fuentes de protocolo

La forma de los adaptadores locales sigue la documentación oficial:

- https://docs.ollama.com/capabilities/structured-outputs
- https://docs.ollama.com/capabilities/tool-calling
- https://docs.ollama.com/capabilities/vision
- https://lmstudio.ai/docs/developer/openai-compat/chat-completions
- https://lmstudio.ai/docs/developer/openai-compat/tools
- https://lmstudio.ai/docs/developer/openai-compat/structured-output
- https://lmstudio.ai/docs/developer/openai-compat/models

## Estado local verificado

La sonda real de Ollama confirmó herramientas y JSON estructurado para Qwen3 `qwen3:4b-instruct-2507-q4_K_M`, pero no confirmó visión. Aún no hay una secuencia real completa de creación, edición, commit y exportación con ese modelo. LM Studio solo tiene validación del transporte simulado; el servicio no está instalado ni disponible en este entorno. Estos datos no implican calidad visual ni equivalencia con un proveedor cloud.


## Límite de contexto de archivos

Para los artifacts JSON, el contenido completo entra en el contexto del proveedor solo hasta 64.000 caracteres. Los JSON mayores se marcan como omitidos en la entrada del modelo, mientras el archivo íntegro continúa disponible en el panel y MCP. Este límite protege el contexto y no altera los bytes del artifact descargable.
