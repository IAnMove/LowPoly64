# Prueba Retrovisor 3D

[![Tráiler de Retrovisor con la reina, el barquero, la abadía y el puesto nocturno](portada.jpg)](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor.mp4)

[Descargar el tráiler de 36 segundos](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor.mp4) · [Descargar el montaje por piezas](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/piezas.mp4) · [Descargar el vídeo vertical del visor](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/visor.mp4)

## Gira la reina sin instalar nada

[Descarga el visor 3D sin conexión](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor-reina.zip) (4,4 MB), descomprime el ZIP y abre **Retrovisor.html** en Chrome o Edge en tu ordenador. El visor contiene los dos modelos exportados y la respuesta original de Flash. No pide una clave. Si el navegador bloquea WebGL, verás una imagen fija y podrás descargar los modelos con JavaScript activado.

[![El visor divide la misma toma del rostro entre las versiones de PSX y PS2](visor.jpg)](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor-reina.zip)

- Pulsa **Comparar** y mueve la línea amarilla. Arrastra la figura para girarla y usa la rueda para acercarte. **Retrato** y **Figura** restablecen el encuadre. **Malla** enseña los triángulos.
- Con el teclado, enfoca la vista 3D con Tab y usa las flechas, +, − e Inicio. También puedes enfocar el deslizador y moverlo con las flechas.
- Elige **PSX** o **PS2** y pulsa **Guardar GLB**. La versión PSX tiene 6.560 triángulos y la PS2, 12.200. Son archivos 3D con texturas integradas. Puedes importarlos en Blender.
- Abre **Ver el plano de Flash** para copiar o guardar el JSON que generó el modelo. Para reconstruir la reina en el editor, abre **AI → Mi clave → Personaje → Usar otro chat sin clave**, pega el JSON y pulsa **Construir en local**.

## Abre la reina en el editor completo

En la beta puedes modificar los personajes, montar escenas y exportar archivos GLB. Retrovisor se ejecuta en tu ordenador. Los enlaces a las escenas funcionan mientras esté arrancado el servidor local.

