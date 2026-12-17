# Escenas de fantasía PSX con Flash

También puedes combinar cualquiera de los cuatro ambientes con **Gráficos → PS2 · Pintado**. La [guía de personajes y escenas](ps2-portraits.md) explica el encuadre del reparto, los puestos con personas a ambos lados y los controles de cara y vestuario.

Entra en **AI → Mi clave → Escena libre**. En **Ambientación** puedes dejar que el modelo elija o indicar un tratamiento antes de escribir. Una prueba local carga una respuesta de texto guardada. No necesita clave ni consume cuota.

1. Abre **Abadía en ruinas** desde el selector de ejemplos y pulsa **Probar · 0 tokens**.
2. En el resultado elige **Ánimas**, **Ascua** o **Fábula**. Cambia **Fondo** a **Salón abovedado**. Compara las capturas con la misma cámara.
3. **Recuperar inicial** devuelve la luz y el entorno de partida y mantiene el acabado actual. **Volver al anterior** deshace el último cambio local. **Editar el plano** permite cambiar las piezas.
4. Para generar otro proyecto escribe tu idea y usa tu proveedor, o pulsa **Copiar encargo** y pega la respuesta en **Construir en local**. Comprueba el dominio de destino antes de usar una clave. Una generación nueva sí puede tener coste.

