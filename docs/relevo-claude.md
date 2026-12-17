# Retrovisor · Relevo para Claude y DeepSeek

**Objetivo**. Que un modelo pequeño convierta una petición breve en un diseño 3D original, reconocible y editable con el menor coste por resultado válido. El usuario quiere probar estilos PS1, personajes PS2 y fantasía oscura, y también inventar cosas ajenas a esas estéticas.

## Pega esto en Claude

> Trabaja en Retrovisor. Para ahorrar contexto lee solo hasta «Lista de trabajo» y revisa el estado de Git antes de editar. Hay cambios locales amplios que debes conservar. Empieza por el paso 0 y el primer experimento. Prueba primero las respuestas ya guardadas. Separa el texto original del modelo, las transformaciones del programa y las decisiones humanas. Elige un defecto frecuente, resuélvelo con una operación que sirva en al menos tres casos distintos y enséñame un antes y un después con el mismo texto de entrada. Incluye un caso fallido. No escribas plantillas para los encargos del banco. Los ensayos de pago necesitan mi autorización para el proveedor y el límite de gasto. No publiques nada.

## Criterio de diseño

Una caja, una esfera y mil coordenadas pueden representar muchas cosas, pero describirlas una a una resulta caro y frágil. El punto útil está entre la primitiva y el objeto terminado.

- **DeepSeek decide** la silueta, las partes, sus relaciones, las asimetrías, los gestos y la historia visual.
- **Retrovisor calcula** coordenadas, escalas, uniones, simetrías, repetición, UV, texturas, detalle por distancia, luz y encuadre. Conserva una semilla y nombres de piezas.
- **El artista conserva el control** de los huecos, las piezas suspendidas, las exageraciones y cualquier decisión ambigua. Las propuestas se previsualizan y deshacen en local.

Ejemplo de admisión de una pieza nueva. Un tubo de sección variable que sigue una curva permite hacer un asa, una rama y un cable. Si ya existe un barrido equivalente, primero facilita descubrirlo y usarlo. Un modelo completo de regadera solo resuelve la regadera. Una base anatómica compartida sí ahorra trabajo si se pueden cambiar los volúmenes, el perfil, la postura y los rasgos, y existe otra vía para criaturas.

## 0. No perder el trabajo

1. Ejecuta `git status --short --branch`, `git rev-parse HEAD` y `git diff --stat`. La base al preparar el relevo era `acf7088` en `main`. El trabajo local incluye cambios anteriores y archivos nuevos que no aparecen en `git diff`. No hagas reset, limpieza ni sustituciones en bloque. Si recibes el parche, comprueba primero si ya está aplicado con `git apply --reverse --check ruta-del-parche`. En una copia limpia de la base usa primero `git apply --check ruta-del-parche`.
2. Consulta [personajes PS2](ps2-portraits.md), [ambientes PSX](psx-realms.md) y [API de objetos](object-api.md) según la tarea. Los ficheros bajo `artifacts/` son locales. No dependas de ellos para un clon nuevo.
3. En Windows, con dependencias instaladas, ejecuta `npm.cmd run dev` y abre la URL que imprime Vite con `/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2`. Para la escena usa `/?studio=ai&provider=deepseek&trial=market&shot=cast`. También hay `abbey`, `keeper`, `ysolde`, `cartographer` y `marsh`. Los ejemplos se reconstruyen en local. Evita recargar una pestaña de trabajo con cambios sin guardar.
4. Ejecuta la comprobación corta antes y después. Para validar una entrega utiliza también `npm.cmd run verify` y las pruebas de navegador. Revisa el log de la última ejecución si existe en `artifacts/retro-lab/mundos/ps2-verify.log`.

```powershell
node --test --test-concurrency=2 tests/object-api.test.js tests/agent-workshop.test.js tests/deepseek-direct.test.js tests/retro-realms.test.js tests/retro-compose-view.test.js tests/retro-portraits.test.js
npx.cmd playwright test --project=smoke tests/e2e/retro-portraits.spec.js tests/e2e/retro-realms.spec.js --workers=1
```

