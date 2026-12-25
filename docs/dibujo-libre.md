# Dibujar un modelo 3D desde cero

En **AI → Mi clave** elige el tipo de encargo y **Desde cero**. Si ejecutas `npm run local`, [abre el editor con Curvas y siluetas](http://127.0.0.1:41782/es/?studio=ai&provider=deepseek&libre=1&trazo=curves). Para probar sin gastar cuota, pega el JSON del ejemplo en **Revisar respuesta en local** y pulsa **Construir en local**. También puedes usar **Copiar encargo** y pegar el texto en otro chat. Para repetir una prueba pulsa **Descargar trazos JSON** en el despiece. Después usa **Abrir trazos JSON** en la revisión local. El archivo conserva las instrucciones de forma y color. Para reproducir el mismo acabado selecciona el mismo perfil y los mismos gráficos.

En **Taller y catálogo**, la IA puede partir de componentes, personajes paramétricos y composiciones ya hechas. En **Desde cero**, debe entregar por escrito los puntos, cortes, colores y repeticiones de cada pieza. El programa solo acepta datos numéricos e identificadores locales en los trazos. Rechaza referencias a plantillas, archivos, enlaces y programas del taller. El título y el idioma de los nombres de las piezas no eligen su forma ni su textura.

Si usas el perfil privado de desarrollo con `npm run local`, **Mi clave** empieza en **Desde cero → Tinta y volumen**. Puedes elegir otro método y la pestaña recuerda tu elección. Un enlace explícito a una técnica, un reto o una grabación conserva el modo indicado.

## Una petición o dos pasos

En **Creación** elige cuánto quieres delegar al modelo. Ambos modos aceptan objetos, personajes en una pose y dioramas.

- **Simple** pide un dibujo terminado en un envío. Si bajas el límite a 1.024 o 2.048 tokens, el encargo pide menos trazos. Prueba 2.048 con un objeto pequeño y razonamiento bajo. Un dibujo largo puede agotarlos antes de cerrar el JSON.
- **Máxima calidad** pide tres bocetos distintos en una sola respuesta. El límite cubre los tres juntos. Se muestran únicamente los que compilan, con los motivos de descarte del resto. Las miniaturas enseñan el volumen. Compara frente, perfil, planta y tres cuartos. Si dos contornos casi coinciden en las cuatro vistas, el editor lo señala.
- Elige un boceto. Pulsa **Abrir B · 0 tokens** para ver la geometría y conservar las otras opciones. Puedes cambiar la idea en el cuadro de texto antes del acabado.
- En **Afinar el acabado** puedes elegir una pieza en la lista o tocarla en la miniatura seleccionada. Cambia de vista para ver qué porcentaje de su proyección queda a la vista. Las rayas señalan la superficie tapada. La cifra se estima sobre la geometría, sin transparencias ni texturas. El despiece compara de frente el porcentaje visible del boceto y del acabado. Puedes añadir una indicación breve por boceto. Las medidas incluyen todas las copias del trazo. Cambiar de opción mantiene esas notas durante la comparación.
- **Desarrollar boceto B** requiere otra pulsación y admite su propio límite. Envía el texto actual, los trazos elegidos, su tamaño y diagnósticos de contacto y visibilidad. El acabado se integra por identificador. No necesita imágenes. Las otras propuestas se quedan en la pestaña. **Volver a los bocetos** permite probar otra variante tras el acabado.

Un presupuesto de salida por envío deja fuera los tokens de entrada. El razonamiento del modelo puede consumir parte de la salida. Los reintentos son manuales. El resumen de un grupo acumula el consumo que comunican los proveedores, también cuando el editor rechaza un acabado. Cambiar de perfil, descartar el grupo o recargar cierra la comparación. Descarga los trazos que quieras conservar.

**Uso de la pestaña** conserva los totales de entrada y salida por tipo de petición hasta que recargues. Incluye los intentos con consumo comunicado aunque el montaje falle. La suma no distingue precios entre proveedores. Abrir un boceto, recuperar trazos o trabajar con un chat externo no añade tokens al contador de Retrovisor.

Para probar con otro chat usa **Copiar encargo**, pega su respuesta en el campo local y pulsa **Construir en local**. En dos pasos, pega primero un objeto con el campo `sketches`. Tras seleccionar un boceto vuelve a copiar el encargo y pega el objeto con `edits`. No se envía nada desde Retrovisor al usar esta vía.

Si el proveedor informa de que se agotó la salida, Retrovisor puede ofrecer **Revisar … en local**. Recupera solo trazos, cambios o bocetos con el JSON de cada entrada terminado y avisa de que la respuesta es parcial. Si todo el límite se consumió en razonamiento no habrá entradas recuperables.

Si un trazo mal formado impide compilar el dibujo, el editor puede ofrecer un cambio antes de aplicarlo. Revisa las marcas o trazos que quedarían fuera. Cuando falla una sustitución puede conservar el trazo del boceto. **Probar … trazos en local** mantiene la respuesta en la revisión y compila el dibujo propuesto, que puedes descargar por separado. Sin propuesta válida queda disponible el JSON para editarlo.

## Localizar una pieza

Abre **Desde cero → Ver trazos y piezas** y despliega el recuento de trazos. En **Ver dentro** elige una pieza. Las que no se ven bien aparecen primero. Las rayas naranjas señalan la porción tapada por otras piezas en la vista actual. Cambia entre frente, perfil y tres cuartos. El porcentaje se refiere a la silueta proyectada de todas sus copias juntas. La comprobación de ocho vistas avisa también cuando queda tapada una sola copia. **Aislar pieza** muestra el contorno completo y **Ver todo** regresa al montaje. La escena y la exportación se mantienen intactas.

Si pides una revisión, el modelo recibe hasta cuatro pares de piezas que se solapan de frente, el porcentaje tapado y la diferencia de profundidad en centímetros. Es una medición de lo que se ve. Por ejemplo, una pieza interior puede estar bien colocada aunque quede oculta por completo.

## Qué pedir

Describe una silueta que se pueda reconocer de lejos, cómo se relacionan las partes y un rasgo que quieras ver desde un segundo ángulo. Por ejemplo, «Un vehículo de rescate que se pliega como un abanico. Visto de perfil el morro toca el suelo. Ruedas grandes detrás y una cabina suspendida de tela naranja». Para la primera prueba pide una sola idea y evita listas largas de accesorios.

Elige una técnica según la dificultad del encargo.

| Técnica | Lo que explica al modelo | Parámetro de enlace | Guía para las pruebas |
| --- | --- | --- | --- |
| Tinta y volumen | Cómo pintar orlas, dibujos y líneas en las superficies que ha creado el modelo | `paint` | `draw-paint` |
| Puntos de apoyo | Cómo elegir puntos que comparten varias piezas, definir una pose y mover varios trazos en un cambio | `anchors` | `draw-anchors` |
| Volumen por secciones | Cómo dar forma a una masa con varios cortes de anchura y profundidad variables | `sections` | `draw` |
| Curvas y siluetas | Cómo recortar un contorno y dibujar curvas gruesas que cambian de dirección y grosor | `curves` | `draw-curves` |
| Contorno con volumen | Cómo dar profundidad a una silueta irregular conservando sus puntas y entrantes | `contour` | `draw-contour` |
| Relieves y materiales | Cómo colocar marcas sobre una superficie y reutilizar una paleta | `relief` | `draw-relief` |

Las técnicas cambian las instrucciones que recibe la IA. Todas aceptan el mismo formato y puedes combinar los trazos a mano. El selector de gráficos controla el acabado local. Cambiarlo después de construir conserva las decisiones de forma del modelo.

## Probar la sintaxis

El ejemplo es un ejercicio de cinco trazos. El primer volumen se estrecha en el centro. La segunda línea crea un par de curvas con una sola lista de puntos. Las dos siguientes añaden un relieve y un arco de color sobre la superficie del volumen. La última coloca una tapa.

```json
{
  "name": "Ejercicio de curvas",
  "draw": [
    "vaso #176A73 Y 0,0,0,32,28 0,10,0,38,34 0,30,0,22,18 0,41,0,36,32",
    "asa* #DB9E54 path 14,38,0,5 26,35,0,4 28,24,0,4 16,13,0,5",
    "marca #E7BD66 dot@vaso 0,-28 9,9,3",
    "arco #F5DE9C line@vaso 2 -34,-38 0,6 34,-38",
    "tapa #995449 box 0,42,0 35,2,31"
  ]
}
```

Las distancias del dibujo están en **centímetros**, con X hacia la derecha, Y hacia arriba y Z hacia quien mira de frente. Una medida indica la dimensión completa. Para dibujar una esfera de 20 cm usa `ball 0,10,0 20,20,20`. Las mallas del editor y del GLB están en metros. Las rotaciones opcionales van en grados.

Cada línea empieza por un nombre ASCII único que empieza por una letra. Usa `*` al final del nombre para reflejar la pieza alrededor de X = 0. El color admite `#RRGGBB` y un material opcional, por ejemplo `#C48643:metal`. Para reutilizar un color puedes añadir `"palette":{"cobre":"#C48643 metal"}` junto a `draw` y utilizar `cobre` en la posición del color.

| Trazo | Datos después del operador |
| --- | --- |
| `Y`, `B` | De 2 a 8 cortes horizontales de abajo arriba. Cada corte es `x,y,z,ancho,fondo`. Y dibuja óvalos y B secciones rectangulares. |
| `Z` | De 2 a 8 cortes de atrás hacia delante. Cada corte es `x,y,z,ancho,alto`. |
| `path` | De 2 a 16 puntos `x,y,z,diámetro`. El grosor puede cambiar en cada punto. |
| `ribbon`, `ribbonxz`, `ribbonyz` | Curva aplanada con puntos `x,y,z,ancho,grosor`. Elige el plano dominante del trazo. |
| `xy`, `xz`, `yz` | Coordenada del centro en el eje restante y espesor, seguidos de 3 a 24 pares del contorno en el plano indicado. Se cierra automáticamente. |
| `sheet` | Grosor y entre 3 y 24 esquinas `x,y,z` en un mismo plano. El espesor se reparte a ambos lados. Para un pliegue usa dos láminas. |
| `ball`, `box`, `cyl`, `cone`, `ring` | Centro `x,y,z`, tamaño `ancho,alto,fondo` y una rotación opcional `rx,ry,rz`. |
| `pad`, `padxz`, `padyz` | El mismo formato de `xy`, `xz`, `yz`. La pieza se abomba hasta el espesor indicado y se afina hacia el contorno. |
| `dot@pieza` | Un par `u,v` seguido de `ancho,alto,fondo` para un relieve ovalado frontal en una pieza anterior. |
| `stamp@pieza` | Óvalo proporcional con `u,v ancho,alto` en porcentajes. El centro va de −100 a 100 y el tamaño de 1 a 100. El fondo opcional es un porcentaje del lado menor, con un mínimo de 1 cm. |
| `line@pieza` | Grosor seguido de 2 a 12 pares `u,v` para seguir el frente de una pieza anterior. |

Solo `u,v` están en porcentaje del semiancho y el semialto. El centro es `0,0` y los bordes están en −100 y 100. Para repetir una pieza añade al final ` | row 5,4,0,0` para una fila o ` | orbit 6,y,vaso` para una corona. ` | grid 10,4 9,0,0 0,2,-8` hace una cuadrícula de 10 por 4 centrada en la pieza: primero las cantidades, después el paso entre columnas y el paso entre filas. El primer número incluye la pieza original. Se admiten de 2 a 16 copias por operación. El taller aplica sus límites de geometría, longitud y número de piezas también a los dibujos.

### Láminas y huecos reales

`techo #3A6970 sheet 4 0,10,0 40,10,0 40,22,16 0,22,16` define una pieza inclinada con cuatro esquinas. La pintura de `xz` y `padxz` mira hacia arriba, la de `yz` y `padyz` hacia la derecha. La pintura y los huecos de `sheet` siguen el plano de la lámina.

En una caja, un contorno, una lámina o un volumen abombado, añade `| hole` para perforar la pieza de lado a lado. El centro local `u,v` se mide de −100 a 100. El ancho y el alto indican porcentajes completos. Los bordes tienen que quedar dentro del contorno. Se admiten hasta cuatro cortes por pieza. Cuando todos son rectangulares, puedes solaparlos para formar una abertura escalonada. Cada corte debe aportar superficie y el recorte debe quedar libre de islas interiores. Si los cortes apenas se tocan, se rechazan.

Si un hueco circular o rectangular queda dentro del rectángulo de la pieza y roza un borde inclinado, el compilador intenta reducirlo manteniendo el centro y la proporción. Solo se aplica a piezas con un único hueco. Se comprueba cada 2 % hasta una reducción máxima del 20 % y se registra el ajuste. Los polígonos trazados a mano y los grupos de huecos mantienen sus medidas.

- `cruz #416878 box 0,28,0 70,70,8 | hole 0,0 60,18 | hole 0,0 18,60` abre una sola cruz con doce esquinas.
- `marco #C38B41 box 0,28,0 70,48,8 | hole 0,0 76,60` deja una ventana rectangular centrada.
- `chapa #254969 xy 5,4 0,0 60,0 60,50 0,50 | hole -30,0 35` abre un orificio circular de diámetro igual al 35 % del lado corto.
- `ala #228899 padxz 18,5 -32,-12 32,-12 32,12 -32,12 | hole -40,-30 40,-30 0,60` abre un triángulo. Admite de 3 a 12 pares de coordenadas locales en orden perimetral.

Al exportar, el GLB conserva las paredes interiores. `border` puede seguirlas igual que al contorno exterior. La abertura afecta solo a la pieza que lleva `hole`. Comprueba en el perfil que otra masa no la esté tapando.

## Pintar la forma que has dibujado

[Abre Tinta y volumen en el editor local](http://127.0.0.1:41782/es/?studio=ai&provider=deepseek&libre=1&trazo=paint&style=object). El modelo puede pintar directamente en la textura de cada pieza. Quitar las marcas mantiene los mismos triángulos. En **Desde cero · Ver trazos y piezas**, usa **Quitar la tinta** y **Ver con tinta** para comprobar la diferencia sin otra consulta. El taller y el GLB usan la versión visible. El JSON de trazos conserva las marcas del modelo. En el despiece se usan colores planos para que puedas localizar cada pieza.

```json
{
  "name": "Esmalte",
  "palette": { "a": "#336E79", "b": "#17243B", "c": "#F9BE50" },
  "draw": [
    "p a pad 0,10 -16,4 -23,29 -8,46 12,39 23,18 13,5 | border c 5,4 | fill b -60,-35 12,68 54,-40 | ink c 4 -24,-32 6,34 34,-32 | oval c 6,-18 10,13"
  ]
}
```

Antes de la primera barra se usa la cuadrícula global en centímetros. Después de cada barra puedes añadir una marca sobre el frente local. El centro es `0,0`, las esquinas opuestas son `-100,-100` y `100,100`. Las medidas son porcentajes de la dimensión completa.

| Marca | Resultado |
| --- | --- |
| `border c 5,4` | Orla de ancho 5 % a un 4 % del contorno real, incluidos los huecos. Ambas medidas se refieren al lado más corto. Su suma máxima es 50 %. |
| `fill b -60,-35 12,68 54,-40` | Mancha de color de 3 a 12 vértices. |
| `ink c 4 -24,-32 6,34 34,-32` | Línea de ancho 4 % que une entre 2 y 12 puntos. |
| `oval c 6,-18 10,13` | Óvalo centrado en `6,-18` de ancho 10 % y altura 13 %. |

Se admiten hasta 12 marcas y 6 colores de tinta por pieza, en orden de aplicación. Usa identificadores de `palette` o colores `#RRGGBB`. Las piezas reflejadas también reflejan las marcas. Para un adorno con relieve usa `stamp@pieza`. Si el modelo mezcla coordenadas XYZ con las de la pintura, el lector puede proyectar los puntos sobre sólidos sin girar o sobre la envolvente de una curva. Registra la interpretación en los ajustes. Un óvalo independiente, como `lente b oval 0,25 5,2 14,10`, se interpreta como una pieza elipsoidal en centímetros.

## Compartir un punto entre piezas

El modelo decide qué puntos necesita y los coloca en `anchors`. Elige nombres ASCII de hasta 32 caracteres que empiecen por una letra. Admite hasta 48 puntos XYZ en centímetros. Reutiliza `@nombre` para el centro de un sólido o para el principio de un nudo de `path`, `ribbon`, `Y`, `Z` o `B`. Las marcas sobre una superficie siguen usando U,V locales.

```json
{
  "name": "Bifurcación",
  "anchors": {"p": [-18,12,0], "q": [5,24,7], "r": [24,18,4]},
  "draw": [
    "curva #762049 path @p,12 @q,9 @r,2",
    "lamina #ECA44D ribbon @q,4,3 22,35,3,14,4 27,39,9,1,1",
    "union #CCA660 ball @q 12,8,9"
  ]
}
```

Construye el dibujo y pega después `{"anchors":{"q":[11,21,6]}}` en la revisión local. El cambio mueve el nudo intermedio de la curva, el primer extremo de la lámina y el centro de la esfera. El resto de puntos permanece en su sitio. El despiece muestra los puntos que intervienen en cada trazo.

Para una postura asimétrica usa puntos distintos a cada lado. El reflejo `*` siempre se hace respecto al centro global X = 0. Si la cara se desplaza, coloca cada rasgo por separado con `stamp@pieza`. Por ejemplo, `ojo #392833 stamp@cara -35,25 18,16` usa el 18 % del ancho y el 16 % del alto. En `dot@pieza` las medidas se indican en centímetros. El editor señala los relieves que superan a su soporte. El cálculo de `stamp` usa la medida declarada antes de rotar un sólido o la envolvente de los puntos de control de un trazo.

## Evaluar lo que se generó

1. Abre **Desde cero · Ver trazos y piezas** y compara el JSON con la lista de cambios. Toca una pieza en el despiece para ver el trazo que la generó, o avanza con el deslizador. Puedes aislar la pieza y editarla en el taller. El despiece usa colores planos para distinguir las piezas y deja intacta la escena principal. El lector resuelve algunos errores como valores agrupados de otra forma o repeticiones idénticas. Un error que no se puede interpretar se devuelve con la línea problemática. Si se repiten varios rectángulos con espesores imposibles o hay varios polígonos con espesores negativos, el lector puede reconocer un dibujo plano sin profundidad. Conserva los puntos XY y asigna profundidad por capas. El despiece enumera esas decisiones. Esta interpretación produce un bajorrelieve.
2. En personajes y objetos, Retrovisor puede mover grupos próximos para ponerlos en contacto y adelantar detalles enterrados. También puede reducir espesores si en varias siluetas pintadas y coplanares el grosor parece repetir la coordenada vertical. Solo conserva el cambio cuando recupera un detalle oculto sin ocultar otra pieza ni romper un grupo. Es una estimación. Compara el dibujo original y el ajustado para decidir cuál usar. Ambos usan la misma interpretación del texto. En los dioramas el programa conserva las distancias entre las piezas.
3. Gira el modelo y míralo de frente, por detrás y de lado. La prueba de visibilidad estima qué piezas tienen alguna copia oculta desde ocho direcciones. Omite las que son demasiado pequeñas para medirlas. Una pieza interior puede estar oculta a propósito. Cero avisos geométricos no garantiza que el dibujo se parezca al encargo.
4. Si necesitas corregir la intención, edita las coordenadas y vuelve a construir gratis. Pedir una revisión al proveedor sí implica otra petición. Guarda el programa del taller para conservar los desplazamientos locales y exporta el GLB para examinar las mallas.

## Mejorar con un modelo que solo admite texto

Abre **Mejorar** en un dibujo y escribe qué te cuesta reconocer. Por ejemplo, «La pose parece de reposo. Quiero que se lea la carrera desde lejos». Revisa **Ver texto y plano que se enviarán** y pulsa **Mejorar sin imagen**. Se envían las instrucciones, el encargo si lo había, el dibujo, las medidas disponibles y tu indicación. Si marcas un punto, se incluyen sus coordenadas y el nombre de la pieza si se conoce. La captura se queda en el equipo. Para enviarla hace falta marcar **Adjuntar la captura al plano** y pulsar **Enviar imagen y mejorar**.

El modelo puede proponer solo los trazos modificados. Los desplazamientos de contacto y relieve se expresan en centímetros. **Mantener las piezas actuales** protege identificadores y copias. Al separar una pareja simétrica, si falta el remate de un extremo y se reconoce un único punto de contacto, el editor conserva la copia y registra el cambio. Ante una pérdida ambigua, se conserva la versión anterior. Revisa el antes y el después y usa la opción de volver si prefieres el primer resultado.

Esta vía genera modelos estáticos. Un personaje se dibuja en su pose y una escena se compone como un diorama. El formato no infiere un esqueleto, una cara anatómicamente correcta ni una animación.

## Comparar modelos

Usa el mismo encargo, acabado y técnica para ambos proveedores. Guarda la primera respuesta incluso si falla. Apunta por separado el coste de entrada y salida, si se pudo abrir, los cambios locales, la fidelidad al encargo y los fallos visibles al girar. Separa cualquier mejora posterior de esa primera comparación.

```sh
npm run benchmark -- --run curvas --side a --case sol --guide draw-curves --endpoint http://127.0.0.1:8080/v1 --model modelo-local
```

El comando prepara la prueba. Para enviarla sigue el procedimiento de autorización del benchmark. La opción de dibujo rechaza un programa de catálogo incluso si ese programa sería válido en el editor convencional.
