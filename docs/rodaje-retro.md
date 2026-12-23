# Rodaje retro con Retrovisor

En **AI → Escena → Escena dirigida**, escribe quién aparece, qué hace, dónde está y qué acabado quieres. Para una conversación basta con «Hazme dos bomberos hablando en un parque de bomberos estilo PSX». Usa **Crear escena** para pedir un diseño nuevo al proveedor seleccionado. Revisa el modelo, el destino y el límite de salida antes de enviar.

## Probar sin clave

Con la versión actual del código y las dependencias instaladas puedes ejecutar `npm run build` y luego `node scripts/preview-deepseek.mjs`. Abre la dirección de la terminal. Si usas otro puerto, cámbialo también en los enlaces de esta tabla.

| Prueba grabada con Flash | Qué puedes probar | Entrada | Salida | Total |
| --- | --- | ---: | ---: | ---: |
| [Parque Norte](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=watch) | Bomberos, emblemas vectoriales, diálogo y subtítulos | 1.702 | 2.786 | 4.488 |
| [Agentes en el andén](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=platform) | El plano inicial es estático. Pulsa **Animar conversación** | 1.522 | 1.995 | 3.517 |
| [Otro parque de bomberos](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=brigade) | Mismo encargo, otros personajes y otra geometría | 1.650 | 2.739 | 4.389 |
| [Taller de vidrio](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=glassworks) | La caña sigue la mano en el diálogo de N64 | 1.557 | 2.735 | 4.292 |
| [Buceadora](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=diver) | Personaje de Dreamcast con equipo diseñado por piezas | 1.278 | 1.264 | 2.542 |
| [La tormenta](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=beacon) | Dos turnos en el faro. La segunda petición completó un depósito | 1.983 | 2.587 | 4.570 |

También puedes abrir estas pruebas desde el selector de ejemplos y **Probar · 0 tokens**. Son respuestas archivadas de `deepseek-v4.1-flash` a través de OpenCode Go, de distintas iteraciones de las instrucciones. Las cifras son los tokens que comunicó el proveedor. En el faro se incluyen 4.085 de la escena y 485 del depósito. Las [respuestas grabadas](../src/data/psx/flash-shots.json) se cargan al elegir la prueba. Las instrucciones para generar escenas nuevas se construyen [por separado](../src/modules/agent/stage-guide.js).

## De la frase al vídeo

1. **Reproducir** muestra las miradas, el turno de palabra y los gestos en la vista actual. Si la escena incluye dos personajes independientes y no tiene diálogo, **Animar conversación** aprovecha los dos primeros. Puedes quitarlo después.
2. En **Guion y voces** escribe dos frases de hasta 88 caracteres o deja ambas vacías. La duración total va de 3 a 18 segundos. Pulsa **Aplicar guion**. Cada participante ocupa la mitad de la toma.
3. En **Acabado**, cambia entre **PSX**, **N64** y **Dreamcast**. Puedes elegir **Diálogo**, **Plano A** y **Plano B** para ver el encuadre antes de grabar. Alterna con **Conjunto** para inspeccionar el lugar.
4. En **Pantalla** elige la salida de imagen. **Original** mantiene la resolución del visor. **PSX** usa una rejilla de píxeles y reduce cada canal a 32 niveles. **N64** suaviza la imagen mediante una interpolación triangular. Ambos usan 240 píxeles en el lado corto. **Dreamcast** usa 480 y un borde más definido. Estos filtros evocan las consolas y se pueden combinar con cualquier acabado.
5. Selecciona **16:9**, **9:16** o **4:3**. **Lugar y diálogo** abre con el sitio completo, **Tres planos** combina a la pareja y dos primeros planos, y **Plano elegido** conserva un único encuadre. **Grabar vídeo** genera un bucle en el equipo. Si cancelas, se descarta la toma parcial.
6. Con codificación compatible, el resultado es un WebM de 24 fps a 1280 × 720, 720 × 1280 o 960 × 720. La generación puede tardar más que la duración final. Mantén la pestaña visible. En otros navegadores se puede ofrecer una grabación básica del plano visible en tiempo real, sin los controles de montaje, subtítulos o sonido.

### Filmar sin diálogo

Cuando el resultado de **AI** sea un personaje, objeto o escenario sin diálogo, pulsa **Filmar cámara**. También está en **Escena 3D → Iluminación** con la selección vacía, incluso para modelos importados. La vista previa y la exportación usan el mismo recorrido. Puedes elegir otro formato y pantalla para el vídeo sin alterar el visor de trabajo.

- **Acercamiento** acerca la cámara un 20 % al punto de mira. **Arco corto** lo rodea 22,5°. **Vuelta completa** lo recorre 360° en bucle.
- Para un movimiento a medida, coloca el visor en el punto de partida y pulsa **Marcar esta vista como inicio A**. Se cerrará la ventana. Gira, acerca o desplaza la cámara hasta el final deseado y pulsa **Filmar cámara** otra vez. **De A a B** interpola la distancia, el ángulo, el objetivo y el campo de visión entre ambas vistas. La marca es temporal.
- Arrastra la barra o pulsa **Ver movimiento**. Comprueba las esquinas de los interiores y ajusta la trayectoria si atraviesa una pared. **Descargar vídeo** graba un WebM local de 3 a 18 segundos a 24 fps en navegadores con codificación VP8 mediante WebCodecs. Solo se mueve la cámara. Para animar una pareja y añadir voz y texto usa **Conversación**.

### También para GLB y modelos manuales

