# Pide lo que quieras

Escribe una frase y un modelo de lenguaje, con tu propia clave, crea el personaje, el objeto o la escena dentro del editor. Funciona igual en la web publicada, en los ZIP y con `npm run dev`.

1. Pulsa **✦ Pide lo que quieras**, arriba a la izquierda, o abre [`/es/?studio=ask`](https://retrovisor.iaen.es/es/?studio=ask).
2. Pulsa **Configurar API key** y elige **DeepSeek**, **nan.builders** u **Otro servidor**. Para otro servidor escribe la dirección compatible con OpenAI y el nombre del modelo. Pega la clave y pulsa **Guardar**. Solo hace falta una vez.
3. Escribe la idea y pulsa **Crear**. «Un dragón de tres cabezas en un castillo en ruinas» crea primero el castillo y después coloca el dragón en un hueco libre del suelo.

## Qué ocurre al pulsar Crear

| Paso | Peticiones | Código |
| --- | --- | --- |
| El modelo separa la frase en partes, hasta cuatro: personaje, objeto o escena. Si eliges tú el tipo, este paso no se hace. | 1 corta | `src/modules/ask/parts.js` |
| El modelo diseña cada parte y responde con instrucciones en JSON, nunca con código. | 1 por parte | `src/modules/ask/design.js` |
| Retrovisor comprueba las instrucciones. Si falla algo suelto, monta el resto. Si no se puede montar, pide una corrección con el motivo. | 0 o 1 por parte | `src/modules/ask/design.js` |
| Retrovisor construye las piezas y las coloca. | 0 | `build.js`, `scene.js` y `place.js` |

Los objetos se dibujan [desde cero](dibujo-libre.md), sin plantillas. En una escena el modelo dibuja una sola vez cada cosa distinta (una casa, un árbol, una farola), dice dónde va cada copia y elige suelo, luz, tiempo y horizonte. Los personajes se montan [por piezas](personajes-por-piezas.md), con el número de cabezas, brazos y piernas que pida la idea, y salen animados. En **Estilo del personaje** también están las marionetas de espuma, cripta, ocaso y cute. Al terminar, **Ponerle voz y exportar** abre el personaje con esa opción.

Las instrucciones que recibe el modelo están en `object-guide.js` y `scene-guide.js`. Primero escribe las medidas (`plan`) y después dibuja con sólidos sencillos. Cada guía lleva un ejemplo que también se comprueba en las pruebas. `mend.js` arregla los despistes habituales de los modelos pequeños, como un nombre repetido con número o un contorno que se cruza.

Si dos personajes llevan la misma cosa (dos piratas con un cofre), esa cosa se dibuja una vez como objeto. `carry.js` coloca los brazos de cada uno y `share.js` los pone a los lados y sube el objeto hasta sus manos.

El detalle fino, como las teclas o los botones, se pide con `row`, `grid` y `orbit`. `surface.js` saca a la superficie los que el modelo deja hundidos dentro del cuerpo y tumba los aros que son un borde. También endereza los tejados puestos del revés, devuelve a su sitio las copias que quedan en el aire y baja lo que flota sobre un hueco.

### El acabado

En **Gráficos**, la opción de salida es **Esculpido y suave**. El dibujo del modelo es el mismo; cambia cómo se construye:

- `clay.js` convierte los sólidos en una sola superficie: los del mismo color que se tocan se funden y los de colores distintos se cierran con una junta limpia. `clay-bake.js` la reduce a pocos triángulos con color, relieve, brillo y sombra suave, y la guarda en un GLB corriente. La madera lleva su veta a lo largo de cada tabla.
- El cristal que tiene algo dentro (una pecera, un invernadero) y los rayos de luz son transparentes.
- `ground.js` pinta el suelo, las paredes, las cuevas y el mar. Las lámparas de la escena dan luz.
- `viewport/fine-look.js` suaviza los bordes y añade sombras cuando hay algo esculpido.
- En el archivo de la escena, las copias de una misma cosa comparten su GLB.

**Por piezas** conserva el acabado anterior, con sólidos sueltos que se editan uno a uno.

En **Calidad**, **Con calma** deja que el modelo piense antes de responder. Tarda unos minutos y dibuja mejor. **Rápido** responde en segundos con menos detalle.

### Cada uno en su sitio

El modelo dice con palabras dónde va cada cosa, y el programa busca el punto exacto midiendo lo construido: `on`, `under`, `over`, `inside`, `pulling` (unos bueyes y su carreta) y `chasing`. En una escena, `on sofa` lo pone encima y `at drums` detrás de lo que usa.

La primera cámara se elige entre varias. Busca que los protagonistas se vean enteros, con aquello sobre lo que están.

### La misma frase, otro resultado

Antes de diseñar un personaje, `characters/takes.js` pide al modelo ocho versiones distintas de la frase en una pregunta corta y sortea una. No repite ninguna hasta gastarlas todas. Lo que dice la frase vale para las ocho.

Una escena sustituye a la abierta. Los personajes y los objetos se añaden a lo que haya. Todo se deshace con **Ctrl+Z**.

## La clave

Hay una sola configuración para todo el editor: marionetas, personajes, objetos, reparto, escenas, el panel **AI** y las texturas preguntan al mismo modelo. Donde falta la clave aparece el mismo botón, **Configurar API key**, que abre el mismo diálogo (`settings-dialog.js`). Para pintar texturas, el diálogo guarda aparte una clave de OpenAI.

La clave se guarda sin cifrar en este navegador (`localStorage`, `retrovisor.ai.v1`), igual que la dirección y el modelo. Sin **Recordar la clave en este navegador** dura hasta que se cierra o recarga la página. **Borrar mis claves** la elimina. Una clave guardada solo se usa con la dirección para la que se escribió: al cambiar de dirección hay que poner otra. Cualquier extensión o código que pueda leer la página podría leerla, así que conviene una clave propia para esto y con límite de gasto.

Las peticiones salen de un marco aislado que solo puede conectar con la dirección elegida. La clave no va en el proyecto, en los archivos exportados ni en la URL. En el panel **AI** cada envío exige además un clic dentro del marco. En los demás basta con pulsar **Crear**, porque una frase puede necesitar varias peticiones.

El proveedor tiene que aceptar peticiones desde el navegador (CORS). El 23 de diciembre de 2026 se comprobó, sin clave y desde la web publicada, que DeepSeek, nan.builders y OpenRouter las aceptan. Con `npm run dev` y el [perfil privado](agent-providers.md#recordar-el-servidor-de-casa-al-recargar) no hace falta escribir la clave.

## Para otros paneles

```js
import { askModel, modelLine, modelReady, openModelSettings } from '../ask/model.js';

// «Modelo: … · Cambiar», o el aviso con «Configurar API key».
modelLine(slot);

if (modelReady() || await openModelSettings()) {
  const { value } = await askModel({ instructions, brief }, { signal });
}
```

`value` es el JSON del modelo ya leído. `instructions` admite 12.000 caracteres y `brief` 4.000. Si algo falla, `askModel` lanza un error con un mensaje en español. Las peticiones van de una en una.