**Pendiente de comprobar al pasar el relevo.** Pasaron las 710 pruebas unitarias y la auditoría de las 299 plantillas. El último `npm.cmd run verify` se detuvo al agotar los 30 s de arranque de Chromium en `audit:avatar-visual`, antes de compilar. Con Chrome disponible, repite `npm.cmd run audit:avatar-visual` y ejecuta `npm.cmd run build` por separado. Hay que confirmar el guardado y la reapertura del rostro a resolución nativa, el GLB y la carga desde los selectores de escenas. La primera prueba de reapertura descubrió un valor de halo inválido ya corregido. La segunda encontró una diferencia en una miniatura remuestreada. Se cambió la comparación a todos los píxeles. No declares que una textura sobrevive intacta basándote solo en el tamaño del archivo o en una captura. Consulta los resultados posteriores antes de repetir.

## Qué sabemos realmente

Se usaron respuestas de texto de `opencode-go/deepseek-v4.1-flash` por OpenCode Go. No son pruebas del endpoint NaN del usuario ni de generación a partir de imágenes. Las mallas, las UV, los mapas y las vistas se construyen en Retrovisor.

| Serie histórica | Sin tener que escoger una reparación | Con una decisión local | Sin resolver |
| --- | ---: | ---: | ---: |
| 5 retratos PS2 de 3 encargos | 5 | 0 | 0 |
| 8 intentos de 2 escenas PS2 | 1 | 5 | 2 |
| 25 pruebas de fantasía PSX | 10 | 11 | 4 |

«Sin escoger» incluye normalizaciones automáticas. Un retrato requirió aproximar descripciones de rasgos. El puesto de flores abrió en el sexto intento de esa idea y recibió una propuesta de dos postes. El encuadre y los postes no los dibujó Flash. Son pruebas de desarrollo con guías cambiantes, repeticiones y selección visual. Miden importación, no calidad ni probabilidad de éxito de la siguiente petición.

Hay respuestas seleccionadas en `src/data/psx/flash-portraits.json`, `flash-stages.json` y `flash-realms.json`. Si están presentes, los registros locales `artifacts/direct-deepseek/registro-retratos-ps2.json` y `registro-fantasia-psx.json` incluyen los fallos. Las galerías locales son `retratos-ps2.html` y `fantasia-psx.html`. Conserva siempre el original y etiqueta las intervenciones.

## Primer experimento de Claude · una sesión, cero llamadas

**Pregunta**. ¿Por qué una escena que se entiende al leerla no se puede montar sin ayuda?

1. Crea un reproductor local pequeño que lea los registros disponibles y, como mínimo, las respuestas versionadas. Copia el flujo real de `src/modules/agent/direct-json.js` y `deepseek-plan.js`. Usa `readDirectJSON`, `prepareDirect` y, ante error, `sceneChoices`. No apliques silenciosamente la primera opción. El reproductor debe funcionar sin claves, servidor ni acceso a red.
2. Guarda por prueba el perfil, el texto original, la versión de la guía si existe, la primera ruta de error, los ajustes locales y el resultado. Separa sintaxis, tipo, anclaje, dimensiones, herramienta ausente, composición y espera agotada. Reproducir el texto mide el importador. Para medir otra guía hay que pedir respuestas nuevas.
3. Empieza por filas con medidas ambiguas, posiciones relativas y anclajes. En `scene-line.js`, `scene-rows.js` y `scene-footing.js` investiga si se puede dar un error breve con la ruta, la unidad esperada y dos alternativas. Si hay una sola interpretación segura, normaliza y registra el cambio. Conserva el error en los demás casos. No elimines una pieza desconocida para hacer pasar el contador.
4. Compara los mismos textos con y sin el cambio. Añade tres pruebas positivas de familias distintas y dos negativas, por ejemplo un farol flotante deliberado y dos anclajes con el mismo nombre. Rechaza cambios que desplacen otras partes, cierren un hueco válido o introduzcan geometría fuera de presupuesto.
5. Entrega una tabla de errores recuperados, uno que siga fallando, las vistas antes y después, los archivos y los comandos. Después elige el próximo paso por frecuencia y coste del defecto.

