# Proveedores del asistente

El panel **AI** ofrece dos formas de conectar. En la web, cada visitante se conecta desde su navegador al endpoint elegido. La opción inicial es DeepSeek. En una instalación local también se puede elegir **OpenCode Go** o **Chat local** para hablar con el proceso auxiliar.

## DeepSeek Flash con tu propia clave

### Prueba local del sitio estático

Con las dependencias instaladas, ejecuta estos comandos desde la carpeta del proyecto.

```sh
npm run build
npm run preview:deepseek
```

Abre [AI con DeepSeek](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek). El segundo comando solo sirve los ficheros compilados de `dist/` en la interfaz de bucle local. No necesita OpenCode, Ollama, un servidor MCP ni variables de entorno. Para cerrarlo, pulsa Ctrl+C en esa terminal. Con el servidor de desarrollo también puedes añadir `?studio=ai&provider=deepseek` o ir a **AI → Mi clave**.

1. Elige **Escena libre**, **Personaje** u **Objeto**. Prueba «Una vieja estación de montaña entre abetos, con un reloj de cobre y una viajera de abrigo rojo. PS1 al amanecer».
2. Deja **Endpoint** y **Modelo** con los valores iniciales para usar Flash. Pega una [clave de la API de DeepSeek](https://platform.deepseek.com/api_keys) en el campo enmascarado. La API consume el saldo de esa cuenta. Una sesión de OpenCode Go o de un chat no sirve como clave.
3. Pulsa **Crear escena**. Un envío solicita una respuesta a [Chat Completions](https://api-docs.deepseek.com/api/create-chat-completion/) con `deepseek-flash` y un máximo de 8192 tokens de salida. Se cobran también los tokens de entrada según las [tarifas vigentes](https://api-docs.deepseek.com/quick_start/pricing). El contador muestra los tokens comunicados por el proveedor. No hay reintentos automáticos. Una petición ya enviada puede facturarse aunque la canceles.
4. Si el plano es válido, Retrovisor lo monta en una escena nueva. Puedes retocar el resultado en local o volver con **Ctrl+Z**. Si un plano JSON tiene errores, puedes corregirlo y pulsar **Construir en local** sin hacer otra petición.

Para probar sin pagar, abre **Ejemplos · 0 tokens**. Son planos ya guardados. También puedes abrir **Usar otro chat sin clave**, copiar el encargo y pegar la respuesta JSON de tu chat. Así solo compartes la descripción y las instrucciones con el chat que elijas.

### Cambiar de modelo y proveedor

**Endpoint** y **Modelo** se pueden editar antes de introducir la clave. Los campos conservan los cambios durante la sesión de la página. **Restablecer DeepSeek** recupera los valores iniciales. Al recargar se abre siempre la configuración predeterminada. El editor ignora destinos y modelos en la URL de la página.

| Servicio | Endpoint | Modelo |
| --- | --- | --- |
| [DeepSeek](https://api-docs.deepseek.com/) | `https://api.deepseek.com/chat/completions` | `deepseek-flash` o `deepseek-v4-pro` |
| [OpenRouter](https://openrouter.ai/docs/api_reference/overview) | `https://openrouter.ai/api/v1/chat/completions` | Copia el ID completo del catálogo, incluido el prefijo del proveedor. |
| [Ollama en el mismo equipo](https://docs.ollama.com/api/openai-compatibility) | `http://localhost:11434/v1/chat/completions` | Usa el nombre instalado, por ejemplo `qwen3:4b`. |

- Puedes pegar una URL base como `https://proveedor.example/v1`. Al salir del campo aparece la ruta final de Chat Completions. Comprueba el dominio de destino junto a la clave y usa las credenciales de ese servicio. Los proveedores compatibles deben admitir `POST`, autenticación Bearer y una respuesta en `choices[0].message.content`. El modelo debe seguir instrucciones JSON. Otros protocolos como Responses y Messages necesitan un adaptador.
- Se exige HTTPS para servicios remotos. Usa la versión local del editor para un modelo que escuche en el mismo equipo. En localhost la clave es opcional. Para Ollama en otra IP puedes seguir usando **Chat local** con el asistente de Node.
- El proveedor debe aceptar llamadas CORS desde el origen opaco del campo aislado. Un servicio que funciona en la terminal puede bloquear al navegador. Si sucede con OpenCode Go, usa la [conexión local de OpenCode](flash-mcp.md#con-la-sesión-local-de-opencode-go). Las claves y los precios dependen del servicio.

### Privacidad y publicación

- Cada visitante usa su propia clave. El campo y el envío viven en un iframe aislado con origen opaco. La clave viaja en `Authorization` únicamente al destino visible. El marco queda limitado a ese endpoint y ese modelo. Se descarta en cuanto editas cualquiera de los dos. La petición contiene la guía del tipo de creación y la descripción. No incluye capturas, historial ni el proyecto abierto. El editor solo recibe el plano, contadores y códigos de error filtrados.
- La clave se retira del campo al enviar, al cambiar la configuración y al salir del panel. No se guarda en el navegador, el proyecto, la URL o el servidor de Retrovisor. No la pongas en una variable `VITE_*`, en archivos publicados, en mensajes, en capturas o en el texto del encargo.
- Usa una clave independiente y revocable en una copia de confianza. Una página manipulada, extensiones con acceso al navegador o una captura de red de las herramientas de desarrollo pueden revelar secretos. Evita compartir HAR y trazas con cabeceras reales. Consulta las recomendaciones de [OWASP sobre almacenamiento en el navegador](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).
- Para publicar, sirve **solo el contenido de `dist/`** en la raíz de un sitio HTTPS. En un dominio público basta con `/es/?studio=ai`. No inicies un proceso de IA en el servidor. La interfaz web omite la búsqueda de servicios locales. La entrada de clave se desactiva en páginas no seguras o incrustadas dentro de otra web.
- Evita scripts de terceros, analítica y grabación de sesiones. Si el host usa [CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/connect-src), incluye los endpoints HTTPS que quieras admitir en `connect-src` y comprueba la política que hereda el marco. Cada marco restringe su propia conexión al endpoint seleccionado. Evita que otros sitios incrusten la página con `frame-ancestors 'none'` como cabecera HTTP. Si la red o [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) bloquean el envío, usa la opción de copiar y pegar. La aplicación nunca reenvía la clave mediante un proxy.
- Comprueba cada despliegue con una clave inventada y el inspector de red. Con los valores iniciales, tras el preflight debe verse un único POST a DeepSeek, un rechazo de autenticación y el campo vacío. Verifica los tres perfiles sin credenciales reales con `npm run test:e2e -- tests/e2e/deepseek-direct.spec.js`.

## El asistente local

En **Chat local** el proceso local de Retrovisor se comunica con el proveedor. Las claves de API de este modo se quedan en ese proceso. Puedes elegir la dirección de Ollama y el modelo en el panel.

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

