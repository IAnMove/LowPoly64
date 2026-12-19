# Duelo de modelos 3D · RV-01

Para comparar nuevos modelos sin recurrir al catálogo, usa [RV-02 · Doce encargos desde cero](benchmark/rv-02.md). Esta página conserva las pruebas originales de RV-01.

Cuatro encargos comunes, un encargo distinto por modelo y una prueba adicional con una oportunidad de corregir. En la galería puedes girar el modelo, votar a ciegas y comprobar cada requisito por separado. Tras revelar los nombres, **Resultados → Ficha** muestra el encargo, la respuesta original, los cambios de Retrovisor y los archivos descargables.

## Dos formas de probarlo sin gastar

**En el editor** abre **AI → Mi clave → Retos**. Selecciona un encargo de RV-01 y pulsa **Abrir Muse 1.5** o **Abrir Flash 4.1**. Para el caracol puedes elegir el primer intento o la corrección. Un plano válido se abre en una escena editable. Ctrl+Z recupera la anterior. Si falla, verás el error y podrás editar la respuesta. **Usar este reto** solo prepara el texto, el tipo de encargo y el estilo. Mantiene tu proveedor y espera a que decidas enviar.

Con el ZIP local descomprimido ejecuta `node scripts/preview-deepseek.mjs` y abre [el vendedor de amaneceres](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=sol) o [el guardacostas](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=faro). Desde una copia del repositorio ejecuta antes `npm ci` y `npm run build`.

**Para recrear la galería a ciegas** necesitas el repositorio, Node 22.12+ o 24 y Chromium. Desde la raíz ejecuta los siguientes comandos. Si ya tienes un Chrome compatible, puedes indicar su ruta en `PLAYWRIGHT_EXECUTABLE_PATH` y omitir la instalación de Chromium.

```sh
npm ci
npx playwright install chromium
npm run benchmark:demo -- --out duelo
npm run benchmark:verify -- duelo
```

Abre `artifacts/benchmark/duelo/Retrovisor-Benchmark.html` en un navegador con WebGL 2. El HTML contiene los modelos, el visor y las capturas. No requiere servidor ni conexión. Cada ronda mezcla las posiciones A y B. Tras revelar los modelos, el menú **Razonamiento** permite comparar los dos con el mismo ajuste sin alterar los votos iniciales. Puedes votar con A o B y avanzar con las flechas. En **Valorar cada requisito** deja un guion si prefieres no puntuar. Los votos se borran al recargar o reiniciar. Puedes descargarlos tras revelar los modelos. El archivo conserva tanto la letra que viste como la identidad real de cada lado.

En la misma carpeta encontrarás las láminas JPEG, `results.json` y `Retrovisor-Planos.zip`. Los TXT sin sufijo contienen las respuestas originales, incluidos los errores. Los archivos `.taller.txt` son programas normalizados y los `.combinado.json` aplican la segunda respuesta al programa original. El cielo y la cámara del editor pueden cambiar al abrir un GLB en otro visor.

## Primera edición · 18 y 19 de diciembre de 2026 UTC

La primera edición se hizo con Muse Glimmer 1.5 en una RTX 4090 local y DeepSeek V4.1 Flash a través de OpenCode Go. Se eligió el ajuste más útil de cada modelo después de probar ambos. Las cuatro filas permiten ver también los dos ajustes iguales. Es una prueba de desarrollo con pocos ejemplos.

| Modelo y ajuste solicitado | Automáticos | Con una elección | Sin respuesta legible¹ | Entrada | Salida | Mediana² |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Muse Glimmer 1.5 · bajo | 4 / 4 | 0 | 0 | 6.077 | 5.864 | 10,0 s |
| DeepSeek V4.1 Flash · desactivado | 3 / 4 | 1 | 0 | 5.697 | 3.438 | 10,0 s |
| Muse Glimmer 1.5 · desactivado | 1 / 4 | 0 | 0 | 6.077 | 28.503 | 24,0 s |
| DeepSeek V4.1 Flash · bajo | 1 / 4 | 0 | 2 | 2.345* | 14.622* | 56,4 s |

