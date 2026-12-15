# Retrovisor 3D v0.9.0 · Mundos retro, personajes y objetos articulados

15 de diciembre de 2026

Describe una escena con una frase y abre el resultado en el editor 3D. Puedes mover una pieza, modificar la luz, cambiar la ropa de un personaje o exportar el conjunto a GLB. Los ejemplos guardados funcionan sin cuenta.

![La botánica y el colibrí de cobre en el invernadero de Atocha, con el plano de Flash abierto en Retrovisor](docs/releases/v0.9.0/atocha.jpg)

## Probarlo en tu equipo

1. Descarga [retrovisor-local.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.9.0/retrovisor-local.zip) y descomprímelo. Con Node 22 o posterior, ejecuta `node scripts/preview-deepseek.mjs` en la carpeta extraída. El paquete trae el editor compilado y funciona sin instalar dependencias.
2. Abre [el invernadero de Atocha](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&demo=flash-atocha), [el vendedor](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&demo=flash-actor) o [el objeto articulado](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&demo=flash-luna). Son planos guardados de DeepSeek Flash. Las cifras de consumo corresponden a las sesiones originales. Reproducirlos y editarlos en local cuesta cero tokens.
3. Para un encargo nuevo, abre [AI](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek), elige **Escena libre**, **Personaje** u **Objeto** y escribe una frase. Por ejemplo, «Una estación de montaña entre abetos, con un reloj de cobre y una viajera de abrigo rojo. PS1 al amanecer».
4. Pulsa **Ctrl+C** en la terminal para cerrar el servidor local.

## Usar tu proveedor de IA

En **AI → Mi clave**, revisa **Endpoint** y **Modelo** antes de introducir una clave dedicada. Los valores iniciales de [DeepSeek](https://api-docs.deepseek.com/) son `https://api.deepseek.com/chat/completions` y `deepseek-flash`. El envío sale del navegador hacia el proveedor elegido. El campo aislado descarta la clave al enviar o cambiar la configuración. Cada envío puede tener coste. Los endpoints alternativos necesitan admitir Chat Completions y las solicitudes del navegador mediante CORS.

La opción **Usar otro chat sin clave** permite copiar el encargo y pegar la respuesta JSON. Si el plano necesita una corrección, puedes editarlo y volver a construirlo en local. Consulta la [guía de conexión, privacidad y publicación](docs/agent-providers.md).

## Del plano a la escena

- Elige un acabado retro, ajusta la iluminación, encuadra al protagonista y comprueba qué partes quedan ocultas. En las recetas compatibles puedes comparar el montaje original con las correcciones locales.
- Combina cuerpos y cabezas, cambia las proporciones, la ropa y los accesorios, y comparte personajes entre escenas. Explora las [recetas de personajes y escenarios](docs/retro-director.md) y las [texturas PSX](docs/psx.md).
- Construye mecanismos con piezas identificables, anclajes y pivotes. La [API de objetos v1](docs/object-api.md) permite compilar, inspeccionar, reparar y exportar desde Node. Admite cambios por nombre, vistas previas y GLB animados. El paquete portátil incluye 17 plantillas, 56 componentes y ejemplos para Python y Blender.
- Para evaluar qué construye un modelo por sí solo, consulta las [pruebas con Flash](docs/flash-experimentos.md). Un plano válido puede necesitar ajustes de composición o de geometría.

## Voz y animación

**Bocas y voz** sigue en beta. Reproduce una frase, carga una pista o graba con el micrófono. Exporta una toma en ZIP o un GLB con el movimiento de la boca. El audio se guarda aparte. El cálculo de gestos a partir de una grabación nueva requiere el motor opcional Rhubarb y el servicio local. Consulta la [guía del estudio](docs/speech-studio.md).

Los personajes compatibles pueden usar clips de un [rig de 24 huesos](docs/meshy-rig-analysis.md). El archivo de prueba del donante y el binario de Rhubarb quedan fuera de las descargas.

## Otras descargas

- [retrovisor-web.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.9.0/retrovisor-web.zip) contiene el sitio estático. Publica el contenido en la raíz de un dominio HTTPS y prueba las rutas `/es/` y `/en/`.
- [retrovisor-object-v1.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.9.0/retrovisor-object-v1.zip) incluye el módulo independiente para Node 22 o posterior. Ejecuta `node verify.mjs` desde la carpeta descomprimida.
- [SHA256SUMS.txt](https://github.com/IAnMove/LowPoly64/releases/download/v0.9.0/SHA256SUMS.txt) contiene las sumas de comprobación de los tres ZIP.

## Verificación

`npm run verify` pasó 555 pruebas, la auditoría visual de avatares y la compilación de producción. Las pruebas del flujo de la API directa usan respuestas simuladas y comprueban el destino de las peticiones, el borrado de la clave y la conservación de la escena ante errores. Para repetirlas, instala dependencias con `npm ci`, instala Chromium con `npx playwright install chromium` y ejecuta `npm run test:e2e -- tests/e2e/deepseek-direct.spec.js`.
