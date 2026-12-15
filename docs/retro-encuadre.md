# Revisar el encuadre de una escena

En el panel **AI** abre un plano de **Escena libre** y deja seleccionada **Escena completa**. En **Revisar encuadre**, elige una pieza o conserva los protagonistas del plano. **Medir visibilidad** analiza el JSON en una tarea local. Puedes aplicar la cámara propuesta, comparar el resultado y volver a la original. Las mediciones y las dos vistas funcionan sin pedirle otra escena a Flash.

Si editas el plano, vuelves a abrirlo o cambias de selección, la propuesta caduca. Al redimensionar la ventana vuelve a medir para usar las proporciones nuevas. El análisis parte de la cámara del JSON, aunque hayas girado el visor a mano. Al aplicar una cámara explícita se elimina el encuadre automático `hero`. Volver a la original lo recupera.

## Dos tomas del mismo encargo

En **Ejemplos · 0 tokens** abre **Lisboa · Primera toma** o **Lisboa · Segunda toma**. Son dos sesiones independientes de Flash con el mismo texto y un editor vacío. Se conservaron los dos planos aceptados y su consumo. Puedes ver cada cámara original y probar cambios locales. Ningún ejemplo se envía al modelo.

En la primera toma un banco tapa parte de la revisora. En la segunda, Flash añadió `watch` y solo retocó el estampado de dos piezas tras un error de validación. La medición ya era favorable. Esa segunda cámara apareció en el primer intento de la sesión. Las diferencias entre dos generaciones no demuestran por sí solas el efecto de una instrucción. Para aislar el efecto de la cámara usa el botón de comparación sobre la primera toma.

## El colibrí de Atocha

En **Ejemplos · 0 tokens**, abre **Atocha · El colibrí de cobre**. Es una composición original de Flash, aceptada en un envío. Se puede inspeccionar la definición `mecanico`, ver cómo se repite `palma` y comprobar el vínculo de la mano derecha con `flor/tallo`. El plano conserva la petición de medir tres sujetos, incluida una flor pequeña que exige mirar la captura además del porcentaje.

En **Montaje → Ver** se puede inspeccionar la unión de las alas. Flash las dejó a unos 10,1 y 11,8 cm del cuerpo. La opción **Ver sin ajustes** conserva la misma cámara para que se puedan comparar las posiciones. **Descargar plano ajustado** crea un archivo aparte.

El ajuste se aplica a una única copia estática con un cuerpo por secciones (`loft`) y dos perfiles finos idénticos (`extrude`) en espejo. Comprueba los triángulos, la distancia y el espesor disponible. Se omite si los paneles ya tocan el cuerpo, llevan etiquetas propias, hay otra unión posible, el conjunto está animado o se excede el presupuesto de cálculo. Sirve también para paneles laterales de un vehículo o aletas de una máquina. No comprueba todas las colisiones de una escena.

En una corrección MCP se admite sustituir a la vez varios objetivos de manos o pies con `/actors/0/targets`. El valor es el mapa completo, por ejemplo `{"rightHand":"taza/asa","leftHand":[0.2,1.3,0.3]}`. Para mover una sola mano sin tocar los demás objetivos, usa `/actors/0/targets/rightHand` con una etiqueta o una terna XYZ. El destino debe existir en el plano corregido.

## Desde Node

Guarda este plano como `prueba.json`. Un muro oculta la esfera desde el punto de partida.

```json
{
  "camera": [0, 1.45, 7, 0, 1.4, 0],
  "fov": 48,
  "snap": false,
  "watch": ["orb", "@0"],
  "items": [
    {"kind":"sphere", "label":"orb", "x":1, "y":1.55, "z":0, "size":[1.24,1.24,1.24]},
    {"kind":"box", "x":0.59, "y":1.47, "z":2.9, "size":[1.25,2.7,0.35]}
  ],
  "actors": [{"x":-1, "z":0.9}]
}
```

Con las dependencias del repositorio instaladas, ejecuta en su raíz

```sh
node scripts/review-set.mjs prueba.json --measure
node scripts/review-set.mjs prueba.json --out alternativa.json
node scripts/review-set.mjs alternativa.json --aspect 1.16 --watch orb --watch "@0" --measure
```

Se admite el plano directo y el archivo de Retrovisor con `{"command":"compose_set","args":…}`. La salida estándar contiene el informe JSON. Si hay una propuesta, `--out` crea un archivo nuevo con la misma estructura y solo cambia la cámara. Nunca sobrescribe un archivo existente. Las opciones `--watch` sustituyen la selección para esa consulta y conservan la selección guardada. Un fallo de lectura o validación devuelve el error JSON en la salida de errores y código de salida 1.

Para integrarlo en un proceso local que ya tiene el plano en memoria

```js
import { reviewSetView } from './src/modules/retro/watch-review.js';

const result = reviewSetView(plan.args ?? plan, {
  refs: ['orb', '@0'], aspect: 1, search: true
});
if (result.status === 'measured') console.log(result.current.subjects);
```

## Qué ve Flash

