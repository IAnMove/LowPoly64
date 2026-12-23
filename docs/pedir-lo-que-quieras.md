# Pide lo que quieras

Escribe una frase y un modelo de lenguaje, con tu propia clave, crea el personaje, el objeto o la escena dentro del editor. Funciona igual en la web publicada, en los ZIP y con `npm run dev`.

1. Pulsa **✦ Pide lo que quieras**, arriba a la izquierda, o abre [`/es/?studio=ask`](https://retrovisor.iaen.es/es/?studio=ask).
2. Elige **DeepSeek**, **nan.builders** u **Otro servidor**. Para otro servidor escribe la dirección compatible con OpenAI y el nombre del modelo. Pega la clave y pulsa **Usar esta clave**.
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

Una escena sustituye a la abierta. Los personajes y los objetos se añaden a lo que haya. Todo se deshace con **Ctrl+Z**.

## La clave

La clave vive en un marco aislado, en la memoria de la página. El editor puede pedir al marco que envíe un encargo a la dirección elegida, pero no puede leer la clave. Al cambiar de dirección, recargar o salir se pierde. La dirección y el modelo se recuerdan en el navegador. En **AI → Mi clave** cada envío exige un clic dentro del marco. Aquí basta con el clic que guarda la clave, porque una frase puede necesitar varias peticiones.

El proveedor tiene que aceptar peticiones desde el navegador (CORS). El 23 de diciembre de 2026 se comprobó, sin clave y desde la web publicada, que DeepSeek, nan.builders y OpenRouter las aceptan. Con `npm run dev` y el [perfil privado](agent-providers.md#recordar-el-servidor-de-casa-al-recargar) no hace falta escribir la clave.

## Para otros paneles

```js
import { askModel, modelReady, openAsk } from '../ask/model.js';

if (!modelReady()) openAsk();
else {
  const { value } = await askModel({ instructions, brief }, { signal });
}
```

`value` es el JSON del modelo ya leído. `instructions` admite 12.000 caracteres y `brief` 4.000. Si algo falla, `askModel` lanza un error con un mensaje en español. Las peticiones van de una en una.