## Lista de trabajo en orden de valor

| Prioridad | Qué revisar y dónde | Resultado verificable |
| --- | --- | --- |
| 1. Qué entiende el modelo | `src/modules/agent/art-direction.js`, `realm-guide.js`, `deepseek-plan.js`. Comparar lo que se ofrece en el prompt con lo que acepta el compilador. | Una consulta de capacidades local. Enviar solo la gramática pertinente y un ejemplo estructural ajeno al encargo. Cada ejemplo debe compilar. Medir caracteres y tokens reales por separado. |
| 2. Operaciones reutilizables | `object-api.js`, `src/modules/objects/workshop.js`, `workshop-forms.js`, `surface-band.js`, `workshop-repair.js`. Inventariar perfiles, revolución, barridos, pares, repetición, bandas y uniones antes de duplicarlos. | Cada operación nueva debe ahorrar instrucciones en tres objetos no emparentados. Dejar una salida a volúmenes y perfiles libres y parámetros continuos. Probar perfiles y caras ocultas. |
| 3. Relaciones persistentes | `scene-rows.js`, `src/modules/retro/layout.js` y `compose-view.js`. Hoy `spot` se expande a coordenadas al importar. | Guardar relación e identificador además de la posición resuelta. Cambiar la anchura de un mostrador, mover una mesa o repetir una columna debe actualizar solo a sus dependientes. Detectar ciclos y respetar ediciones manuales. |
| 4. Personajes diversos | `retro/body-fields.js`, `actor.js`, `portrait-shape.js`, `portrait-paint.js`, `portrait-hair.js`, `tailoring.js`, `wardrobe.js`. | Mantener el cuerpo y variar medidas, cara, pelo y tela independientemente. Verificar ojos, perfil, manos sujetando algo y pies. Para anatomías imposibles usar **Por piezas**. Comparar siluetas sin textura antes de añadir más tocados. |
| 5. Materiales y atmósfera | `retro/kit.js`, `illustration.js`, `realms.js`, `shading.js`, `objects/paint-atlas.js`. | Combinar material físico, pigmento, desgaste, escala de textura y estilo de consola de manera independiente. Cambiar de PS1 a PS2 con un clic manteniendo identidad, pose y colocación. Probar la misma escena con otra paleta sin recolocar nada. |
| 6. Corrección con pocos tokens | `agent/direct-review.js`, `direct-improve.js`, API pública `inspect`, `repair`, `revise`, `renderViews` para objetos. | Proponer un cambio de una pieza con causa y medida. Validarlo, mostrar diferencia y poder deshacer. Si una corrección local basta, no hacer otra petición. Solo enviar imagen si ese modelo admite visión y el usuario confirma. |
| 7. Salida real | `viewport/persistence.js`, `viewport/export.js`, `server/objects/export-glb.js`. | Guardar, reabrir, exportar y comprobar límites, ejes, anclajes, filtros, UV y texturas. El cielo, la niebla y el tratamiento del visor pueden no viajar al GLB. Distinguir exportación de objetos en Node y escenas del editor. |

Las rutas abreviadas de módulos parten de `src/modules/`. Las filas compactas para escenas de **Mi clave** no equivalen a los argumentos ya expandidos de MCP. No envíes una escena a la API de objetos suponiendo que los contratos coinciden.

## Reparto con DeepSeek

Claude mantiene arquitectura, contratos, revisión visual, pruebas, seguridad e integración. DeepSeek puede hacer trabajos cortos e independientes. Entrégale un fragmento, los tipos pertinentes y una condición de éxito. No envíes el repositorio completo. Usa **Copiar encargo** para experimentar sin cambiar el proveedor del editor.