Con el servidor de [prueba local](agent-providers.md#prueba-local-del-sitio-estático) puedes abrir directamente [la botica](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=apothecary), [el santuario](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=shrine), [la escriba en un interior](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=scribe&horizon=vault) y [el barquero](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=ferryman). Un enlace con `trial` reproduce la grabación. Los parámetros opcionales `theme`, `finish` y `horizon` solo aplican cambios locales.

## Elige el ambiente sin encerrar al modelo en una plantilla

| Ambiente | Qué aporta Retrovisor | Una idea para pedir a Flash |
| --- | --- | --- |
| Gótico · `gothic` | Pizarra azul, vino tinto, latón, luna de sangre y murallas | Una vendedora de manuscritos vigila el último puesto abierto en un barrio de puentes. |
| Ánimas · `wisp` | Pátina verde, luces turquesa y bruma entre ramas | Un pescador ilumina el camino de piedras que desaparece bajo un lago. |
| Ascua · `cinder` | Hierro, obsidiana y una caldera con ríos de lava bajo el eclipse | Dos relojeros reparan una esfera de cobre en lo alto de un risco. |
| Fábula · `fable` | Piedra de miel, esmalte violeta y oro al atardecer | Una mensajera espera en el embarcadero de un pueblo suspendido sobre las nubes. |

Un ambiente proporciona pigmentos y valores iniciales de luz, cielo y clima. El modelo decide qué piezas existen, cuánto miden y dónde van. Puede sustituir campos concretos del mundo, por ejemplo elegir nieve en vez de estrellas. Cambiar de ambiente recalcula las superficies y los detalles que dependen del estilo. Conserva los objetos editables, los colores explícitos del plano, la cámara y el dibujo elegido. **Fondo** sustituye solo el horizonte. El salón abovedado oculta el cielo y los astros.

**Acabado → PSX** aplica una trama ordenada de color reducido a las texturas y al cielo. Se puede combinar el mismo entorno con los otros acabados. Los fondos son panoramas procedurales lejanos. Para recorrer una torre, exportarla o colocar una puerta en ella, pide sus piezas en primer plano. El GLB guarda las mallas con sus materiales. Para recuperar cielo, atmósfera y controles del editor, guarda también el proyecto de Retrovisor.

## Qué escribe el modelo

Este ejemplo mínimo es didáctico. Pégalo en **Escena libre** para construir la escena sin usar una API.

```json
{
  "era": "ps1",
  "ground": "paving",
  "world": { "theme": "gothic", "art": "psx", "weather": "rain" },
  "camera": [2, 1.7, 5.4, 0, 1.35, -0.5],
  "fov": 44,
  "items": [
    "arch 0 0 -2.6 4.8 3.8 1 crown=point infill=shelves stock=vials surround=wall",
    "banner -1.65 1.3 -2 0.6 1.8 .12 material=damask",
    "counter 0 0 -1.1 2.7 1 .8 label=C",
    "candle top:C -.7 .2",
    "vial top:C -.2 .1 color=#67e7bd",
    "tome top:C .5 0",
    "lathe 1.8 0 -.5 profile=.4:0,.28:.2,.2:.95,.32:1 label=P material=patina",
    "lantern top:P 0 0"
  ],
  "actors": [{ "x": -0.9, "z": 0.35, "yaw": 132, "pose": "offer", "hat": "hood", "prop": "vial", "gear": ["cape","belt"] }]
}
```

- Una línea empieza con `tipo X baseY Z`, opcionalmente seguida de `ancho alto fondo` y opciones `clave=valor`. Metros, Y hacia arriba, +Z hacia el espectador y grados. En una línea abreviada **la segunda cifra es la altura del pie de la pieza**, incluso en una caja.
- `top:C u v` sustituye las tres coordenadas y usa una pieza anterior con `label=C`. Los valores de −1 a 1 recorren el espacio disponible, respetando la orientación. Cero centra la pieza. En apoyos planos compatibles también se puede usar `front`, `back`, `left` o `right`.
- `lathe` gira un perfil de dos a dieciséis pares `radio:altura` alrededor de Y. Empieza en altura 0. En vez de describir cada triángulo, define la curva con pocos cambios de radio. Para apilar, usa un borde superior horizontal de radio positivo.
- Los términos de fantasía de la petición o la selección explícita del ambiente activan una guía corta para el modelo. Las filas se convierten en el JSON del editor y siguen los mismos límites y comprobaciones. No se ejecutan scripts ni se cargan imágenes remotas.

En MCP usa `compose_set` con objetos de parámetros normales. El formato corto es una comodidad del importador de **Mi clave**. Las relaciones de estas filas se resuelven al importar. El plano editable conserva las posiciones calculadas. Por ejemplo, las dos últimas piezas del ejemplo equivalen a lo siguiente.

```json
{
  "era": "ps1", "world": { "theme": "gothic", "art": "psx" },
  "items": [
    { "kind": "lathe", "x": 1.8, "y": 0, "z": -0.5, "profile": [[0.4,0],[0.28,0.2],[0.2,0.95],[0.32,1]], "label": "P", "material": "patina" },
    { "kind": "lantern", "x": 1.8, "y": 1, "z": -0.5 }
  ]
}
```

## Correcciones y límites

Las erratas de sintaxis inequívocas aparecen en **Ajustes locales**. Si faltan anclajes o hay dos posiciones incompatibles, el editor propone solo alternativas que pasan la validación completa. Comprueba el plano antes de elegir. Si la escena no se puede validar, se conserva la anterior.

**Apoyar en el suelo** es opcional. En suelos secos y planos puede recolocar conjuntos sencillos que han quedado enterrados o flotando. Mantiene los objetos apilados cuando el contacto es inequívoco. Se omite en agua, con terreno libre, con rutas o movimiento del conjunto, y cuando se han desactivado los ajustes. Es una heurística. No adivina la intención del autor ni sustituye la inspección visual.

Las [grabaciones](../src/data/psx/flash-realms.json) son una selección de respuestas de texto de `opencode-go/deepseek-v4.1-flash` durante el desarrollo. Hay varias versiones de la guía, incluidas filas numéricas anteriores a las líneas cortas. Los tokens indicados en cada ejemplo son solo los de salida de aquella respuesta. La entrada, la caché y los reintentos cuentan aparte. Retrovisor construye los modelos y las texturas de manera determinista a partir de esos datos. Una escena que valida puede seguir omitiendo elementos, colocar una figura de espaldas o tener un encuadre pobre.
