# Retrovisor 3D v0.10.0 · Dibujar desde cero y comparar modelos

**20 de diciembre de 2026** · [Descargar el editor local](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-local.zip) · [Doce prompts para comparar modelos](docs/benchmark/rv-02.md) · [Hoja de evaluación en CSV](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/rv-02.csv)

En **AI → Mi clave → Desde cero** el modelo dibuja las formas, los colores y los detalles. Retrovisor convierte sus trazos en mallas que puedes inspeccionar, editar y exportar. Prueba con una tetera en forma de ballena, una patinadora cargada con un paquete o una parada de tranvía nevada.

## Abrir el editor

Descomprime el ZIP local y, con Node.js 22 o superior, ejecuta `node scripts/preview-deepseek.mjs` en la carpeta extraída. Abre [el editor en español](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek) o [en inglés](http://127.0.0.1:5194/en/?studio=ai&provider=deepseek). Ctrl+C detiene el servidor.

- **Sin clave**. Abre [el puesto de ramen](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=stall&finish=psx) o [el retrato de la reina](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2). Son respuestas guardadas de Flash. Puedes girarlas y descargar el GLB.
- **Con un modelo**. Comprueba el destino, el modelo y el límite de salida. **Simple** usa una petición. **Máxima calidad** pide tres bocetos en una respuesta. Inspecciona los que compilen, elige una pieza y confirma el acabado si quieres hacer la segunda petición. El proveedor puede cobrar por cada envío. [Guía de dibujo](docs/dibujo-libre.md).
- **En tu red**. Con la copia local puedes autorizar una dirección privada de Chat Completions y consultar sus modelos. Usa una clave dedicada. El perfil opcional de desarrollo queda fuera de las descargas. [Proveedores y privacidad](docs/agent-providers.md).

## Qué cambia

- **Construcción**. Secciones, curvas, contornos con volumen, huecos, puntos de apoyo y pintura sobre la superficie. Puedes aislar una pieza, ver qué la oculta y comparar el montaje con el dibujo original.
- **Recuperación**. Si la respuesta se corta, revisa los trazos completos que se hayan podido recuperar. Antes de aceptar una propuesta local puedes ver las piezas que se perderían. Los intentos fallidos con consumo comunicado cuentan en el resumen de la pestaña.
- **Acabados para juegos**. PSX, PS2, PS2+ y PS3 estilizada. Los objetos compatibles admiten atlas de texturas, niveles de detalle y exportación GLB con piezas móviles. [Ejemplos y guía para motores](docs/assets-de-juego.md).
- **Comparación de modelos**. En **AI → Mi clave → Retos** elige **RV-02** para preparar el mismo encargo en distintos modelos. Hay cuatro objetos, cuatro personajes y cuatro escenas. Tres parejas cambian una sola relación espacial. La terminal permite generar una galería 3D a ciegas con resultados por perfil y consumo.

## Cómo interpretar las demos

**RV-02** es una serie nueva para ejecutar. **RV-01** conserva las grabaciones de Muse Glimmer 1.5 y DeepSeek V4.1 Flash del taller anterior. En sus cuatro encargos comunes se montaron automáticamente cuatro respuestas de Muse y tres de Flash con ayuda de los ajustes locales. En la escena del muelle de Flash faltó el barco. Un GLB válido puede omitir lo que pediste. [Ver el método y los límites de RV-01](docs/benchmark.md).

![Cuatro encargos de la comparación anterior RV-01](https://raw.githubusercontent.com/IAnMove/LowPoly64/v0.10.0/docs/benchmark/rv-01.jpg)

Los personajes de **Desde cero** conservan una pose fija y sus escenas son dioramas. Los estilos de consola son acabados artísticos para motores actuales. La función de revisión por imagen requiere un proveedor que admita imágenes.

## Descargas

| Archivo | Uso |
| --- | --- |
| [retrovisor-local.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-local.zip) | Editor y servidor local, sin instalar dependencias de npm. |
| [retrovisor-web.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-web.zip) | Web estática para servir desde la raíz de un dominio HTTPS. Comprueba que `/version.json` indica `0.10.0`. |
| [retrovisor-object-v1.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-object-v1.zip) | [API de objetos para Node](docs/object-api.md) y pruebas de interoperabilidad. |
| [rv-02.csv](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/rv-02.csv) | Prompts, criterios y columnas para registrar las pruebas de cada modelo. |
| [SHA256SUMS.txt](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/SHA256SUMS.txt) | Sumas de comprobación de las cuatro descargas anteriores. |

Para ejecutar comparaciones por terminal usa el código del repositorio con Node.js 22.12+ o 24 y `npm ci`. [Lista de cambios](CHANGELOG.md) · [Versión anterior](https://github.com/IAnMove/LowPoly64/releases/tag/v0.9.0)
