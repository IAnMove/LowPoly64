import { kit, pair, warm, wood, ivory, ink, TAU, chamfer, mix } from './kit.js';
const crust = '#c57632',
  bread = '#eead56',
  cream = '#fff1cf',
  berry = '#de3c48',
  mint = '#5da349';
const face = { rotation: [Math.PI / 2, 0, 0] };

// Cross sections parallel to X. Compact, closed meshes for curved pastries
// and fruit, keeping the facets and end caps visible from all sides.
function bent(rows) {
  const vertices = [],
    faces = [],
    n = 8;
  rows.forEach(([x, y, r], j) => {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      vertices.push([x, y + r * Math.cos(a), r * Math.sin(a)]);
      const p = j * n + i,
        q = j * n + ((i + 1) % n);
      if (j) faces.push([p - n, q - n, p], [p, q - n, q]);
    }
  });
  const end = (rows.length - 1) * n;
  for (let i = 1; i < n - 1; i++) faces.push([0, i + 1, i], [end, end + i, end + i + 1]);
  return { type: 'custom', vertices, faces };
}

function halves(id, { drum, oval, box, cut }) {
  const fig = id === 'fig_half',
    kiwi = id === 'kiwi_half',
    roll = id === 'sushi_maki';
  const rim = fig ? '#783051' : kiwi ? '#91683d' : roll ? '#233538' : '#da3168';
  const inner = fig ? '#e78279' : kiwi ? '#97c34c' : cream;
  const r = roll ? 0.77 : 0.92,
    h = fig ? 1.12 : r;
  drum('RIND', r, r * 0.94, 0.72, [0, h, 0], rim, { ...face, scale: [1, 1, h / r] }, 14);
  drum('FLESH', r * 0.87, r * 0.87, 0.054, [0, h, 0.368], inner, { ...face, scale: [1, 1, h / r] }, 14);
  if (roll) {
    for (const s of pair)
      for (const t of pair)
        cut(
          'FILL_' + s + '_' + t,
          [0.248, 0.242, 0.081],
          [s * 0.128, h + t * 0.126, 0.404],
          s < 0 ? mint : t < 0 ? '#fa904f' : warm,
        );
  } else {
    if (fig || kiwi) oval('CORE', [0.239, fig ? 0.52 : 0.32, 0.037], [0, h, 0.397], kiwi ? cream : '#b83153');
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16,
        rad = fig ? 0.47 : kiwi ? 0.51 : i % 2 ? 0.365 : 0.682;
      oval(
        'PIP_' + i,
        [0.034, 0.077, 0.022],
        [r * rad * Math.sin(a), h + h * rad * Math.cos(a), 0.405],
        fig ? ivory : ink,
        { rotation: [0, 0, -a] },
        4,
        3,
      );
    }
    if (!kiwi && !fig)
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        oval('SCALE_' + i, [0.11, 0.212, 0.088], [0.9 * Math.sin(a), h + 0.9 * Math.cos(a), 0], mint, {
          rotation: [0, 0, 0.61 - a],
        });
      }
    if (fig) box('STEM', [0.147, 0.29, 0.12], [0, 2.273, 0], wood);
  }
}

