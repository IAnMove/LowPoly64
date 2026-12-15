import { ORNAMENTS } from './object-ornaments.js';

// Each preset is ordinary, inspectable recipe data. Coordinates use the
// natural dimensions of the part. Front faces look toward +Z.
const piece = (name, shape, size, at, color = 'body', extra) => ({ name, shape, size, at, color, ...extra });
const box = (name, size, at, color, extra) => piece(name, 'box', size, at, color, extra);
const disk = (name, diameter, depth, z, color, shape = 'cylinder') =>
  piece(name, shape, [diameter, depth, diameter], [0, 0, z], color, { rotation: [90, 0, 0] });
const beam = (name, from, to, width, color) => ({ name, shape: 'beam', from, to, width, color });
const kit = (es, en, parts) => ({ es, en, parts });
const row = (count, x, y, z) => ({ repeat: { count, step: [x, y, z] } });
const both = { mirror: 'x' };
const form = (name, size, outline, at, color, extra) =>
  piece(name, 'extrude', size, at, color, { outline, ...extra });
const oval = (name, size, sections, at, color, extra) =>
  piece(name, 'loft', size, at, color, { sections, ...extra });
const rectangle = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const leaf = [
  [0, -1],
  [0.72, -0.44],
  [1, 0.21],
  [0.61, 0.76],
  [0, 1],
  [-0.61, 0.76],
  [-1, 0.21],
  [-0.72, -0.44],
];

const polar = (angle, r) => [r * Math.cos(angle), r * Math.sin(angle)];
const teeth = Array.from({ length: 8 }, (_, i) =>
  [-0.31, -0.15, 0.15, 0.31].map((t) => polar(((i + t) * Math.PI) / 4, Math.abs(t) > 0.2 ? 0.76 : 1)),
).flat();
const bore = Array.from({ length: 8 }, (_, i) => polar((i * Math.PI) / 4, 0.22));