En **Escena 3D**, deja la selección vacía y elige **Iluminación → Pantalla**. Puedes probar las tres opciones en mallas importadas y en montajes manuales. Es el mismo ajuste que usa el rodaje. Cambiarlo tiene su propio paso de deshacer y se guarda en el proyecto JSON. No modifica la geometría, los mapas ni las luces. El plano editable conserva el acabado elegido y el proyecto conserva además la pantalla. Al exportar un GLB, el efecto de pantalla solo se ve en el visor y en el vídeo.

### Audio opcional

En un navegador compatible, puedes elegir un archivo local por persona, hasta 6 MB y 9 segundos por turno. Si la frase dura más de medio vídeo, ajusta la duración y aplica el guion. El editor usa la intensidad de la grabación para mover la boca. No hay reconocimiento de palabras. Los ficheros de audio solo se usan para la reproducción y el vídeo, y hay que cargarlos otra vez al volver a abrir el plano. Puedes grabar con subtítulos y sin audio.

En Windows, el script [retro-voices.ps1](../scripts/retro-voices.ps1) puede leer un plano descargado y producir `A.wav` y `B.wav` con las voces locales instaladas. Ejecuta los comandos en la carpeta del programa. La carpeta de salida debe estar libre de esos dos archivos. Si las voces de tu equipo son distintas, usa los nombres que indica el primer comando o deja que el programa elija dos del idioma indicado.

```powershell
powershell.exe -NoProfile -File scripts/retro-voices.ps1 -List
powershell.exe -NoProfile -File scripts/retro-voices.ps1 -Plan retrovisor-plano.json -OutputDirectory mis-voces -Language es -VoiceA "Microsoft Laura" -VoiceB "Microsoft Pablo"
```

El script utiliza Windows PowerShell 5.1 y trata las frases como texto. Selecciona los dos WAV en **Guion y voces**. Esta vía es independiente de la API del modelo.

## Qué inventa el modelo

| Parte | Decisiones del modelo | Trabajo de Retrovisor |
| --- | --- | --- |
| Escenario | Composición, dimensiones, color, materiales, repeticiones, arquitectura, objetos y posición de la gente | Triangulación, apoyos, texturas, iluminación, fondos y cámaras |
| Accesorios | Grupos de formas locales en `builds`. En Parque Norte diseñó el casco, la boca de incendios, el carrete y la baliza | Copias en el escenario, anclajes al cuerpo y ajuste del tamaño de lo que se lleva puesto |
| Personas | Proporciones, rasgos, peinado, prendas, insignias, postura y equipo | Anatomía humana y articulaciones compartidas, malla del rostro, pintura y movimiento |
| Conversación | Dos personas, diálogo y duración si se indica | Miradas, turnos, gestos, sincronización aproximada y cortes de cámara |

La escena dirigida combina formas inventadas con piezas del catálogo cuando el modelo las solicita. **Editar el plano** muestra el recuento y los tipos de piezas incorporadas. En **Personaje → Cuerpo y piezas** puedes elegir **Humano editable** para trabajar con la anatomía compartida. **Desde cero** dibuja volúmenes libres y permite diseños ajenos a la anatomía humana. Es una ruta independiente sin el diálogo automático del reparto.

El modelo también puede definir siluetas y curvas a medida. Esta pieza de ejemplo funciona en **Escena dirigida → Revisar respuesta en local**. La primera fila recorta un polígono en XY y lo extruye 4 cm en Z. La segunda crea una curva con un radio distinto en cada punto. Ambas forman un único conjunto. Puedes volver a colocarlo con otra línea `copy`.

```json
{
  "builds": {
    "aleta": [
      "extrude 0 0 0 depth=.04 profile=-.2:0,.2:0,.1:.3,-.15:.25 color=#C0402A",
      "sweep 0 0 0 profile=0:0:0:.08,.1:.2:0:.05,.3:.3:0:0 color=#54BA88"
    ]
  },
  "items": ["copy 0 0 0 of=aleta"]
}
```

Si el modelo coloca por nombre un objeto que ya dibujó en `builds`, el editor reutiliza esa geometría cuando no hay ambigüedad. Acepta texto compacto, filas de números y objetos JSON. Las formas incorporadas mantienen su significado. Para usar un nombre que coincida con ellas, el modelo puede escribir `copy 2 0 1 of=nombre`.

Si falta un objeto o accesorio, **Corregir · 1 petición** puede pedir únicamente las definiciones ausentes al mismo modelo. Se muestran los nombres y los posibles ajustes antes del envío. Se mandan el uso y las medidas, colores y materiales que consten en la descripción de esas piezas. El editor comprueba de nuevo el montaje completo. También puede ofrecer una versión con volúmenes provisionales cuando conoce las tres dimensiones. La decisión es tuya. Las pruebas archivadas nunca inician esa petición.

## Reutilizar el trabajo

- **Descargar plano** en Conversación guarda el diseño y las frases. En el editor de JSON también puedes usar **Descargar este plano** para guardar la versión del texto que tengas en ese momento. En otro Retrovisor compatible usa **Abrir plano JSON** para volver a dirigirlo sin una clave. Compartir el texto del encargo por sí solo no reproduce la misma salida.
- El **proyecto JSON** conserva la escena 3D y el clip de movimiento. Se abre desde **LOAD**. Para conservar instrucciones editables y poder cambiar el guion, guarda también el plano.
- El **GLB** lleva las mallas, las texturas y la animación del diálogo para otros editores. El montaje de cámaras, el doblaje, los subtítulos y los efectos del visor pertenecen al vídeo.

La escena dirigida admite hasta 80 filas, incluidas las piezas locales, y hasta 16 entradas de reparto. El retrato individual admite 40 piezas. Un plano puede definir hasta 24 conjuntos. Esta versión dirige una pareja por toma. Que una respuesta compile no garantiza que el lugar se reconozca o que cada objeto quede visible desde la cámara. Revisa al menos el plano de conjunto y los primeros planos.