function sandwich({ turn, drum, box, oval }) {
  turn(
    'BOTTOM_BUN',
    [
      [0, 0],
      [0.85, 0.012],
      [1.04, 0.136],
      [1.06, 0.312],
      [0, 0.331],
    ],
    [0, 0, 0],
    bread,
  );
  drum('PATTY', 1.076, 1.032, 0.294, [0, 0.458, 0], '#804233', {}, 11);
  box('CHEESE', [1.74, 0.092, 1.74], [0, 0.62, 0], '#ffb62e', { rotation: [0, 0.16, 0] });
  drum('TOMATO', 0.991, 0.982, 0.145, [0, 0.72, 0], '#e34734', {}, 12);
  for (let i = 0; i < 7; i++) {
    const a = (TAU * i) / 7;
    oval(
      'LETTUCE_' + i,
      [0.58, 0.129, 0.45],
      [0.724 * Math.sin(a), 0.853, 0.724 * Math.cos(a)],
      i % 2 ? mint : '#90c842',
      { rotation: [0, a, 0.13] },
      6,
      3,
    );
  }
  turn(
    'TOP_BUN',
    [
      [0, 0],
      [1.075, 0.012],
      [1.105, 0.178],
      [0.96, 0.406],
      [0.68, 0.555],
      [0.34, 0.631],
      [0, 0.655],
    ],
    [0, 0.909, 0],
    bread,
    {},
    12,
  );
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = i % 2 ? 0.67 : 0.336;
    oval(
      'SESAME_' + i,
      [0.047, 0.031, 0.083],
      [r * Math.sin(a), i % 2 ? 1.463 : 1.541, r * Math.cos(a)],
      cream,
      { rotation: [0, a, 0] },
      4,
      3,
    );
  }
}

const fresh = [
  'red_apple',
  'green_apple',
  'lime',
  'plum',
  'peach',
  'pear',
  'mango',
  'lemon',
  'orange',
  'pomegranate',
];
function fruit(id, { turn, oval, drum }, color) {
  const apple = id.endsWith('apple'),
    pear = id === 'pear',
    lemon = id === 'lemon',
    peach = id === 'peach';
  const profile = apple
    ? [
        [0, 0],
        [0.35, 0.03],
        [0.71, 0.265],
        [1.016, 1.04],
        [0.997, 1.48],
        [0.762, 1.825],
        [0.403, 1.919],
        [0, 1.687],
      ]
    : pear
      ? [
          [0, 0],
          [0.457, 0.028],
          [0.862, 0.305],
          [1, 0.883],
          [0.831, 1.345],
          [0.514, 1.82],
          [0.39, 2.305],
          [0.22, 2.419],
          [0, 2.394],
        ]
      : lemon
        ? [
            [0, 0],
            [0.155, 0.07],
            [0.265, 0.221],
            [0.73, 0.54],
            [0.906, 1.174],
            [0.75, 1.828],
            [0.24, 2.173],
            [0.157, 2.32],
            [0, 2.39],
          ]
        : [
            [0, 0],
            [0.38, 0.043],
            [0.824, 0.39],
            [1, 0.958],
            [0.926, 1.436],
            [0.637, 1.851],
            [0.256, 1.972],
            [0, 1.913],
          ];
  const vertical = id === 'plum' || id === 'mango' ? 1.144 : 1;
  const skin = turn(
    'BODY',
    profile,
    lemon ? [0, 1, 1.18] : [0, 0, 0],
    color,
    lemon ? { rotation: [-Math.PI / 2, 0, 0.0] } : { scale: [peach ? 0.86 : 1, vertical, 1] },
    12,
  );
  if (peach) oval('CHEEK', [0.697, 0.912, 0.881], [0.323, 0.976, 0.014], '#f19563', {}, 9, 6);
  if (lemon) {
    oval('LEAF', [0.434, 0.097, 0.225], [0.284, 1.45, -0.916], mint, { rotation: [-0.36, 0.16, 0.41] });
    return;
  }
  const h = profile.at(-1)[1] * vertical;
  if (id === 'pomegranate') {
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5;
      drum(
        'CROWN_' + i,
        0.025,
        0.121,
        0.367,
        [0.168 * Math.sin(a), 2.058, 0.168 * Math.cos(a)],
        '#ad2d43',
        { rotation: [0.44 * Math.cos(a), 0, -0.44 * Math.sin(a)] },
        5,
      );
    }
  } else {
    drum('STEM', 0.059, 0.086, 0.516, [0.026, h + 0.133, 0], wood, { rotation: [0, 0, -0.172] }, 6);
    oval('LEAF', [0.48, 0.113, 0.23], [0.424, h + 0.367, 0], mint, { rotation: [0.43, 0, 0.337] });
    oval('VEIN', [0.36, 0.032, 0.043], [0.411, h + 0.438, 0.057], '#a4c947', { rotation: [0.43, 0, 0.337] });
  }
  if (apple || peach)
    oval('GLINT', [0.108, 0.215, 0.044], [-0.37, 1.416, 0.916], mix(skin.color, cream, 0.52), {
      rotation: [0.27, -0.32, -0.365],
    });
}