1. Instala [Node.js](https://nodejs.org/) si te hace falta. Hemos probado la demo con la versión 24. También puedes usar la rama 22 a partir de la 22.12.
2. [Descarga el código actual de `main`](https://github.com/IAnMove/LowPoly64/archive/refs/heads/main.zip) y descomprime el ZIP. Si ya tienes un clon, usa la versión actual de `main`. La descarga de v0.9.0 es anterior a estos retratos.
3. Abre una terminal en la carpeta donde está `package.json` y ejecuta estos comandos por orden.

```sh
npm ci
npm run demo
```

La primera orden instala las dependencias. La segunda abre la demo en español. Si el navegador no se abre, pulsa [Reina exiliada](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2). En Windows, si PowerShell bloquea `npm.ps1`, utiliza `npm.cmd ci` y `npm.cmd run demo`.

- Arrastra el ratón sobre el personaje para girar la cámara. Usa la rueda para acercarte.
- En **Acabado**, alterna **PSX** y **PS2**. Observa el pelo, la diadema y el tejido. En este ejemplo el mapa de la cara pasa de 96 × 96 a 256 × 256 píxeles.
- En **Editar el plano**, abre **Combinar rostros** y **Esculpir rostro**. Cambia la mirada y pulsa **Aplicar en local**.
- Prueba **Exportar GLB** en la barra superior. Si quieres retomar la edición, guarda también el proyecto y el plano en JSON. La iluminación y el cielo pueden cambiar al abrir el GLB en otro programa.

![Comparación de la reina en PSX y PS2, con cámara y plano de partida idénticos](psx-ps2.jpg)

## Prueba otras escenas

Guarda tu trabajo o abre cada enlace en una pestaña nueva. Todas estas demos usan respuestas ya guardadas de DeepSeek Flash.

| Demo local | Algo que puedes probar |
| --- | --- |
| [El puesto de ramen](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=stall&finish=psx) | Acércate a la barra y gira la cámara para mirar el local desde la calle. |
| [La abadía](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=abbey&theme=wisp&finish=psx) | Cambia **Ambientación** entre Gótico, Ánimas, Ascua y Fábula. |
| [El zorro cartero](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=fox) | Busca las orejas, la carta y el bolso en la vista 3D. |
| [La máquina LUNA](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&demo=flash-luna) | Examina el billete, el panel y el sol de latón. |
| [El mercado de flores](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=market&shot=cast&finish=ps2) | Prueba **Añadir postes** y deshaz el cambio para comparar. |

![La misma abadía en cuatro ambientes, con 23 elementos y una cámara fija](abadia.jpg)

Pulsa Ctrl+C en la terminal para cerrar el servidor. La próxima vez basta con `npm run demo`.

## Qué hizo el modelo

La [respuesta original de la reina](../../src/data/psx/flash-portraits.json) ocupa **249 tokens de salida**. Esa cifra corresponde a la respuesta de ese retrato. El texto enviado al modelo y cualquier razonamiento facturado se contabilizan aparte. Flash describió proporciones, expresión, ropa y accesorios. Retrovisor construyó la figura y pintó las texturas a partir del plano.

El [zorro](../../src/data/psx/flash-finishes.json) y la [máquina](../../src/data/psx/object-plans.json) usan instrucciones de geometría. Por ejemplo, la orden de las orejas del zorro define un cono, lo coloca, lo gira y lo refleja para formar un par.

```text
ear=cone(.22,.36,.18) | at(-.28,.94,.02) | rotate(12,0,12) | pair() | paint(#C8552C)
```

Para los vídeos se prepararon los movimientos de cámara, el montaje por piezas y la música. Las escenas son capturas del editor. La toma final de la reina abre el GLB exportado en un visor independiente de Three.js. Esta figura se exportó con 104 mallas y 88 texturas, sin clips de animación.

## Para crear algo nuevo

Desde la reina pulsa **Otra idea**. En el editor completo abre **AI → Mi clave**. Elige **Personaje**, **Objeto** o **Escena libre** y revisa el destino y el modelo antes de introducir una clave propia. Las peticiones nuevas pueden tener coste. También puedes usar **Usar otro chat sin clave**, copiar el encargo y pegar la respuesta en el editor. Algunos planos requieren ajustes. Prueba primero los controles locales y guarda la versión que te guste.

## Cómo se prepara el visor

Para reproducir el paquete desde el código, instala las dependencias con `npm ci` y el navegador de pruebas con `npx playwright install chromium`. Si ya tienes un Chrome compatible, puedes indicar la ruta a su ejecutable con `PLAYWRIGHT_EXECUTABLE_PATH`. Ejecuta `npm run demo:pack`.

El [empaquetador](../../scripts/portrait-demo/package.mjs) compila la aplicación y usa el botón de exportación en ambos acabados. También vuelve a pegar el JSON original y comprueba que el resultado coincide con el modelo PS2. La [prueba del visor](../../scripts/portrait-demo/check.mjs) abre el HTML del ZIP sin red, compara cada mitad de la imagen con su modelo y valida las descargas. Encontrarás el paquete en `artifacts/portrait-demo/retrovisor-reina.zip`.

## Si algo falla

Para [avisarnos en GitHub](https://github.com/IAnMove/LowPoly64/issues), indica qué ejemplo abriste, qué botón pulsaste, qué esperabas ver y qué ocurrió. Añade el navegador y el tamaño de pantalla si falla el encuadre. Oculta cualquier clave, dato de cuenta o dirección privada antes de adjuntar una captura.

[Proveedor y privacidad](../agent-providers.md) · [Personajes PSX y PS2](../ps2-portraits.md) · [Ambientaciones](../psx-realms.md) · [Volver al proyecto](../../README.md)
