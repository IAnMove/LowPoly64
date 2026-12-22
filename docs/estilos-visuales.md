# Estilos visuales

El botón **Estilos visuales** de la barra lateral abre un estudio que viste cualquier modelo con uno de diez estilos. No cambia el modelo ni la escena.

También se abre con una dirección: `/?studio=styles&style=clay&figure=cat`.

## Qué modelos admite

- El objeto seleccionado, la escena entera y el último personaje creado en «Fundir y animar».
- Las figuras del catálogo Retro.
- Un archivo GLB de hasta 25 MB.

El límite es de 90 000 triángulos. Por encima solo funcionan el grabado en tinta y «Sin estilo», que dibujan el modelo con sus propios materiales.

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
