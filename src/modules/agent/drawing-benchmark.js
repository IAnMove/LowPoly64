// Each side gets the same public briefs. Only the brief, profile and finish
// enter the request. The checks are for the viewer after generation.
export const drawingVersion = 'rv-02';
export const drawingTechnique = 'paint';
export const drawingChallenges = Object.freeze([
  {
    id:'ballena', title:'Tetera ballena', profile:'object', art:'ps2', skill:'Silueta y huecos',
    brief:'Una tetera azul con forma de ballena. Vista de frente, vierte por la boca a la izquierda de la imagen. La cola se curva hasta el lomo y forma un asa hueca a la derecha.',
    criteria:['Se reconocen la tetera y la ballena', 'Boca vertedora a la izquierda', 'Asa de cola a la derecha con un hueco real'],
  },
  {
    id:'patin', title:'Entrega sobre hielo', profile:'actor', art:'ps2plus', skill:'Pose y contacto',
    brief:'Una patinadora con bufanda roja avanza sobre un solo patín. Lleva una caja grande contra el pecho, sujeta con las dos manos. La otra pierna se estira hacia atrás.',
    criteria:['Un patín apoyado y la otra pierna hacia atrás', 'Caja contra el pecho en contacto con ambas manos', 'Bufanda roja reconocible'],
  },
  {
    id:'tranvia', title:'La última parada', profile:'set', art:'psx', skill:'Profundidad y oclusión',
    brief:'Una parada nevada. En primer plano, un quiosco rojo oculta parte de un tranvía azul que pasa por detrás. Una persona espera bajo una farola amarilla.',
    criteria:['Suelo nevado', 'Quiosco rojo delante del tranvía azul y ambos visibles', 'Persona bajo la farola amarilla'],
  },
  {
    id:'batiscafo', title:'Explorador abisal', profile:'object', art:'psx', skill:'Recuento y orientación',
    brief:'Un pequeño submarino amarillo. En un costado tiene exactamente tres ojos de buey en fila. Lleva una hélice roja en la popa y un periscopio doblado hacia la proa.',
    criteria:['Casco amarillo con tres ventanas en fila en un costado', 'Hélice roja en la popa', 'Periscopio inclinado hacia la proa'],
  },
  {
    id:'forja', title:'La herrera', profile:'actor', art:'ps3', skill:'Expresión y asimetría',
    brief:'Busto de una herrera veterana que sonríe con una sola comisura. Una trenza de cobre cae sobre un hombro. Lleva unas gafas de soldar levantadas sobre la frente.',
    criteria:['Sonrisa asimétrica legible', 'Una trenza cobriza sobre un solo hombro', 'Gafas sobre la frente con los ojos al descubierto'],
  },
  {
    id:'cripta', title:'La campana sumergida', profile:'set', art:'ps2', skill:'Ambiente y arquitectura',
    brief:'Una cripta de fantasía oscura inundada de agua verde. Una enorme campana agrietada cuelga de un arco roto. Tres peldaños de piedra se hunden en el agua.',
    criteria:['Campana agrietada suspendida del arco', 'Tres peldaños que llegan al agua verde', 'Rotura del arco visible en la silueta'],
  },
  {
    id:'laud', title:'Música de viaje', profile:'object', art:'ps3', skill:'Curvas y pintura',
    brief:'Un laúd de viaje con caja de madera en forma de media luna. Una línea dorada sigue el borde cóncavo. Del extremo del mástil cuelga una borla roja.',
    criteria:['Instrumento con caja de media luna y mástil', 'Línea dorada ajustada al borde interior', 'Borla roja colgada del extremo del mástil'],
  },
  {
    id:'brote', title:'El jardinero de mimbre', profile:'actor', art:'psx', skill:'Anatomía no humana',
    brief:'Un canguro jardinero hecho de mimbre. Dos brotes de hojas salen de la bolsa de su vientre. Está sentado sobre sus enormes patas traseras con la cola apoyada en el suelo.',
    criteria:['Canguro sentado con patas traseras grandes y cola apoyada', 'Dos brotes en la bolsa del vientre', 'El tejido de mimbre se aprecia en el cuerpo'],
  },
  {
    id:'garganta', title:'El tren de las nubes', profile:'set', art:'ps2plus', skill:'Escala y continuidad',
    brief:'Una locomotora de vapor cruza una garganta sobre un viaducto de dos arcos. Un río pasa bajo uno de ellos. Al fondo cae una cascada entre dos paredes de roca.',
    criteria:['Locomotora apoyada sobre el viaducto', 'Dos arcos abiertos y un río que atraviesa uno', 'Cascada entre rocas al fondo'],
  },
  {
    id:'espejo', title:'Cambio de lado', profile:'object', art:'ps2', pair:'ballena', skill:'Inversión espacial',
    brief:'Una tetera azul con forma de ballena. Vista de frente, vierte por la boca a la derecha de la imagen. La cola se curva hasta el lomo y forma un asa hueca a la izquierda.',
    criteria:['Se reconocen la tetera y la ballena', 'Boca vertedora a la derecha', 'Asa de cola a la izquierda con un hueco real'],
  },
  {
    id:'alto', title:'Carga en alto', profile:'actor', art:'ps2plus', pair:'patin', skill:'Cambio de gesto',
    brief:'Una patinadora con bufanda roja avanza sobre un solo patín. Lleva una caja grande por encima de la cabeza, sujeta con las dos manos. La otra pierna se estira hacia atrás.',
    criteria:['Un patín apoyado y la otra pierna hacia atrás', 'Caja encima de la cabeza en contacto con ambas manos', 'Bufanda roja reconocible'],
  },
  {
    id:'anden', title:'Cambio de plano', profile:'set', art:'psx', pair:'tranvia', skill:'Inversión de profundidad',
    brief:'Una parada nevada. En primer plano, un tranvía azul oculta parte de un quiosco rojo que queda detrás. Una persona espera bajo una farola amarilla.',
    criteria:['Suelo nevado', 'Tranvía azul delante del quiosco rojo y ambos visibles', 'Persona bajo la farola amarilla'],
  },
].map(item=>Object.freeze({...item,free:true,technique:drawingTechnique,criteria:Object.freeze(item.criteria)})));
