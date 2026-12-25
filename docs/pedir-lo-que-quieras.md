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
