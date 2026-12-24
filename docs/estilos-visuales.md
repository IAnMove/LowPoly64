# Estilos visuales

El botón **Estilos visuales** de la barra lateral abre un estudio que viste cualquier modelo con uno de diez estilos. No cambia el modelo ni la escena.

También se abre con una dirección: `/?studio=styles&style=clay&figure=cat`.

## Qué modelos admite

- El objeto seleccionado, la escena entera y el último personaje creado en «Fundir y animar».
- Las figuras del catálogo Retro.
- Un archivo GLB de hasta 25 MB.

Un estilo trabaja con 90 000 triángulos como mucho. Si el modelo tiene más, el estudio prepara una copia aligerada y dice cuántos triángulos tenía y con cuántos se queda. El modelo de la escena no cambia. El grabado en tinta y «Sin estilo» dibujan siempre el modelo completo, con sus propios materiales.

### Por qué pesan tanto y cómo se aligeran

Un personaje creado en Retrovisor suele tener entre 88 000 y 215 000 triángulos. El cuerpo es una parte pequeña. El pelo son unos 5 000 mechones dibujados por los dos lados (50 000 triángulos), y la felpa es la misma piel dibujada cuatro veces, una encima de otra.

`src/modules/reduce/` hace la copia en este orden y para en cuanto cabe:

1. Quita las capas repetidas de la felpa y la segunda cara del pelo. No se pierde forma.
2. Si el pelo sigue ocupando demasiado, quita mechones repartidos por toda la cabeza.
3. Reduce el resto con [Molde](https://github.com/IAnMove/molde-3d), que contrae aristas y comprueba la forma, la silueta, las costuras de la textura y algunas poses. Si no llega con un margen estrecho, prueba con dos más amplios, siempre desde el original.

Molde se ejecuta en el navegador y solo se descarga (0,8 MB) cuando hace falta. `tools/molde/build.sh` vuelve a compilarlo. El máximo de entrada es de 1,5 millones de triángulos.

## Los estilos

`clay` plastilina, `felt` marioneta de fieltro, `tin` hojalata de cuerda, `paper` teatro de papel, `crochet` ganchillo, `porcelain` porcelana y oro, `wood` títere de madera, `shadow` sombras de colores, `engraving` grabado en tinta y `psx` plastilina en una PSX.

Cada uno es un paquete de cinco capas, y cada capa se puede apagar: material, forma, movimiento, luz con decorado y filtro de cámara.

## Cómo funciona

1. `model.js` lee la malla en reposo y anota qué hueso o pieza mueve cada triángulo. Un personaje fundido conserva su atlas. Cualquier otro modelo recibe uno nuevo en `prepare.js`.
2. `bake.js` trabaja en un worker. Saca colores planos sin luces pintadas, quita los ojos dibujados y mide la distancia de cada punto al borde de su color. De ahí salen las costuras, los remaches y las juntas.
3. `actor.js` monta una copia con su esqueleto y sus clips, y `eyes.js` le pone ojos hechos del material del estilo.
4. `surface.js` contiene el sombreador de cada estilo, `sets.js` y `landscape.js` los decorados, y `stage.js` la cámara, las luces y el filtro.

Los textos y los números de cada estilo están en `looks.js`.

## Límites

- El GLB exportado sale sin el estilo, porque otros programas no conocen estos materiales. El estilo se guarda como imagen o como vídeo de ocho segundos.
- Los ojos solo se rehacen en personajes de «Fundir y animar» y del catálogo. En otros modelos quedan como estaban.
- La primera preparación de un modelo tarda unos segundos. Si el equipo va lento, el estudio baja la resolución por su cuenta.
