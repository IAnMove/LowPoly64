# Reparto retro

Abre **Reparto retro · IA** en la barra lateral o desde **Estudio de personajes**. En inglés se llama **Retro Cast · AI**. Elige un retrato, cambia las opciones y gira la vista con el ratón. **Cara** acerca el encuadre y **Espalda** sirve para revisar la carga y el peinado. Alterna entre geometría completa y ligera en el selector junto a la animación.

**Añadir a la escena** crea un único grupo editable. Selecciona el grupo y pulsa **Editar personaje** para modificarlo, crear una copia o actualizarlo. El historial de la ventana es independiente del historial de la escena. Las partes que mantienen su definición conservan sus retoques manuales al actualizar el grupo. Editar el cuerpo o una prenda puede reconstruir las piezas afectadas. Si has modelado detalles a mano, guarda también la escena completa.

## Plantillas por consola

En **Plantillas** pulsa la portada de N64 o PS1. Desde **Reparto retro** pulsa **Probar** para jugar con el personaje que estás diseñando. Con `npm run agent:dev` también puedes abrir directamente [Isla Bellota](http://127.0.0.1:5176/?studio=n64) o [Andén 07](http://127.0.0.1:5176/?studio=ps1).

| Plantilla | Ambientes | Reparto de ejemplo | Objetivo |
|---|---|---|---|
| N64 · Isla Bellota | Primavera y otoño | Pipa, Pepita, Tilo | Recoge cinco bellotas junto al molino |
| PS1 · Andén 07 | Lluvia y nieve | Vega, Delta, Vera | Recupera cinco cintas antes de salir del andén |

Muévete con WASD, las flechas o tocando el suelo. También puedes tocar una pieza coleccionable para ir hacia ella. **Saltar** y la barra espaciadora activan el salto. **Píxel retro** reduce la resolución del visor. **Reiniciar** repone las cinco piezas. Al cambiar de variante empieza otra partida.

**IA y JSON** permite escribir una descripción, probar **Ejemplo** y pulsar **Sin IA**. Si has seleccionado un modelo de Ollama en **AGENT**, también puedes usar **Generar con IA**. El texto cambia la receta del cuadro inferior. Pulsa **Probar en 3D** para verla. Con otro modelo usa **Copiar guía IA**, añade tu encargo y pega su respuesta en el mismo cuadro.

En el visor hay compañía. Una vecina espera junto al molino y otro viajero en el banco del andén. Dicen una frase cuando te acercas y otra cuando terminas la colección. Los pájaros levantan el vuelo si pasas cerca y vuelven después. El paso del protagonista se ajusta a la velocidad a la que avanza y la cámara lo acompaña un poco. Todo eso pertenece al visor, igual que el clima y el fondo lejano: el GLB y **Añadir escena** llevan el nivel y el personaje.

Para un modelo pequeño basta con indicar la consola. Las claves opcionales `variant` y `cast` permiten variar la escena y el personaje. Si omites `base`, el editor parte del protagonista de esa consola.

```json
{"format":"retrovisor-console","console":"n64","variant":"autumn","cast":{"hair":"braids","jacket":"blue"}}
```

```json
{"format":"retrovisor-console","console":"ps1","variant":"snow","cast":{"base":"vega","jacket":"green","pack":"none"}}
```

Para N64 usa `spring` o `autumn`. Para PS1 usa `rain` o `snow`. El cambio de ambiente sustituye la paleta y las piezas estacionales. Cualquier base del catálogo puede recorrer ambos escenarios.

**Añadir escena** inserta dos grupos editables juntos. Puedes deshacer la inserción en un paso. **JSON** guarda la receta que acepta **Importar JSON**. **GLB** guarda el escenario y el personaje con 16 animaciones. El movimiento de las aspas y del tren, el clima, el fondo lejano y la recogida de objetos pertenecen al visor. Guarda el proyecto completo para conservar los retoques manuales de las piezas.

Las [ocho recetas de prueba](examples/console-llms.json) contienen la petición, el modelo, los campos reconocidos y los tokens de salida. Copia solo el objeto `recipe` para abrir una de ellas. En modo guiado el editor identifica el ambiente, fija los rasgos pedidos y delega las decisiones restantes en el modelo. Para evaluar la guía por separado puedes repetir los encargos sin esa ayuda.

## Tres maneras de diseñar

- **Sin IA** reconoce oficios, cuerpos, colores y accesorios habituales en español e inglés. Prueba «una piloto de Nintendo 64 con gorra, gafas cuadradas, cazadora verde y botas marrones». Si no se reconoce una base, aplica lo que reconozca al personaje actual.
- **Ollama** usa `npm run agent:dev`. Abre [Retrovisor](http://127.0.0.1:5176/), entra en **AGENT**, elige Ollama, escribe la IP de tu equipo con el puerto y pulsa **MODELOS**. Elige un modelo y pulsa **Crear personaje**. En **IA y recetas** escribe el encargo y pulsa **Generar con IA**. Este camino admite modelos con salida estructurada aunque no tengan herramientas de chat. La lista indica qué campos leyó Retrovisor del texto y cuáles eligió el modelo.
- **ChatGPT u otro LLM externo** usa **Copiar guía para LLM**. La guía incluye las bases, valores admitidos, ejemplos, receta actual y encargo. Pega el JSON de respuesta y pulsa **Aplicar JSON**. El editor admite también un bloque de código JSON.

## Recetas que caben en una línea

Para crear una viajera del desierto con mochila de mimbre y un farol basta con elegir su base.

```json
{"base":"nima"}
```

Para crear una mecánica con el cuerpo robusto, una gorra y chaqueta verde, combina la base y las opciones.

```json
{"base":"vera","name":"Duna","body":"psx_heavy","outfit":"jacket","hat":"cap","jacket":"green"}
```

Para probar una maga de aire N64 con trenzas, orejas puntiagudas y una bolsa de correo, usa la versión ligera.

```json
{"base":"luma","body":"n64_round","ears":"point","hair":"braids","pack":"mail","detail":"lite"}
```

Para retocar al personaje que estás viendo, omite `base`. Esta respuesta conserva el cuerpo, la ropa y el nombre y le pone gafas redondas y una coleta baja.

```json
{"glasses":"round","hair":"low_pony"}
```

### Bases disponibles

| Base | Oficio | Silueta inicial | Rasgo característico |
|---|---|---|---|
| nima | Viajera | N64 clásica | Poncho de rayas y farol |
| mora | Botánica | N64 redonda | Hoja, delantal y flores |
| tilo | Piloto postal | N64 clásica | Gafas de aviador y saca |
| vera | Mecánica | PS1 delgada | Gafas cuadradas y herramientas |
| basalto | Capataz | PS1 robusta | Abrigo, parche y ancla |
| luma | Maga | PS1 mini | Sombrero alto y túnica |
| bruno | Marinero | PS1 atlética | Gorra marinera y abrigo |
| rio | Montañista | N64 redonda | Gorro y esterilla |
| ciro | Buzo | PS1 delgada | Depósitos de aire |
| nova | Guardabosques | PS1 atlética | Coleta blanca y cinta |
| pipa | Guardiana del molino | N64 redonda | Gorro de bellota, pétalos y semillas |
| vega | Técnica de señales | PS1 delgada | Auriculares, chaqueta de vuelo y radio |

Los valores válidos se generan desde [el catálogo del editor](../src/modules/character-studio/cast/catalog.js). El modelo elige atributos y Retrovisor construye el volumen y lo acopla al esqueleto. La biblioteca usa formas originales y una paleta fija. Una pieza que todavía no esté en el catálogo requiere modelado adicional. Los estilos son interpretaciones visuales de las consolas.

## Exportar

- **GLB** incluye la geometría y las 16 animaciones. Prueba la marcha, el salto y el saludo para comprobar si los accesorios se cruzan con la ropa.
- **PNG 8×8** genera una imagen transparente de 1024 × 1024 píxeles. Cada celda mide 128 × 128. Las columnas avanzan por ocho instantes de la animación elegida y las filas giran la cámara 45° desde la vista frontal. Para un ciclo reproduce una fila de izquierda a derecha.
- **JSON** guarda las decisiones del diseño. El importador admite el archivo `.cast.json`, el objeto corto con `base` y el grupo completo. Para conservar cambios en los vértices, exporta el grupo completo o guarda la escena.

## Para agentes y MCP

Lee `get_character_capabilities`. Busca con `search_character_catalog` y `{"engine":"cast","query":"mecánica"}`. Otra opción es enviar directamente a `build_character_draft` los siguientes argumentos.

```json
{"operation_id":"piloto-01","recipe":{"cast":{"base":"tilo","jacket":"green"}}}
```

Usa el identificador devuelto en `render_character_views` y `evaluate_character`. Para retocar, manda `patch_character_draft` con la revisión actual, una operación nueva y los campos modificados.

```json
{"draft_id":"draft_REEMPLAZAR","expected_revision":0,"operation_id":"piloto-02","patch":{"cast":{"belt":"lantern","hat":"cap"}}}
```

Vuelve a revisar las vistas. Usa `commit_character_draft` para añadir la revisión elegida y `export_character_asset` para exportarla. Para editar un personaje existente empieza con `source_id`. El chat necesita un proveedor que admita herramientas.

## Reproducir las pruebas

- `npm run render:consoles` construye `artifacts/Retrovisor-Consolas.html` y `artifacts/Retrovisor-Consolas.zip` y comprueba las doce combinaciones y una partida sin conexión en Chromium. Usa `npm run render:consoles -- --thumbnails` para regenerar las dos portadas.
- `node scripts/test-console-ollama.mjs` compara cuatro encargos guiados por modelo. Añade `--direct` para probar solo la guía y el modo JSON. Ambos comandos admiten nombres de modelos como argumentos. Los resultados quedan en `artifacts/consoles/`.
- `node scripts/test-cast-ollama.mjs` ejecuta diez encargos con DeepSeek R1 1,5B y Qwen3 4B. También puedes pasar los nombres instalados como argumentos. Los criterios de cada caso se declaran en el script. Se guarda la respuesta, las decisiones fijas y las diferencias en `artifacts/cast/ollama.json`.
- `node scripts/render-cast.mjs` genera las dos calidades de cada personaje, reabre los GLB y los JSON y registra el movimiento de las mallas en `artifacts/cast/checks.json`. Añade `--thumbnails` para actualizar los retratos del catálogo con los modelos verdaderos.
- `npm run test:e2e -- tests/e2e/cast-studio.spec.js` comprueba el editor, las descargas, las recetas, los cambios manuales, el historial, el guardado y las herramientas de agente.