| Tarea pequeña | Instrucción para DeepSeek | Verificación de Claude |
| --- | --- | --- |
| Constructor | «Usa la guía adjunta y mi idea. Devuelve únicamente el plano JSON más corto que conserve la silueta, los apoyos y el detalle distintivo.» | Compilar el original. Si falla, guardar primero el error. |
| Reductor de instrucciones | «Recorta esta guía sin perder nombres, unidades, límites ni el ejemplo válido. Enumera aparte qué quitaste.» | Comparar en encargos nuevos con el mismo presupuesto. |
| Pruebas | «Para esta función y este contrato escribe tres entradas válidas, dos ambiguas y dos que deben ser rechazadas. Explica qué parte no debería cambiar.» | Ejecutar datos como JSON. Revisar cualquier código antes de correrlo. |
| Corrección | «Recibes el identificador, la pieza, su padre, el error y los campos editables. Devuelve solo el cambio mínimo permitido o pide aclaración si hay dos interpretaciones.» | Validar la operación contra el contrato real. Recompilar. Comprobar diferencias fuera de la pieza. |
| Variación | «Mantén medidas, pose y contactos. Cambia la lectura visual mediante sección, línea exterior o material. Devuelve tres propuestas de una línea.» | Descartar simples recolores cuando se pidió otra silueta. |

## Decidir si una mejora merece quedarse

Usa [12 retos inéditos de evaluación](retos-ia-3d.json). Son propuestas pendientes de ejecutar. Al constructor solo le corresponde el campo `brief`, con su perfil y modo. `checks` es la pauta de revisión y `edit` es una prueba posterior. No copies sus soluciones en el sistema. Reserva además tres encargos nuevos que no vea quien diseñe la solución.

- Empieza por O2, P1, P3 y S1. Antes de gastar cuota, comprueba si el vocabulario permite expresar cada idea a mano. Si no se puede, anota la limitación del programa. Si se puede pero el modelo no la descubre, revisa la guía.
- Para un ensayo autorizado fija modelo exacto, versión de la guía, temperatura si se admite, razonamiento, tope y número de llamadas. Compara A y B cambiando **una sola cosa**. Prueba inicial propuesta de cuatro ideas por variante, una petición por idea, sin reintentos ocultos. Registra el razonamiento si el proveedor lo separa. No lo sumes de nuevo si ya forma parte de la salida.
- Mira frente, perfil y tres cuartos. Para escenas añade conjunto y reparto. Puntúa sin ver la variante, un punto por cada uno de los tres requisitos y uno por coherencia de apoyos y legibilidad. Considera válido un 4/4 sin fallo grave de geometría o exportación. Registra también el resultado parcial. Compara las siluetas con iluminación neutra para detectar el mismo molde disfrazado.
- Reporta proporción válida al primer intento, tras ajustes deterministas, tras una decisión humana y tras otra llamada. Para el coste por resultado válido divide todo el consumo de la serie, incluidos errores y reintentos, por sus resultados válidos. Si no valida ninguno, indica cero válidos y el gasto. Deja como desconocido el consumo no informado.
- Para justificar una mejora, exige calidad igual o superior en ideas nuevas con menos coste, o una ganancia visible a coste comparable. Con cuatro pruebas solo hay una señal inicial. Repite sobre el resto y sobre casos reservados antes de afirmar que generaliza.

**Límites de seguridad y de esfuerzo**. Nunca ejecutar texto producido por un modelo, cargar rutas o URL del plano, incluir credenciales en ejemplos o registros, ni hacer envíos automáticos a proveedores. Mantener los límites de tamaño y complejidad. No entrenar las pruebas para ganar la tabla. Si un problema se resuelve con una restricción local, no pedir al modelo que calcule veinte coordenadas.