El perfil MCP `set` permite indicar de uno a tres protagonistas en `watch`. Cada referencia identifica una pieza colocada por su etiqueta, una pieza interna de una copia como `barca/farol` o un personaje como `@0` para el primero. En una fila que se repite coloca por separado el ejemplar que quieres seguir. El mismo modelo puede seguir diseñando sin `watch`.

Si la cámara inicial tiene un problema importante y se encuentra una vista mejor, Retrovisor devuelve `VIEW_CHECK` antes de insertar nada. Incluye la ruta de cada sujeto, el principal obstáculo si se conoce, la comparación y un cambio pequeño. Flash puede aceptar `fix`, ajustar su propio diseño o conservar la cámara quitando `/watch` del borrador. El borrador dura cinco minutos, se limita a su sesión y se consume al corregir. La comprobación de encuadre solo pide una revisión por borrador y deja margen para arreglar errores de formato. La medición es local. Una respuesta adicional de Flash sí consume cuota.

## Cuando mover la cámara no basta

Una vista que sigue dejando a un protagonista oculto puede mejorar la puntuación conjunta. El buscador descarta esas propuestas antes de comparar las demás. Si un sujeto queda casi tapado o muy recortado y no aparece una cámara útil, MCP devuelve `VIEW_CHECK` con las rutas afectadas y sin un cambio de cámara automático. Se puede ajustar la posición o el tamaño en el mismo borrador. El editor conserva siempre la opción de mantener el encuadre elegido.

### Escala y anclaje

- En `apartment`, `size` delimita la anchura, **altura total** y profundidad de la casa. `roofShape` puede ser `gable`, `hip`, `spire` o `dome`. Sin tamaño ni cubierta se conserva el bloque clásico.
- En `room`, `material:"glass"` crea una sala acristalada con cerchas. `palm` crea una palmera con hojas tridimensionales. `tree` es un árbol de Navidad.
- `lamp` y `pole` parten de la base. Con medidas explícitas se obtiene una farola o un poste sencillo. `cone` parte del centro, con la punta en +Y. `taper` indica la fracción del radio inferior que conserva el extremo superior. En cada caso se puede dar `size` o bien `height` y `radius`.
- En un grupo, coloca las piezas con `def` en torno a un origen local y lleva al mundo solo la fila `copy`. Si una única copia sin rotación repite exactamente la posición de su grupo y las piezas están muy juntas, el montaje asistido puede descontar el segundo desplazamiento. Respeta las definiciones reutilizadas, los agarres y los giros.
- Si los pies de una persona de pie quedan justo fuera de una repisa elevada `crag` a la misma altura, el montaje comprueba si un paso corto permite apoyar las dos suelas. Evita mover personas con objetivos de manos o pies, varias repisas posibles o equipamiento adjunto. Esta prueba geométrica considera soportes simples y posiciones de otros actores. No es una simulación física.

En **Montaje** puedes comparar y guardar el plano ajustado. Para conservar una colocación intencionada usa `fit:false` en la copia o la repisa, o `snap:false` para desactivar los ajustes de todo el plano.

### Correcciones por MCP

Si falta el protagonista, envía sus filas y una copia con `/items/-`. Una sustitución en `/items/N` o una ampliación admite hasta 16 filas nuevas en total. Si el cliente ya ha reconstruido la colección completa, `/items` admite entre 1 y 80 objetos dentro del límite de 8192 bytes de la corrección. La alternativa para cambios más largos es enviar un plano completo. Se vuelve a validar el montaje antes de modificar el editor. Al reordenar una lista, indica el nuevo `/hero` numérico si cambia su pieza. Evita combinar la sustitución completa con ediciones de filas que cambian de índice.

## Cómo interpretar las cifras

- `visible` estima el porcentaje de la silueta que se ve **dentro del cuadro**. `inFrame` estima cuánto del rectángulo proyectado cabe en la imagen. Conviene mirar ambos, ya que un objeto recortado puede tener el 100 % visible de lo que entra.
- `headInFrame` y `head` aplican la misma distinción a la cabeza. La visibilidad de la cabeza se calcula cuando ocupa suficientes píxeles. `blockedBy` da la ruta del principal obstáculo y `via` identifica la copia. `sky` mide píxeles de fondo libres de geometría, también en interiores.
- `current` contiene las medidas iniciales. Si existe una alternativa contrastada, `proposal.after` contiene las nuevas y `changes` la diferencia aplicable al plano. `no-subject` indica que falta una selección medible. `unmeasured` indica que no se pudo resolver su geometría o se alcanzó el límite de cálculo.
- La vista de MCP es cuadrada. El editor usa su proporción y el comando admite `--aspect ancho/alto` como número decimal de 0.45 a 2.4. La prueba usa triángulos del primer fotograma y una rejilla de profundidad pequeña. No simula la textura, la iluminación ni el movimiento. Ignora cristales muy transparentes sin seleccionar y trata el resto como superficies opacas. Antes de ofrecer la cámara, Retrovisor vuelve a montar el plano y compara las posiciones y los índices de los triángulos medidos. Con `locked` igual a `layout`, el nuevo ángulo cambiaría el montaje o la cámara quedaría anulada. Se mantiene la original.