const rebuild = new Set([
  'banana',
  'croissant',
  'burger',
  'baguette',
  'bread_loaf',
  'pink_donut',
  'strawberry',
  'taco',
  'pretzel',
  'sushi_maki',
  'kiwi_half',
  'fig_half',
  'dragonfruit_half',
  'hot_dog',
  'pineapple',
  'cheese_wheel',
  'salmon_nigiri',
  'cupcake',
  'coconut',
  ...fresh,
]);

export function food(id, original) {
  const color = original.pieces[0].color;
  if (rebuild.has(id)) original.pieces.length = 0;
  const k = rebuild.has(id) ? kit(original.pieces) : original;
  const { get, box, cut, put, drum, oval, wheel, turn, rail } = k;
  if (fresh.includes(id)) return fruit(id, k, color);
  if (id === 'burger') return sandwich(k);
  if (id.endsWith('_half') || id === 'sushi_maki') return halves(id, k);
  if (id === 'banana') {
    put(
      'PEEL',
      bent([
        [-1.42, 0.83, 0.078],
        [-1.17, 0.617, 0.195],
        [-0.68, 0.382, 0.267],
        [-0.037, 0.302, 0.285],
        [0.541, 0.445, 0.252],
        [0.974, 0.771, 0.218],
        [1.182, 1.21, 0.119],
        [1.215, 1.471, 0.076],
      ]),
      [0, 0, 0],
      '#ffcf30',
    );
    drum('STEM', 0.099, 0.075, 0.174, [1.22, 1.492, 0], wood, {}, 6);
    oval('TIP', [0.098, 0.088, 0.084], [-1.42, 0.843, 0], wood);
    for (let i = 0; i < 3; i++)
      oval('SPOT_' + i, [0.031, 0.02, 0.026], [-0.22 + 0.15 * i, 0.27 + i * 0.019, 0.268], crust, {}, 4, 3);
  }
  if (id === 'croissant') {
    for (let i = -4; i <= 4; i++) {
      const t = i * 0.317;
      oval(
        'FOLD_' + i,
        [0.364 - Math.abs(i) * 0.041, 0.456 - Math.abs(i) * 0.067, 0.539 - Math.abs(i) * 0.053],
        [Math.sin(t) * 1.13, 0.442 - 0.062 * Math.abs(i), 0.58 - Math.cos(t) * 1.115],
        i % 2 ? crust : bread,
        { rotation: [0, -t, 0] },
        8,
        5,
      );
    }
  }
  if (id === 'bread_loaf' || id === 'baguette') {
    const loaf = id === 'bread_loaf',
      r = loaf ? 0.631 : 0.328,
      length = loaf ? 1.26 : 1.88;
    put(
      'CRUST',
      bent([
        [-length, 0, 0.09],
        [-length * 0.906, 0, r * 0.798],
        [-length * 0.737, 0, r],
        [length * 0.737, 0, r],
        [length * 0.906, 0, r * 0.798],
        [length, 0, 0.09],
      ]),
      [0, r, 0],
      loaf ? crust : bread,
    );
    for (let i = -2; i <= 2; i++)
      oval('SCORE_' + i, [0.094, 0.071, r * 0.588], [i * length * 0.306, r * 1.942, 0], ivory, {
        rotation: [0, -0.57, 0],
      });
  }
  if (id === 'pink_donut') {
    wheel('DOUGH', 0.712, 0.336, [0, 0.34, 0], bread, face, 16);
    wheel('ICING', 0.709, 0.314, [0, 0.482, 0], '#eb6592', face, 16);
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4,
        r = i % 2 ? 0.786 : 0.646;
      box(
        'SPRINKLE_' + i,
        [0.122, 0.051, 0.056],
        [r * Math.sin(a), 0.738, r * Math.cos(a)],
        [cream, warm, '#55dacf', berry][i % 4],
        { rotation: [0, a, 0] },
      );
    }
  }
  if (id === 'strawberry' || id === 'pineapple') {
    const straw = id === 'strawberry';
    turn(
      'BODY',
      straw
        ? [
            [0, 0],
            [0.278, 0.141],
            [0.746, 0.895],
            [0.882, 1.338],
            [0.612, 1.68],
            [0, 1.716],
          ]
        : [
            [0, 0],
            [0.624, 0.038],
            [0.826, 0.359],
            [0.871, 1.42],
            [0.681, 1.896],
            [0, 1.902],
          ],
      [0, 0, 0],
      straw ? berry : bread,
    );
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7,
        h = straw ? 1.684 : 2.144;
      oval(
        'LEAF_' + i,
        [0.43, 0.094, 0.156],
        [0.308 * Math.sin(a), h, 0.308 * Math.cos(a)],
        i % 2 ? mint : '#2d7953',
        { rotation: [0, a - Math.PI / 2, straw ? -0.078 : 0.85] },
      );
    }
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 8; i++) {
        const a = ((i + j * 0.5) * TAU) / 8,
          r = straw ? [0.46, 0.698, 0.841][j] : [0.811, 0.847, 0.835][j];
        const at = [r * Math.sin(a), 0.486 + j * (straw ? 0.389 : 0.461), r * Math.cos(a)];
        if (straw)
          oval('SEED_' + i + '_' + j, [0.052, 0.085, 0.057], at, ivory, { rotation: [0, a, 0] }, 4, 3);
        else box('SCALE_' + i + '_' + j, [0.273, 0.273, 0.086], at, crust, { rotation: [0, a, 0.785] });
      }
  }
  if (id === 'salmon_nigiri') {
    cut('RICE', [1.53, 0.61, 0.914], [0, 0.305, 0], cream, {}, 0.34);
    cut('SALMON', [1.817, 0.292, 1.012], [0, 0.655, 0], '#fa7953', {}, 0.32);
    for (let i = -2; i <= 2; i++)
      box('MARBLING_' + i, [0.085, 0.023, 0.852], [i * 0.305, 0.802, 0], '#ffd6ad', {
        rotation: [0, 0.31, 0],
      });
    box('NORI', [0.234, 0.817, 1.029], [0, 0.41, 0], '#283f38');
  }
  if (id === 'hot_dog') {
    for (const s of pair) cut('BUN_' + s, [2.23, 0.663, 0.492], [0, 0.337, 0.263 * s], bread, {}, 0.46);
    drum('SAUSAGE', 0.236, 0.236, 2.385, [0, 0.619, 0], '#b64223', { rotation: [0, 0, Math.PI / 2] });
    for (const s of pair) oval('END_' + s, [0.161, 0.231, 0.231], [1.185 * s, 0.619, 0], '#b64223');
    for (let i = 0; i < 7; i++) {
      const z = i % 2 ? 0.136 : -0.136;
      rail(
        'MUSTARD_' + i,
        [-0.983 + i * 0.282, 0.842, z],
        [-0.983 + (i + 1) * 0.282, 0.842, -z],
        0.087,
        '#ffcb29',
      );
    }
  }
  if (id === 'taco') {
    for (const s of pair)
      oval(
        'TORTILLA_' + s,
        [1.028, 0.617, 0.117],
        [0, 0.612, s * 0.27],
        '#edaf43',
        { rotation: [s * 0.375, 0, 0] },
        10,
        5,
      );
    cut('BEANS', [1.48, 0.544, 0.43], [0, 0.762, 0], wood);
    for (let i = 0; i < 6; i++) {
      oval('LETTUCE_' + i, [0.279, 0.199, 0.387], [(i - 2.5) * 0.291, 1.059, 0], i % 2 ? mint : '#9fc644');
      cut('TOMATO_' + i, [0.177, 0.172, 0.182], [(i - 2.5) * 0.266, 1.209, i % 2 ? 0.172 : -0.172], berry, {
        rotation: [0, 0.45 * i, 0],
      });
    }
  }
  if (id === 'cupcake') {
    drum('PAPER', 0.682, 0.519, 0.772, [0, 0.386, 0], '#4eb9bd', {}, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      drum(
        'RIB_' + i,
        0.07,
        0.044,
        0.748,
        [0.602 * Math.sin(a), 0.39, 0.602 * Math.cos(a)],
        '#95e6d7',
        { rotation: [0.192 * Math.cos(a), 0, -0.192 * Math.sin(a)] },
        4,
      );
    }
    for (let j = 0; j < 3; j++)
      oval(
        'ICING_' + j,
        [0.794 - 0.188 * j, 0.286, 0.794 - 0.188 * j],
        [0, 0.904 + 0.28 * j, 0],
        j % 2 ? '#f495ab' : '#eb719b',
        {},
        10,
        5,
      );
    oval('CHERRY', [0.201, 0.205, 0.201], [0, 1.842, 0], berry);
  }
  if (id === 'pretzel') {
    for (const s of pair) {
      wheel('LOOP_' + s, 0.476, 0.164, [s * 0.466, 0.61, 0], crust, { rotation: [0, 0.156 * s, 0] });
      rail('FOLD_' + s, [s * 0.292, 0.124, 0.134], [-s * 0.742, 0.834, 0.137], 0.251, bread);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 6;
      box(
        'SALT_' + i,
        [0.068, 0.061, 0.055],
        [(i < 6 ? -0.466 : 0.466) + 0.476 * Math.sin(a), 0.61 + 0.476 * Math.cos(a), 0.14],
        cream,
      );
    }
  }
  if (id === 'pancake_stack') {
    drum('SYRUP_A', 0.689, 0.714, 0.059, [0, 0.498, 0], '#b04b20');
    for (const s of pair)
      oval(s < 0 ? 'SYRUP_B' : 'SYRUP_C', [0.176, 0.063, 0.364], [0.311 * s, 0.492, 0.566], '#b04b20');
    cut('BUTTER', [0.42, 0.136, 0.395], [0, 0.597, 0], warm, { rotation: [0, 0.26, 0] });
    drum('PLATE', 1.245, 1.079, 0.108, [0, -0.042, 0], cream, {}, 14);
  }
  if (id === 'cheese_wheel' || id === 'cheese_wedge') {
    const round = id === 'cheese_wheel';
    if (round) {
      drum('WHEEL', 0.947, 0.947, 0.688, [0, 0.344, 0], '#df781d', {}, 14);
      drum('TOP', 0.866, 0.866, 0.068, [0, 0.681, 0], warm, {}, 14);
    }
    for (let i = 0; i < 5; i++) {
      const x = [-0.39, 0.223, 0.43, -0.071, 0.041][i],
        z = [0.504, 0.086, 0.481, -0.383, 0.293][i];
      drum('HOLE_' + (i + 1), 0.093, 0.131, 0.043, [x, round ? 0.716 : 0.622, z], '#bd6827', {}, 8);
    }
    if (!round)
      for (let i = -1; i < 2; i++)
        drum(
          'DIMPLE_' + i,
          0.105,
          0.134,
          0.034,
          [i * 0.46, i === 0 ? 0.408 : 0.229, 0.865],
          '#cb7626',
          face,
          8,
        );
  }
  if (id === 'coconut') {
    turn(
      'SHELL',
      [
        [0, 0],
        [0.518, 0.08],
        [0.919, 0.56],
        [1, 0.941],
        [0.806, 1.428],
        [0, 1.435],
      ],
      [0, 0, 0],
      wood,
    );
    drum('FLESH', 0.76, 0.76, 0.062, [0, 1.453, 0], cream);
    drum('WATER', 0.576, 0.576, 0.035, [0, 1.48, 0], '#9cd4c9');
    drum('STRAW', 0.059, 0.059, 1.067, [0.306, 1.94, 0], berry, { rotation: [0, 0, -0.384] }, 6);
  }
  if (id === 'pizza_slice') {
    chamfer(get('CRUST'), 0.32);
    Object.assign(get('CHEESE_DRIP'), { position: [0.004, 0.138, -0.963] });
    for (let i = 0; i < 6; i++)
      oval(
        'MOZZARELLA_' + i,
        [0.117, 0.035, 0.157],
        [
          [-0.61, -0.18, 0.46, 0.107, -0.216, 0.348][i],
          0.244,
          [0.655, 0.561, 0.564, -0.212, -0.068, 0.352][i],
        ],
        ivory,
      );
    for (const p of k.pieces) if (p.name.startsWith('PEPPERONI')) p.position[1] = 0.294;
  }
  if (id === 'watermelon_slice') {
    const p = get('FLESH');
    const y = p.position[1] + Math.max(...p.geometry.params.vertices.map((v) => v[1]));
    for (let i = 0; i < 7; i++)
      oval(
        'SEED_' + (i + 1),
        [0.048, 0.033, 0.105],
        [[-0.532, -0.22, 0.19, 0.524, -0.212, 0.189, 0][i], y, i < 4 ? 0.538 : i === 6 ? -0.513 : 0.035],
        ink,
        {},
        5,
        3,
      );
  }
  if (id === 'ramen_bowl') {
    wheel('RIM', 1.019, 0.051, [0, 0.811, 0], cream, face, 12);
    oval('EGG', [0.278, 0.115, 0.214], [0.336, 0.916, -0.092], cream);
    oval('YOLK', [0.131, 0.079, 0.13], [0.336, 1.008, -0.092], warm);
    for (let i = 0; i < 6; i++)
      drum(
        'CHIVE_' + i,
        0.066,
        0.059,
        0.056,
        [0.49 - i * 0.136, 0.921, 0.398 + (i % 2) * 0.124],
        mint,
        {},
        6,
      );
    for (const p of [get('CHOPSTICK_A'), get('CHOPSTICK_B')]) p.position[1] -= 0.235;
  }
  if (id === 'ice_cream_cone') {
    for (let i = 0; i < 4; i++)
      wheel('WAFFLE_' + i, 0.18 + 0.08 * i, 0.026, [0, 0.508 + i * 0.214, 0], crust, face, 8);
    oval('SECOND_SCOOP', [0.432, 0.425, 0.431], [-0.075, 2.269, 0], '#ef778a');
  }
  if (id === 'cherries_pair' || id === 'grapes_bunch') {
    oval('FROND', [0.451, 0.114, 0.211], [0.324, id === 'cherries_pair' ? 2.21 : 2.586, 0], mint, {
      rotation: [0.31, 0, 0.36],
    });
    if (id === 'cherries_pair')
      for (const s of pair) oval('GLINT_' + s, [0.084, 0.139, 0.069], [s * 0.42, 0.904, 0.502], '#ffa492');
  }
  if (id === 'fried_egg') {
    for (let i = 0; i < 7; i++)
      oval(
        'PEPPER_' + i,
        [0.033, 0.026, 0.032],
        [0.68 * Math.sin(i), 0.18, 0.399 * Math.cos(i)],
        wood,
        {},
        4,
        3,
      );
    oval('GLINT', [0.093, 0.034, 0.048], [0.069, 0.369, 0.084], ivory);
  }
  if (id === 'burrito') {
    drum('SLEEVE', 0.494, 0.494, 0.95, [-0.306, 0.48, 0], ivory, { rotation: [0, 0, Math.PI / 2] });
    for (const s of pair)
      drum('BAND_' + s, 0.507, 0.507, 0.075, [-0.306 + s * 0.342, 0.48, 0], berry, {
        rotation: [0, 0, Math.PI / 2],
      });
  }
  if (id === 'club_sandwich') {
    for (let i = -2; i < 3; i++) oval('RELISH_' + i, [0.23, 0.11, 0.14], [i * 0.328, 0.477, 0.758], mint);
  }
}