export const COMPONENTS = {
  axle: kit('Eje', 'Axle', [
    disk('shaft', 0.2, 1.1, 0, 'shadow', 'hex'),
    disk('collar', 0.38, 0.12, -0.46, 'trim'),
    disk('end', 0.28, 0.07, 0.52, 'accent', 'hex'),
  ]),
  gear: kit('Engranaje', 'Gear', [
    form('teeth', [1.6, 1.6, 0.18], teeth, [0, 0, 0], 'body', { holes: [bore] }),
    box('mark', [0.09, 0.27, 0.026], [0, 0.407, 0.098], 'trim'),
  ]),
  hinge: kit('Bisagra', 'Hinge', [
    piece('pin', 'hex', [0.18, 1, 0.18], [0, 0, 0], 'trim'),
    piece('barrel', 'cylinder', [0.246, 0.29, 0.246], [0, -0.33, 0], 'shadow', row(2, 0, 0.66, 0)),
    piece('knuckle', 'cylinder', [0.247, 0.33, 0.247], [0, 0, 0], 'body'),
  ]),
  strut: kit('Suspensión', 'Suspension', [
    piece('rod', 'hex', [0.17, 1.5, 0.17], [0, 0, 0], 'trim'),
    piece('damper', 'cylinder', [0.32, 0.68, 0.32], [0, -0.37, 0], 'shadow'),
    piece('rib', 'hex', [0.43, 0.08, 0.43], [0, -0.61, 0], 'body', row(4, 0, 0.16, 0)),
    box('cap', [0.32, 0.16, 0.32], [0, 0.67, 0], 'accent'),
  ]),
  piston: kit('Pistón', 'Piston', [
    piece('shaft', 'hex', [0.14, 0.9, 0.14], [0, -0.33, 0], 'trim'),
    piece('head', 'cylinder', [0.52, 0.41, 0.52], [0, 0.3, 0], 'body'),
    piece('seal', 'hex', [0.56, 0.06, 0.56], [0, 0.225, 0], 'shadow', row(2, 0, 0.16, 0)),
  ]),
  sail: kit('Vela de molino', 'Windmill sail', [
    box('spar', [0.105, 2.62, 0.115], [0, 1.31, 0], 'trim'),
    box('canvas', [0.495, 1.68, 0.042], [0.261, 1.73, 0]),
    box('edge', [0.052, 1.78, 0.07], [0.498, 1.735, 0], 'trim'),
    box('batten', [0.62, 0.052, 0.065], [0.243, 0.92, 0.043], 'trim', row(3, 0, 0.817, 0)),
    box('stripe', [0.433, 0.135, 0.049], [0.26, 2.324, 0.008], 'accent'),
  ]),
  chimney: kit('Chimenea', 'Chimney', [
    piece('shaft', 'taper', [0.57, 1.8, 0.57], [0, 0, 0]),
    box('belt', [0.47, 0.1, 0.47], [0, 0.54, 0], 'trim'),
    box('lip', [0.54, 0.15, 0.54], [0, 0.89, 0], 'shadow'),
    box('opening', [0.37, 0.02, 0.37], [0, 0.966, 0], 'accent'),
  ]),
  balcony: kit('Balcón', 'Balcony', [
    box('floor', [1.62, 0.14, 0.64], [0, 0, 0], 'trim'),
    box('rail', [1.62, 0.078, 0.091], [0, 0.63, 0.27], 'shadow'),
    box('post', [0.064, 0.58, 0.065], [-0.75, 0.33, 0.27], 'body', row(6, 0.3, 0, 0)),
    box('return', [0.078, 0.078, 0.56], [0.75, 0.63, -0.05], 'shadow', both),
  ]),
  wheel: kit('Rueda', 'Wheel', [
    disk('tire', 1, 0.28, 0, 'shadow'),
    disk('rim', 0.66, 0.074, 0.159, 'trim', 'hex'),
    box('hub', [0.268, 0.268, 0.043], [0, 0, 0.1985], 'accent', { rotation: [0, 0, 45] }),
  ]),
  dial: kit('Mando', 'Dial', [
    disk('mount', 0.6, 0.105, 0, 'shadow'),
    disk('cap', 0.48, 0.15, 0.1175, 'body'),
    box('index', [0.045, 0.161, 0.03], [0, 0.127, 0.1925], 'light'),
  ]),
  lamp: kit('Foco', 'Light', [
    disk('rim', 0.6, 0.16, 0, 'trim'),
    disk('glass', 0.472, 0.168, 0.136, 'light', 'hex'),
  ]),
  handle: kit('Asa', 'Handle', [
    box('post', [0.138, 0.342, 0.167], [0.476, 0.171, 0], 'trim', both),
    box('grip', [1.2, 0.134, 0.18], [0, 0.383, 0], 'shadow'),
  ]),
  vent: kit('Rejilla', 'Vent', [
    box('inset', [1.2, 0.8, 0.068], [0, 0, 0], 'shadow'),
    box('slat', [1.062, 0.071, 0.061], [0, -0.27, 0.0555], 'body', row(5, 0, 0.135, 0)),
  ]),
  panel: kit('Panel', 'Panel', [
    piece('frame', 'bevel', [1.5, 1, 0.112], [0, 0, 0], 'trim'),
    box('inset', [1.348, 0.851, 0.041], [0, 0, 0.0635], 'shadow'),
  ]),
  drawer: kit('Cajón', 'Drawer', [
    box('front', [1.5, 0.55, 0.22], [0, 0, 0]),
    box('pull', [0.412, 0.097, 0.119], [0, 0, 0.1505], 'trim'),
  ]),
  window: kit('Ventana', 'Window', [
    box('glass', [1.086, 1.296, 0.083], [0, 0, -0.0385], 'shadow'),
    box('jamb', [0.087, 1.275, 0.14], [0.5365, 0, 0], 'trim', both),
    box('lintel', [1.16, 0.081, 0.14], [0, 0.6595, 0], 'trim'),
    box('sill', [1.2, 0.107, 0.16], [0, -0.6465, 0], 'trim'),
    box('mullion', [0.048, 1.22, 0.065], [0, 0.014, 0.028], 'body'),
    box('crossbar', [1.014, 0.051, 0.058], [0, 0.219, 0.041], 'body'),
  ]),
  awning: kit('Toldo', 'Awning', [
    ...['accent', 'light'].flatMap((color, i) => [
      box('stripe' + i, [0.3, 0.104, 0.84], [-1.05 + 0.3 * i, 0.281, 0], color, {
        rotation: [19, 0, 0],
        ...row(4, 0.6, 0, 0),
      }),
      box('hem' + i, [0.3, 0.163, 0.077], [-1.05 + 0.3 * i, 0.0815, 0.391], color, row(4, 0.6, 0, 0)),
    ]),
  ]),
  column: kit('Columna', 'Column', [
    box('foot', [0.6, 0.219, 0.6], [0, 0.1095, 0], 'trim'),
    piece('taper', 'taper', [0.474, 2, 0.474], [0, 1.2, 0]),
    box('neck', [0.446, 0.121, 0.446], [0, 2.134, 0], 'accent'),
    box('cap', [0.6, 0.213, 0.6], [0, 2.2935, 0], 'trim'),
  ]),
  stairs: kit('Escalera', 'Stairs', [
    ...Array.from({ length: 4 }, (_, i) =>
      box('step' + i, [2, (i + 1) * 0.25, 0.4], [0, (i + 1) * 0.125, 0.6 - i * 0.4], i % 2 ? 'body' : 'trim'),
    ),
  ]),
  roof: kit('Tejado', 'Roof', [
    piece('eaves', 'wedge', [3, 0.944, 2], [0, 0.472, 0], 'body'),
    box('ridge', [0.181, 0.146, 2], [0, 0.927, 0], 'trim'),
    box('lip', [0.097, 0.102, 2], [1.4515, 0.051, 0], 'shadow', both),
  ]),
  truss: kit('Celosía', 'Truss', [
    box('rail', [2.1, 0.1, 0.1], [0, -0.5, 0], 'trim', row(2, 0, 1, 0)),
    beam('rise', [-1, -0.5, 0], [0, 0.5, 0], 0.085, 'body'),
    beam('fall', [0, 0.5, 0], [1, -0.5, 0], 0.085, 'body'),
  ]),
  arch: kit('Arco', 'Arch', [
    box('post', [0.16, 1.5, 0.19], [1, 0.75, 0], 'body', both),
    ...Array.from({ length: 8 }, (_, i) => {
      const end = (j) => [Math.cos((j * Math.PI) / 8), 1.5 + Math.sin((j * Math.PI) / 8), 0];
      return beam('voussoir' + i, end(i), end(i + 1), 0.19, i === 3 || i === 4 ? 'trim' : 'body');
    }),
  ]),
  blade: kit('Aspa', 'Blade', [
    piece('vane', 'taper', [0.58, 1.16, 0.106], [0, 0, 0], 'body', { rotation: [0, 0, 180] }),
    box('tip', [0.55, 0.103, 0.114], [0, 0.479, 0], 'trim'),
  ]),
  planter: kit('Maceta', 'Planter', [
    piece('pot', 'taper', [0.89, 0.786, 0.89], [0, 0.393, 0], 'body', { rotation: [0, 0, 180] }),
    box('rim', [1, 0.133, 1], [0, 0.778, 0], 'trim'),
    box('soil', [0.851, 0.043, 0.851], [0, 0.8385, 0], 'shadow'),
  ]),
  sprig: kit('Brote', 'Sprig', [
    beam('stem', [0, 0, 0], [0, 0.808, 0], 0.056, 'shadow'),
    piece('leaf', 'taper', [0.226, 0.614, 0.141], [0.166, 0.448, 0], 'body', {
      rotation: [0, 0, -42],
      mirror: 'x',
    }),
    piece('bud', 'pyramid', [0.24, 0.389, 0.25], [0, 0.817, 0], 'accent'),
  ]),
  canopy: kit('Follaje', 'Foliage', [
    piece('lower', 'hex', [1.77, 0.23, 1.15], [0, 0.115, 0], 'shadow'),
    piece('crown', 'hex', [1.497, 0.242, 1.025], [-0.06, 0.315, 0], 'body'),
    piece('tuft', 'hex', [0.872, 0.186, 0.714], [0.148, 0.477, 0.021], 'trim'),
  ]),
  elbow: kit('Codo', 'Elbow', [
    {
      name: 'pipe',
      shape: 'sweep',
      path: [
        [0, 0, 0, 0.2],
        [0, 0.54, 0, 0.2],
        [0.06, 0.79, 0, 0.2],
        [0.21, 0.94, 0, 0.2],
        [0.46, 1, 0, 0.2],
        [1, 1, 0, 0.2],
      ],
    },
    piece('socket', 'cylinder', [0.29, 0.151, 0.29], [0, 0.0755, 0], 'trim'),
  ]),
  hook: kit('Gancho', 'Hook', [
    {
      name: 'curve',
      shape: 'sweep',
      path: [
        [0, 1.248, 0, 0.18],
        [0, 0.84, 0, 0.18],
        [0.24, 0.621, 0, 0.17],
        [0.31, 0.383, 0, 0.166],
        [0.24, 0.157, 0, 0.161],
        [0, 0.08, 0, 0.155],
        [-0.211, 0.16, 0, 0.145],
        [-0.3, 0.38, 0, 0.066],
      ],
    },
    piece('socket', 'cylinder', [0.266, 0.211, 0.266], [0, 1.192, 0], 'trim'),
  ]),
  frame: kit('Marco', 'Frame', [
    form('border', [1.6, 1.2, 0.15], rectangle, [0, 0, 0], 'trim', {
      holes: [
        [
          [-0.85, -0.8],
          [0.85, -0.8],
          [0.85, 0.8],
          [-0.85, 0.8],
        ],
      ],
    }),
  ]),
  bracket: kit('Soporte', 'Bracket', [
    form(
      'brace',
      [1, 1, 0.15],
      [
        [0, 0],
        [0.12, 0],
        [1, 0.88],
        [1, 1],
        [0, 1],
      ],
      [0, 0, 0],
      'body',
      {
        holes: [
          [
            [0.14, 0.24],
            [0.14, 0.86],
            [0.76, 0.86],
          ],
        ],
      },
    ),
  ]),
  bolt: kit('Tornillo', 'Bolt', [
    disk('head', 0.28, 0.1, 0, 'trim', 'hex'),
    box('slot', [0.163, 0.031, 0.013], [0, 0, 0.051], 'shadow', { rotation: [0, 0, -30] }),
  ]),
  eye: kit('Ojo', 'Eye', [
    disk('iris', 0.42, 0.09, 0, 'accent'),
    disk('pupil', 0.296, 0.063, 0.059, 'shadow', 'hex'),
    box('glint', [0.085, 0.085, 0.021], [-0.047, 0.062, 0.1], 'light'),
  ]),
  leaf: kit('Hoja', 'Leaf', [
    form('leaf', [0.57, 1.2, 0.055], leaf, [0, 0, 0], 'body'),
    beam('vein', [0, -0.585, 0.028], [0, 0.35, 0.028], 0.031, 'trim'),
  ]),
  petal: kit('Pétalo', 'Petal', [
    form(
      'petal',
      [0.52, 0.83, 0.082],
      [
        [0, 0],
        [0.36, 0.27],
        [0.51, 0.71],
        [0.3, 0.96],
        [-0.16, 1],
        [-0.48, 0.78],
        [-0.39, 0.38],
      ],
      [0, 0, 0],
      'accent',
    ),
  ]),
  wing: kit('Ala', 'Wing', [
    form(
      'airfoil',
      [4, 0.94, 0.13],
      [
        [-2, -0.31],
        [-1.78, -0.51],
        [1.78, -0.51],
        [2, -0.31],
        [2, 0.31],
        [1.77, 0.45],
        [0, 0.55],
        [-1.77, 0.45],
        [-2, 0.31],
      ],
      [0, 0, 0],
      'body',
      { rotation: [90, 0, 0] },
    ),
  ]),
  float: kit('Flotador', 'Float', [
    oval(
      'hull',
      [0.45, 2.4, 0.48],
      [
        [0, 0.26, 0.4, 0, 0.09],
        [0.21, 0.86, 0.92],
        [0.67, 1, 1],
        [0.91, 0.73, 0.68, 0, 0.11],
        [1, 0.16, 0.28, 0, 0.2],
      ],
      [0, 0, 0],
      'trim',
      { rotation: [90, 0, 0] },
    ),
  ]),
  propeller: kit('Hélice', 'Propeller', [
    form(
      'vane',
      [0.26, 1, 0.078],
      [
        [0, 0],
        [0.18, 0.06],
        [0.32, 0.83],
        [0.24, 1],
        [0.07, 0.98],
        [-0.04, 0.47],
      ],
      [0, 0.53, 0],
      'shadow',
      { radial: { axis: 'z', count: 3 } },
    ),
    disk('hub', 0.356, 0.22, 0.035, 'trim', 'hex'),
  ]),
  shade: kit('Pantalla', 'Shade', [
    piece('cone', 'lathe', [1.45, 0.82, 1.45], [0, 0, 0], 'body', {
      profile: [
        [0, 0],
        [1, 0.012],
        [0.52, 0.99],
        [0, 1],
      ],
    }),
    piece('welt', 'cylinder', [1.47, 0.05, 1.47], [0, -0.39, 0], 'trim'),
  ]),
  cushion: kit('Cojín', 'Cushion', [
    oval(
      'pad',
      [1.53, 0.39, 1.15],
      [
        [0, 0.76, 0.76],
        [0.21, 0.98, 0.98],
        [0.54, 1, 1],
        [0.81, 0.95, 0.95],
        [1, 0.63, 0.63],
      ],
      [0, 0, 0],
      'body',
    ),
  ]),
  dialGauge: kit('Indicador', 'Gauge', [
    disk('rim', 0.73, 0.168, 0, 'shadow'),
    disk('face', 0.621, 0.06, 0.105, 'light'),
    box('needle', [0.044, 0.269, 0.024], [0.052, 0.07, 0.139], 'accent', { rotation: [0, 0, -36] }),
    disk('pivot', 0.099, 0.04, 0.145, 'shadow', 'hex'),
  ]),
  ...ORNAMENTS,
};