¹ Fallos de transporte o cuerpos ilegibles. Un límite de generación agotado se registra aparte. Tres peticiones de Muse con desactivación solicitada y una de Flash en bajo alcanzaron 8.192 tokens en estos cuatro retos. El servidor puede ignorar un ajuste. Cinco interrupciones adicionales sin plano figuran en el informe y quedan fuera de la tabla.

² Tiempo hasta recibir una respuesta terminada con texto. No incluye el render. Las dos últimas medianas tienen una sola observación. El asterisco indica datos parciales en dos de cuatro peticiones. El razonamiento comunicado ya cuenta como salida. Los tokenizadores y equipos son distintos. Los tokens no equivalen a dinero.

**Qué se ha medido.** Un automático necesita un plan válido tras el procesamiento local y un GLB exportado. El criterio asistido admite una única propuesta explícita del editor y queda fuera de los automáticos. Los cuatro montajes principales de Muse y los tres de Flash necesitaron algún ajuste local. Tras examinar las respuestas mejoramos el lector de planos y las volvimos a ejecutar sin cambiar su texto. Con el lector inicial se montaban dos de Muse y uno de Flash. No extrapoles el porcentaje a encargos inéditos.

- **El vendedor de amaneceres** dio dos objetos distintos con un clip de animación cada uno.
- **Correo aéreo** dejó piezas separadas en ambos personajes. El oficio se entiende mejor al ver el sobre de Muse.
- **El último ferry** de Flash necesita aceptar la cámara propuesta. Se ven el muelle y el letrero, pero falta el barco.
- **La cartógrafa** usa la misma base paramétrica en ambos casos. Cada modelo decide proporciones, expresión, colores y accesorios. Los encargos de taller y la mascota se construyen por piezas.
- **Estilo libre** pide una guitarra abisal a Muse y una moto de reparto de setas a Flash. Los dos montajes tienen problemas de silueta. No puntúan.
- **El guardacostas** se pidió tras los ajustes del lector. Ningún primer programa compiló. Cada modelo recibió su propio programa y diagnóstico para proponer hasta ocho cambios. Muse sustituyó dos líneas con 317 tokens de salida y construyó un caracol con una linterna animada. Quedaron avisos de contacto. Flash usó 300 tokens y propuso una forma inexistente, `shaft`. Ambos primeros intentos se conservan.

![Montajes del vendedor de amaneceres, el correo aéreo, el ferry y la cartógrafa](benchmark/rv-01.jpg)

![Los encargos libres y la corrección del guardacostas](benchmark/rv-01-extras.jpg)

Los [encargos versionados](../src/modules/agent/benchmark.js), las [instrucciones originales](../scripts/benchmark/rv-01-guides.json) y las [respuestas archivadas](../src/data/benchmark/rv-01.json) permiten comprobar el experimento. Cada petición usa únicamente la guía del perfil y el encargo. Los modelos no ven las respuestas de sus rivales, la escena del usuario ni los ejemplos guardados. Las imágenes se renderizan en Retrovisor. Las huellas SHA-256 detectan cambios accidentales y no acreditan por sí solas el origen de una respuesta.

## Dos pruebas posteriores, fuera de la clasificación

Puedes repetirlas desde **AI → Mi clave → Retos → Pruebas adicionales**. Los botones **Abrir** usan las [respuestas archivadas](../src/data/benchmark/rv-01-followups.json) sin enviar peticiones.

- **[Brújula mantarraya](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=mantarraya) → Abrir Muse 1.5**. Con razonamiento alto y límite de 16.384, el servidor local comunicó 1.502 tokens de entrada y 9.197 de salida sin desglose de razonamiento. Tardó 78 segundos. El primer programa produjo 21 piezas y una animación. Retrovisor ajustó el apoyo del indicador. Se reconoce la brújula, aunque la silueta de la mantarraya resulta menos clara.
  - Para ver un problema que el recuento de avisos no refleja, abre **Unir piezas → Apoyar fin en body**. Muse especificó un hueco de 3 cm. La distancia real es de unos 4,57 cm por la inclinación y la forma de las piezas. **Aplicar contacto** acerca las dos aletas y deja intacta la aguja. Puedes comparar y volver al original. Este paso es una edición local voluntaria y queda fuera de la puntuación.
