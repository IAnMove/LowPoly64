import { TAU, pair, warm, ivory, oak, wood } from './kit.js';

const pine = '#23735d';
const leaf = '#69ab52';
const moss = '#96bf54';
const slate = '#788699';
const foam = '#bcf5ec';

// A folded frond with a raised midrib, attached by its narrow end.
function frond(length, width) {
  const vertices = [
    [0, 0, 0],
    [-width, 0.18, length * 0.4],
    [0, 0.44, length * 0.42],
    [width, 0.18, length * 0.4],
    [-width * 0.72, 0.06, length * 0.78],
    [0, 0.18, length * 0.77],
    [width * 0.72, 0.06, length * 0.78],
    [0, -0.35, length],
    [0, 0.035, length * 0.5],
  ];
  const faces = [
    [0, 1, 2],
    [0, 2, 3],
    [1, 4, 2],
    [4, 5, 2],
    [2, 5, 3],
    [5, 6, 3],
    [4, 7, 5],
    [5, 7, 6],
    [0, 8, 1],
    [1, 8, 4],
    [4, 8, 7],
    [7, 8, 6],
    [6, 8, 3],
    [3, 8, 0],
  ];
  return { type: 'custom', vertices, faces };
}

export function nature(id, { pieces, get, put, box, cut, drum, oval, turn, wheel }) {
  if (id === 'tree') {
    turn(
      'CANOPY_BOT',
      [
        [0, -1.32],
        [1.89, -1.21],
        [2.12, -0.93],
        [1.6, -0.61],
        [0.64, 0.7],
        [0, 1.4],
      ],
      [0, 3.04, 0],
      pine,
    );
    turn(
      'CANOPY_MID',
      [
        [0, -1],
        [1.8, -0.81],
        [1.37, -0.42],
        [0, 1.83],
      ],
      [0, 4.14, 0],
      '#32875c',
      { rotation: [0, 0.27, 0] },
      9,
    );
    turn(
      'CANOPY_TOP',
      [
        [0, -1.25],
        [1.32, -1.11],
        [0.87, -0.57],
        [0, 1.58],
      ],
      [0, 5.24, 0],
      leaf,
      {},
      8,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5;
      drum(
        'ROOT_' + i,
        0.13,
        0.32,
        0.82,
        [Math.sin(a) * 0.47, 0.36, Math.cos(a) * 0.47],
        wood,
        { rotation: [-0.57 * Math.cos(a), 0, 0.57 * Math.sin(a)] },
        5,
      );
    }
  }
  if (id === 'palm_tree') {
    for (let i = 0; i < 9; i++) {
      const name = ['LEAF_N', 'LEAF_E', 'LEAF_S', 'LEAF_W'][i] || 'FROND_' + i;
      const p = put(
        name,
        frond(i < 4 ? 2.75 : 2.08, 0.46),
        [0.36, 3.96, 0],
        i < 4 ? pine : i % 2 ? leaf : moss,
        { rotation: [0, i < 4 ? (i * Math.PI) / 2 : 0.58 + ((i - 4) * TAU) / 5, 0] },
      );
      p.pivot = p.position;
      if (i >= 4) p.scale = [0.86, 0.75, 0.91];
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3 + 0.14;
      oval('COCO_' + (i + 1), [0.31, 0.38, 0.31], [0.34 + 0.39 * Math.sin(a), 3.7, 0.39 * Math.cos(a)], oak);
    }
    get('TRUNK_TOP').position[0] = 0.11;
    get('TRUNK_LOW').rotation[2] = -0.05;
  }
  if (id === 'bush') {
    get('BUSH_1').color = pine;
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      oval(
        'SHOOT_' + i,
        [0.38, 0.46, 0.39],
        [0.7 * Math.sin(a), 1.1 + 0.19 * (i % 2), 0.59 * Math.cos(a)],
        i % 2 ? leaf : moss,
      );
      if (i % 2 === 0)
        oval(
          'BERRY_' + i,
          [0.105, 0.13, 0.105],
          [0.89 * Math.sin(a), 1.43, 0.81 * Math.cos(a)],
          '#e8554e',
          {},
          5,
          3,
        );
    }
  }
  if (id === 'flower') {
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      oval(
        'PETAL_' + (i + 1),
        [0.255, 0.14, 0.475],
        [0.417 * Math.sin(a), 1.57, 0.417 * Math.cos(a)],
        i % 2 ? '#ee5d76' : '#fd866f',
        { rotation: [0, a, 0] },
      );
    }
    oval('CENTER', [0.315, 0.205, 0.315], [0, 1.7, 0], warm);
    for (const s of pair)
      oval('LEAF_' + s, [0.49, 0.12, 0.19], [s * 0.38, 0.87 + s * 0.17, 0], leaf, {
        rotation: [0, 0, s * 0.46],
      });
  }
  if (id === 'rock') {
    oval('ROCK', [1.47, 0.94, 1.14], [0, 0.68, 0], slate, { rotation: [0.14, 0.35, -0.18] }, 7, 5);
    oval('SHELF', [0.87, 0.63, 0.94], [0.93, 0.36, 0.15], '#606c81');
    oval('LICHEN', [1.07, 0.23, 0.87], [-0.2, 1.39, -0.06], '#7e9c60', { rotation: [0.15, 0.22, -0.13] });
    oval('CHIP', [0.39, 0.32, 0.4], [-0.85, 0.19, 0.91], '#9da6ac');
  }
  if (id === 'cactus') {
    drum('POT', 0.94, 0.72, 0.68, [0, 0.34, 0], '#bd6141');
    drum('LIP', 1, 1, 0.19, [0, 0.63, 0], '#f19556');
    drum('EARTH', 0.88, 0.88, 0.05, [0, 0.73, 0], wood);
    oval('CROWN', [0.55, 0.47, 0.55], [0, 3.5, 0], '#26a567');
    for (const s of pair) {
      const x = s * 1.17,
        y = s < 0 ? 2.55 : 2;
      drum('SHOOT_' + s, 0.214, 0.28, 0.74, [x, y + 0.27, 0], leaf);
      oval('TIP_' + s, [0.217, 0.22, 0.217], [x, y + 0.64, 0], leaf);
      for (let j = 0; j < 4; j++)
        oval(
          'SPINE_' + s + '_' + j,
          [0.055, 0.084, 0.063],
          [s * 0.23, 1.12 + j * 0.59, 0.515 - j * 0.01],
          ivory,
          {},
          4,
          3,
        );
    }
    for (let i = 0; i < 5; i++)
      oval(
        'BLOOM_' + i,
        [0.15, 0.22, 0.15],
        [0.19 * Math.sin((i * TAU) / 5), 4, 0.19 * Math.cos((i * TAU) / 5)],
        '#f05d83',
      );
    get('FLOWER').position[1] = 4.14;
    get('FLOWER').color = warm;
  }
  if (id === 'giant_mushroom' || id === 'mushroom') {
    const f = id === 'mushroom' ? 1 : 2.7;
    const at = (x, y, z) => [x * f, y * f, z * f];
    turn(
      'STEM',
      [
        [0, -0.6],
        [0.26, -0.59],
        [0.31, -0.42],
        [0.19, 0.25],
        [0.3, 0.55],
        [0, 0.6],
      ].map((p) => p.map((x) => x * f)),
      at(0, 0.6, 0),
      ivory,
    );
    turn(
      'CAP',
      [
        [0, -0.18],
        [0.69, -0.16],
        [0.88, -0.08],
        [0.76, 0.18],
        [0.49, 0.4],
        [0.23, 0.48],
        [0, 0.49],
      ].map((p) => p.map((x) => x * f)),
      at(0, 1.3, 0),
      '#da3c37',
    );
    drum('GILLS', 0.8 * f, 0.56 * f, 0.11 * f, at(0, 1.15, 0), '#edaf74');
    oval('SPOT_1', at(0.22, 0.047, 0.22), at(0, 1.775, 0), ivory);
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      const r = i % 2 ? 0.105 : 0.147;
      oval(
        'SPOT_' + (i + 2),
        at(r, 0.052, r),
        at(0.57 * Math.sin(a), 1.615, 0.57 * Math.cos(a)),
        ivory,
        { rotation: [0.67 * Math.cos(a), 0, -0.67 * Math.sin(a)] },
        6,
        3,
      );
    }
  }
  if (id === 'crystal_cluster') {
    cut('BASE', [2.3, 0.46, 2], [0, 0.23, 0], slate);
    for (let i = 0; i < 3; i++) {
      const p = get('CRYSTAL_' + ['A', 'B', 'C'][i]);
      const h = p.geometry.params.height / 2,
        r = 0.45 - i * 0.063;
      turn(
        p.name,
        [
          [0, -h],
          [r * 0.7, -h + 0.03],
          [r, h * 0.43],
          [0, h * 1.1],
        ],
        p.position,
        ['#30bad1', '#9286f2', '#a3eafb'][i],
        { rotation: [0.08 * i, 0, [0.21, -0.37, -0.065][i]] },
        6,
      );
    }
  }
  if (id === 'stump' || id === 'log') {
    for (let i = 0; i < 2; i++) {
      const r = i ? 0.25 : 0.12;
      if (id === 'log')
        for (const s of pair)
          wheel(
            'AGE_RING_' + i + '_' + s,
            r,
            0.019,
            [s * 1.743, 0.42, 0],
            oak,
            { rotation: [0, Math.PI / 2, 0] },
            9,
          );
      else wheel('AGE_RING_' + i, r, 0.022, [0, 1.239, 0], oak, { rotation: [Math.PI / 2, 0, 0] }, 9);
    }
    for (let i = 0; i < 3; i++)
      oval(
        'LICHEN_' + i,
        [0.28, 0.116, 0.24],
        id === 'stump' ? [0.48 - i * 0.26, 1.21, -0.4] : [i * 0.23, 0.84, 0.12],
        i % 2 ? moss : leaf,
      );
  }
  if (id.startsWith('river_segment')) {
    const corner = id.endsWith('corner');
    if (corner) {
      box('WATER_S', [2.2, 0.08, 4.1], [0, 0.11, 0.95], foam);
      box('WATER_E', [1.9, 0.08, 2.2], [2.05, 0.11, 0], foam);
      box('WATER_POOL', [0.7, 0.012, 0.16], [0.28, 0.154, 0.62], foam);
      box('BANK_S_W', [0.22, 0.16, 4.1], [-1.22, 0.12, 0.95], ivory);
    }
    if (id.endsWith('junction')) box('WATER_BRANCH', [1.9, 0.08, 2.2], [2.05, 0.11, 0], foam);
    for (const p of pieces) {
      if (p.name.startsWith('WATER') && p.name !== 'WATER_POOL') p.color = '#40b4bb';
      if (p.name.startsWith('BANK')) p.color = '#daba81';
      if (p.name === 'GROUND') p.color = '#6a9c5e';
    }
    for (let i = 0; i < 5; i++)
      box(
        'GLINT_' + i,
        [0.047, 0.015, 0.29 + i * 0.042],
        [((i % 3) - 1) * 0.6, 0.153, 0.02 + i * 0.56],
        foam,
      );
    for (let i = 0; i < 7; i++)
      drum(
        'REED_' + i,
        0.025,
        0.089,
        0.42 + 0.14 * (i % 3),
        [-1.53 - 0.14 * (i % 2), 0.33, 1.3 + i * 0.16],
        i % 2 ? leaf : moss,
        { rotation: [0, 0, 0.2 * ((i % 3) - 1)] },
        4,
      );
  }
  if (id.endsWith('_cliff')) {
    for (const p of pieces) {
      if (p.name.startsWith('CLIFF')) {
        p.geometry.params.widthSegments = 7;
        p.geometry.params.heightSegments = 4;
        if (!/LEDGE|LOWER/.test(p.name)) p.position[2] -= 0.79;
      }
      if (p.name.startsWith('MOSS')) {
        p.position = [p.position[0], 4.79, 0.02];
        p.scale = [2.5, 0.68, 1.8];
        p.color = leaf;
      }
      if (p.geometry.type === 'sphere' && !p.name.startsWith('CLIFF')) {
        p.geometry.params.widthSegments = 6;
        p.geometry.params.heightSegments = 3;
      }
    }
    if (id === 'waterfall_cliff') {
      get('FOAM_RING').geometry.params.radialSegments = 4;
      get('FOAM_RING').geometry.params.tubularSegments = 12;
      cut('FALL_MAIN', [2.09, 4.46, 0.65], [0, 2.38, 1.02], '#399bd7', { rotation: [-0.09, 0, 0] });
      box('FALL_CENTER', [0.63, 4.38, 0.12], [0.08, 2.38, 1.37], '#8aeeee', { rotation: [-0.09, 0, 0] });
      cut('RAPIDS', [2.06, 0.53, 2.15], [0, 4.4, 0.02], '#6bdbdf');
      for (const s of pair)
        box('FALL_SIDE_' + (s < 0 ? 'L' : 'R'), [0.155, 4.32, 0.1], [s * 0.79, 2.38, 1.36], foam, {
          rotation: [-0.09, 0, 0],
        });
      oval('POOL_MAIN', [2.47, 0.24, 1.65], [0, 0.17, 1.64], '#239bb2');
      for (const p of pieces)
        if (/SPLASH|FOAM/.test(p.name)) {
          p.position[2] += 0.82;
          p.position[1] += 0.22;
        }
    } else {
      oval('MOUTH_SHADOW', [1.64, 1.93, 0.22], [0, 1.64, 1.37], '#302b39', {}, 9, 6);
      oval('MOUTH_INNER', [1.38, 1.78, 0.175], [0, 1.48, 1.49], '#120f21', {}, 9, 6);
      wheel('MOUTH_RIM', 1.18, 0.24, [0, 1.62, 1.47], slate, { scale: [1.39, 1.59, 1.24] }, 10);
      for (const s of pair) get('STALACTITE_' + (s < 0 ? 'L' : 'R')).position = [s * 0.68, 2.91, 1.68];
      oval('MOUTH_FLOOR', [1.31, 0.18, 0.88], [0, 0.24, 1.96], oak);
    }
  }
}
