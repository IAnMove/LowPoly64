// The ten looks. `caps` tells what each layer does, or null when the look does
// not need it. The numbers are those of its light, camera and pace.
// Texts are [Spanish, English].
export const LAYERS = [['material', ['Material', 'Material']], ['shape', ['Forma', 'Shape']], ['motion', ['Movimiento', 'Motion']], ['light', ['Luz y decorado', 'Light and set']], ['filter', ['Filtro', 'Filter']]];

export const LOOKS = [
  {
    id: 'clay', name: ['Plastilina', 'Clay'], line: ['Parece amasado a mano sobre una mesa.', 'It looks kneaded by hand on a table.'],
    caps: {
      material: ['Hundidos de pulgar, huellas y ojos de bolitas.', 'Thumb dents, fingerprints and eyes made of little balls.'],
      shape: ['Cabeza y manos grandes, y un bulto que cambia en cada foto.', 'Big head and hands, and lumps that change in every shot.'],
      motion: ['12 fotos por segundo, como el stop-motion.', '12 shots per second, like stop motion.'],
      light: ['Mesa soleada con árbol de bolas, flores y un caracol.', 'A sunny table with a ball tree, flowers and a snail.'],
      filter: ['Enfoque de cámara pegada a una maqueta, con sombra en los rincones.', 'The focus of a camera close to a miniature, with dark corners.'],
    },
    bg: '#58b4c9', swatch: ['#58b4c9', '#c8552c', '#86b83c'], key: ['#ffdfb0', 3.3, [-2.4, 3.2, 2.6]], hemi: ['#bfe2ff', '#7a5a38', .75], fps: 12, cam: { h: 1.66, y: .68 }, rim: 1.1, rimColor: '#ffe9c4',
  },
  {
    id: 'felt', name: ['Marioneta de fieltro', 'Felt puppet'], line: ['Un muñeco de guante en su teatrillo.', 'A glove puppet in its little theatre.'],
    caps: {
      material: ['Fieltro corto y denso, pespuntes en las juntas y ojos de pelota con párpado.', 'Short dense felt, stitched seams and ball eyes with lids.'],
      shape: ['Relleno blando y cabezón de marioneta.', 'Soft stuffing and a big puppet head.'],
      motion: ['Cabeceo y brazos que llegan tarde, como con una mano dentro.', 'A nodding head and late arms, as if a hand were inside.'],
      light: ['Teatrillo con telón. La barra tapa las piernas.', 'A small theatre with curtains. Its edge hides the legs.'],
      filter: ['Enfoque corto y sombra en los rincones.', 'Shallow focus and dark corners.'],
    },
    bg: '#4a1326', swatch: ['#6d1a35', '#e2ae3c', '#2f6f66'], key: ['#ffe7c4', 3.6, [-1.3, 2.8, 3.4]], hemi: ['#ffcfc0', '#2a0e1a', .55], fps: 24, cam: { h: 1.42, y: .90 }, rim: 1.5, rimColor: '#ffb98a',
  },
  {
    id: 'tin', name: ['Hojalata de cuerda', 'Wind-up tin'], line: ['Juguete de los años cincuenta, con sus años encima.', 'A toy from the fifties that shows its age.'],
    caps: {
      material: ['Esmalte con tramado de imprenta, dorados, remaches y algún golpe.', 'Printed enamel, gilding, rivets and a few knocks.'],
      shape: ['Piezas rígidas, costura central y llave en la espalda.', 'Stiff parts, a centre seam and a key in the back.'],
      motion: ['Tics de engranaje y balanceo de lado a lado.', 'Clockwork ticks and a sideways sway.'],
      light: ['Balda de juguetería con reflejos largos de estudio.', 'A toy shop shelf with long studio reflections.'],
      filter: ['Enfoque corto y brillo que se desborda.', 'Shallow focus and glowing highlights.'],
    },
    bg: '#e3c58d', swatch: ['#c9402e', '#efe0bd', '#e0ae3a'], key: ['#fff0d8', 2, [-2.4, 3, 2.6]], hemi: ['#fff3dc', '#6b4524', .45], fps: 7, cam: { h: 1.66, y: .66 }, rim: 1.2,
  },
  {
    id: 'paper', name: ['Teatro de papel', 'Paper theatre'], line: ['Recortables planos con el canto blanco.', 'Flat cut-outs with a white edge.'],
    caps: {
      material: ['Cartulina a brocha. Cada color es una capa que da sombra a la de abajo.', 'Brushed card. Each colour is a layer that shades the one below.'],
      shape: ['Aplastado hasta quedar plano, con encuadernadores en las juntas.', 'Pressed flat, with paper fasteners at the joints.'],
      motion: ['8 poses por segundo y un vaivén de varilla.', '8 poses per second and the sway of a rod.'],
      light: ['Teatrillo de seis capas con marco, nubes colgadas y olas.', 'A six-layer theatre with a frame, hanging clouds and waves.'],
      filter: ['Grano de papel sobre toda la imagen.', 'Paper grain over the whole picture.'],
    },
    bg: '#9fd0cb', swatch: ['#9fd0cb', '#df7f62', '#e9b44c'], key: ['#fff3dd', 2.6, [-1.9, 2.7, 3.2]], hemi: ['#ffffff', '#cbb793', 1.15], fps: 8, cam: { h: 1.70, y: .70 },
  },
  {
    id: 'crochet', name: ['Ganchillo', 'Crochet'], line: ['Amigurumi tejido punto a punto.', 'Amigurumi, made stitch by stitch.'],
    caps: {
      material: ['Puntos de lana en relieve, con pelusa suelta y cuentas negras por ojos.', 'Raised wool stitches, loose fluff and black beads for eyes.'],
      shape: ['Más relleno y cabeza de amigurumi.', 'More stuffing and an amigurumi head.'],
      motion: ['Lento y elástico: se aplasta y se estira.', 'Slow and springy: it squashes and stretches.'],
      light: ['Cuarto de labores con ovillos, agujas y un cactus tejido.', 'A craft room with yarn, needles and a knitted cactus.'],
      filter: ['Enfoque corto y sombra en los rincones.', 'Shallow focus and dark corners.'],
    },
    bg: '#e7b9a8', swatch: ['#e7b9a8', '#c9546a', '#5f9e7a'], key: ['#ffeeda', 2.5, [-2.2, 3, 2.8]], hemi: ['#fff0ea', '#a8796a', .95], fps: 30, cam: { h: 1.62, y: .66 }, rim: .9,
  },
  {
    id: 'porcelain', name: ['Porcelana y oro', 'Porcelain and gold'], line: ['Una figurita rota y reparada con oro.', 'A figurine, broken and mended with gold.'],
    caps: {
      material: ['Esmalte blanco, olas y flores en cobalto, y grietas de oro.', 'White glaze, cobalt waves and flowers, and golden cracks.'],
      shape: ['Piezas rígidas.', 'Stiff parts.'],
      motion: ['Casi no se mueve: cambia de pose a saltitos.', 'It hardly moves: it hops from pose to pose.'],
      light: ['Peana lacada ante una luna rota y reparada.', 'A lacquered base before a broken and mended moon.'],
      filter: ['Enfoque corto y brillo del oro.', 'Shallow focus and the glow of gold.'],
    },
    bg: '#16100f', swatch: ['#e8e6dc', '#1a3d9c', '#e0a63a'], key: ['#fff1dc', 1.9, [-2.4, 3, 2.8]], hemi: ['#bcd6e6', '#2a1a14', .35], fps: 4, cam: { h: 1.72, y: .66 }, rim: 2.4, rimColor: '#ffcf90',
  },
  {
    id: 'wood', name: ['Títere de madera', 'Wooden puppet'], line: ['Tallado a gubia y colgado de hilos.', 'Carved with a gouge and hung from strings.'],
    caps: {
      material: ['Cara de madera al natural, ropa pintada y gastada, y marcas de gubia.', 'A bare wooden face, worn painted clothes and gouge marks.'],
      shape: ['Cabeza grande, bolas en las juntas e hilos.', 'A big head, ball joints and strings.'],
      motion: ['Cuelga: pies ligeros y rebote en cada paso.', 'It hangs: light feet and a bounce in every step.'],
      light: ['Escenario de tablas con luna, estrellas y colinas.', 'A stage of planks with moon, stars and hills.'],
      filter: ['Enfoque corto y sombra en los rincones.', 'Shallow focus and dark corners.'],
    },
    bg: '#33211a', swatch: ['#2b5873', '#b07a45', '#e9c766'], key: ['#ffcb8c', 3.9, [-2.6, 2.7, 2.8]], hemi: ['#ffdcb4', '#3a2415', .6], fps: 24, cam: { h: 1.66, y: .68 }, rim: 1.6, rimColor: '#ffb066',
  },
  {
    id: 'shadow', name: ['Sombras de colores', 'Coloured shadows'], line: ['Teatro de sombras con piel calada.', 'A shadow play with pierced leather.'],
    caps: {
      material: ['Cuero teñido y calado: cada color lleva su dibujo de agujeros.', 'Dyed, pierced leather: each colour has its own pattern of holes.'],
      shape: ['Plano, con contorno negro y varillas en las manos.', 'Flat, with a black outline and rods in the hands.'],
      motion: ['12 poses por segundo y un ligero temblor.', '12 poses per second and a slight tremble.'],
      light: ['Una llama tras la tela, con árbol y palacio recortados.', 'A flame behind the cloth, with a cut-out tree and palace.'],
      filter: ['Trama de la tela, grano y bordes blandos.', 'The weave of the cloth, grain and soft edges.'],
    },
    bg: '#f0a040', swatch: ['#f0a040', '#120604', '#d8481c'], key: ['#ffd9a0', .3, [-1, 2, 3]], hemi: ['#ffffff', '#ffffff', .05], fps: 12, cam: { h: 1.70, y: .70 },
  },
  {
    id: 'engraving', name: ['Grabado en tinta', 'Ink engraving'], line: ['Una lámina de libro antiguo, en dos tintas.', 'A plate from an old book, in two inks.'],
    caps: {
      material: null, shape: null,
      motion: ['8 dibujos por segundo. El rayado cambia en cada uno.', '8 drawings per second. The hatching changes in each one.'],
      light: ['Una luz dura que da más negro.', 'A hard light that gives more black.'],
      filter: ['Lo hace casi todo: cambia sombras por rayas y deja solo el rojo.', 'It does nearly everything: shadows become lines and only red stays.'],
    },
    bg: '#e8e2d4', floor: '#c9c2b2', tree: '#8f9484', trunk: '#7d7468', hill: '#aaa598', cloud: '#ffffff', sun: '#d8452a', swatch: ['#efe4cd', '#171417', '#cc3319'],
    key: ['#ffffff', 4.6, [-3, 3, 2]], hemi: ['#ffffff', '#777777', .55], fps: 8,
  },
  {
    id: 'psx', name: ['Plastilina en una PSX', 'Clay on a PSX'], line: ['Animación de barro en una consola de 1996.', 'Clay animation on a console from 1996.'],
    caps: {
      material: ['La misma plastilina, más lisa para que se lea a baja resolución.', 'The same clay, smoother so it reads at low resolution.'],
      shape: ['El modelo de 900 triángulos si lo hay, cabezón y abollado.', 'The 900-triangle model if there is one, big-headed and dented.'],
      motion: ['12 fotos por segundo.', '12 shots per second.'],
      light: ['Noche morada, castillo y suelo de baldosas.', 'A purple night, a castle and a tiled floor.'],
      filter: ['240 líneas, pocos colores, tramado y vértices que tiemblan.', '240 lines, few colours, dithering and trembling vertices.'],
    },
    bg: '#4b3a8c', swatch: ['#4b3a8c', '#e0a63f', '#2f9a7c'], key: ['#ffe0b0', 3.2, [-2.4, 3, 2.8]], hemi: ['#cdbcff', '#7a4440', .95], fps: 12, cam: { h: 1.62, y: .66 }, rim: 1.4, rimColor: '#ff9a6a',
  },
];

export const PLAIN = {
  id: 'plain', name: ['Sin estilo', 'No style'], line: ['El modelo tal como está en el editor.', 'The model as it is in the editor.'],
  caps: { material: null, shape: null, motion: null, light: null, filter: null }, fps: 60,
  bg: '#8d9296', swatch: ['#8d9296', '#c9ced2', '#5e6367'], key: ['#ffffff', 2.6, [-2, 3.2, 3]], hemi: ['#ffffff', '#80858a', 1.5],
};
export const findLook = id => LOOKS.find(l => l.id === id) ?? PLAIN;