- **[El guardacostas](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=faro) → Corrección por líneas → Abrir Flash 4.1**. Se partió del mismo primer intento de Flash. Enviamos seis líneas con errores junto con sus diagnósticos y los identificadores disponibles. El modelo devolvió seis cambios que permitieron montar 29 piezas y animar la linterna. Las dos antenas se superponen. Esta petición adicional consumió 716 tokens de entrada y 195 de salida. La corrección que recibió el programa completo gastó 1.662 y 300, y falló. El ahorro del 54 % corresponde a esta corrección concreta, excluido el primer intento.

Para explorar el resultado ya montado abre **Revisar el montaje** si hay avisos. Ahí verás las separaciones y los solapamientos detectados. Pulsa una pieza para seleccionarla en el taller y localizar la línea del programa. Los avisos son mediciones geométricas. Una separación puede ser deliberada.

Para un encargo propio, **Corregir · 1 petición** solo aparece cuando el editor identifica un conjunto acotado de líneas con errores en la respuesta del modelo. Requiere una pulsación y usa el mismo destino. El editor rechaza parches que renombren piezas o cambien otras líneas y vuelve a comprobar el montaje antes de sustituir la escena. La revisión manual en local sigue disponible sin coste.

## Probar otro modelo

El panel admite un endpoint compatible con Chat Completions. Para una máquina de tu red abre la **copia local** en `127.0.0.1`, introduce la URL base, elige el modelo y confirma el destino antes de pegar una clave. En **AI → Mi clave → Local** puedes consultar el catálogo con **Ver modelos**, escribir un ID o elegir los ajustes de Muse Glimmer 1.5 o Mistral 5 Nano. Los dos perfiles empiezan en bajo. La interfaz pública sigue requiriendo HTTPS para otro equipo. El servidor del modelo debe admitir las peticiones del navegador. Consulta la [guía de conexión](agent-providers.md).

Para medir una serie completa usa el repositorio. Estos comandos son **simulaciones** que no leen una clave ni usan cuota. La IP es solo un ejemplo.

```sh
npm run benchmark -- --run primera --side a --endpoint http://192.168.1.40:8080/v1 --model muse-glimmer-1.5 --allow-private-http --effort low
npm run benchmark -- --run primera --side b --opencode-go --model deepseek-v4.1-flash --effort off
```

Añade `--send` al comando que quieras ejecutar de verdad. Una serie normal realiza hasta cinco peticiones de 8.192 tokens de salida cada una. Con modelos que razonan puedes usar `--max-output 16384` o `--max-output 32768`. La simulación muestra el techo de la serie antes de gastar. Para que la comparación sea válida, todos los primeros intentos y controles deben compartir el límite. Las grabaciones originales de RV-01 usan 8.192. Las correcciones mantienen su límite propio de 2.048. Para limitarla usa `--case sol` o `--case sol,correo`. Para probar únicamente los cuatro encargos comunes usa `--case sol,correo,puerto,mapa`. La primera llamada rechazada por el transporte detiene la serie. No hay reintentos automáticos. Una conexión interrumpida podría facturarse.

- Sustituye `--opencode-go` por `--endpoint https://tu-proveedor.example/v1` si utilizas otro proveedor. El cliente pide la clave en una entrada sin eco. `--no-key` solo se admite en el equipo local. Evita poner la clave en argumentos o ficheros.
- `--opencode-go` lee la conexión Go ya existente en el almacén local de OpenCode para enviarla a su destino oficial. No modifica la configuración de OpenCode. El modo predeterminado sin `--opencode-go` utiliza el destino que especifiques.
- Si el servidor identifica su respuesta con otro modelo, la consola te avisa. En el visor puedes contrastar el ID solicitado y el devuelto al revelar las identidades. Algunos servidores usan alias y otros ignoran el modelo que se pide. Revisa las discrepancias antes de atribuir una puntuación.
- `--guide current` usa las instrucciones actuales del editor. Para comparar con una columna ya grabada, genera tu serie con `--guide rv-01`. El informe rechaza guías distintas para un mismo reto.
- `--effort` permite `minimal`, `low`, `medium`, `high`, `xhigh`, `max` o `none` para el campo `reasoning_effort`. `--effort off` solicita `thinking.type=disabled`. `--effort default` omite ambos campos. Comprueba qué admite cada proveedor.
- `--allow-private-http` solo permite IPv4 privadas literales con puerto y ruta de API fija. HTTP transmite la clave [sin cifrar](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Transport_Layer_Security). Usa HTTPS cuando esté disponible y una clave exclusiva en redes de confianza.
- Una petición válida guarda instrucciones, texto final, duración y contadores disponibles bajo `artifacts/benchmark/<serie>/<lado>`. Se excluyen cabeceras, campos de razonamiento y diagnósticos arbitrarios del proveedor. Trata los archivos como datos privados hasta revisarlos. Las series y los informes existentes nunca se sobrescriben.

Cuando ambos lados tengan respuestas, genera una comparación. El informe no contacta con los modelos.

```sh
npm run benchmark:report -- --left primera --right primera --out comparacion
```

Para comparar dos modelos locales con el razonamiento en alto puedes preparar las dos series así. Ajusta la dirección y elige los modelos que realmente ofrezca cada servidor. Sin `--send` ambos comandos solo imprimen el plan. Si añades esa opción, el cliente te pedirá la clave sin mostrarla.

```sh
npm run benchmark -- --run prueba-alto --side a --case sol,mapa --endpoint http://192.168.1.40:8080/v1 --allow-private-http --model muse-glimmer-1.5 --effort high --max-output 16384
npm run benchmark -- --run prueba-alto --side b --case sol,mapa --endpoint http://192.168.1.40:8080/v1 --allow-private-http --model mistral-5-nano --effort high --max-output 16384
```

Después de las ejecuciones reales, `npm run benchmark:report -- --left prueba-alto --right prueba-alto --out alto` prepara la galería. Cada lado solicita hasta 32.768 tokens de salida entre los dos encargos. El consumo real se registra por petición.

Para comparar con una grabación usa `--guide rv-01` en las nuevas generaciones y sustituye uno de los lados del informe por `rv-01:base`. La referencia de la izquierda es Muse y la de la derecha es Flash. Por ejemplo, si has probado otro modelo en el lado `a`, puedes comparar con Flash mediante `npm run benchmark:report -- --left primera --right rv-01:base --out contra-flash`. Incluye los mismos cuatro retos para que las cifras sean comparables.

## Prueba adicional y corrección

Para la prueba adicional usa un nombre de serie nuevo y `--case faro`. Cada corrección es opcional, requiere otro envío explícito, tiene un máximo de 2.048 tokens y envía el programa fallido y su diagnóstico al proveedor que selecciones. Conserva el mismo destino, lado, guía, modelo y ajuste. Esta segunda vuelta de la prueba usa el programa completo. El botón **Corregir** del editor usa una petición más corta para las líneas que hayan fallado. Si el primer intento ya se monta, la corrección se rechaza. Solo se admite un programa de taller completo.

```sh
npm run benchmark -- --run reserva --guide rv-01 --case faro --side b --opencode-go --model deepseek-v4.1-flash --effort off
npm run benchmark -- --run ajuste --guide rv-01 --case faro --correct reserva --side b --opencode-go --model deepseek-v4.1-flash --effort off
```

El segundo comando necesita que el primero haya guardado una respuesta real. Para incluirla con el primer lote y su corrección, usa `npm run benchmark:report -- --left rv-01:base --right primera,reserva --fix-left rv-01:correction --fix-right ajuste --out segunda`. Omite `--fix-right` si tu respuesta ya funcionó.

Puedes unir lotes incompletos del mismo modelo y ajuste con comas, sin repetir encargos. `--other-left` y `--other-right` añaden controles con un segundo ajuste. `--interruptions nombre/a,otro/b` conserva peticiones interrumpidas sin respuesta aprovechable. Un informe con series parciales muestra un guion donde falten datos y admite votos solo en los retos presentes en ambos lados.
